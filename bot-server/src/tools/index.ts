import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { env } from "../config/env.config.ts";
import { knowledgeSearchTool } from "../knowledge/rag-tool.ts";
import { userMemoryStore } from "../memory/long-term.memory.ts";
import {
  readUrlRateLimiter,
  saveNoteRateLimiter,
  webSearchRateLimiter,
  withRateLimit,
} from "../lib/rate-limiter.lib.ts";

type SearchResult = { title: string; url: string; snippet: string };

async function fetchSearchResults(
  query: string,
  maxResults: number,
): Promise<SearchResult[]> {
  const apiKey = env.TAVILY_API_KEY;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000); // 15s timeout
  try {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        api_key: apiKey,
        query,
        max_results: maxResults,
        search_depth: "basic",
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`Search API error: ${res.status} ${res.statusText}`);
    }

    const data = (await res.json()) as {
      results: { title: string; url: string; content: string }[];
    };
    return data.results.map((result) => ({
      title: result.title,
      url: result.url,
      snippet: result.content,
    }));
  } catch (error) {
    clearTimeout(timer);
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("Search API timed out after 15s");
    }
    throw error;
  }
}

export const webSearchTool = tool(
  async ({ query, maxResults }) => {
    return withRateLimit(webSearchRateLimiter, async () => {
      try {
        const results = await fetchSearchResults(query, maxResults);
        return results
          .map(
            (result) => `**${result.title}**\n${result.url}\n${result.snippet}`,
          )
          .join("\n\n");
      } catch (error) {
        return `Search failed: ${error instanceof Error ? error.message : String(error)}`;
      }
    });
  },
  {
    name: "web_search",
    description:
      "Search the web for current relevant information. Use for facts, news, or anything else that may have changed since the model's knowledge cutoff.",
    schema: z.object({
      query: z
        .string()
        .min(1)
        .max(200)
        .describe("The search query to execute."),
      maxResults: z
        .number()
        .int()
        .min(1)
        .max(10)
        .default(5)
        .describe("The maximum number of search results to return."),
    }),
    returnDirect: false,
  },
);

export const readUrlTool = tool(
  async ({ url, maxChars }) => {
    return withRateLimit(readUrlRateLimiter, async () => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000); // 15s timeout

        const res = await fetch(url, {
          signal: controller.signal,
          headers: { "User-Agent": "LangGraph-Agent/1.0 (research bot)" },
        });
        clearTimeout(timer);

        if (!res.ok) {
          throw new Error(`HTTP error: ${res.status} - ${res.statusText}`);
        }
        const content = res.headers.get("Content-Type") ?? "";
        if (!content.includes("text") && !content.includes("json")) {
          return `Cannot read URL ${url}: Unsupported content type ${content}`;
        }

        const html = await res.text();
        const text = html
          .replace(/<script[^>]*>([\s\S]*?)<\/script>/gi, "")
          .replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, "")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .replace(/\s{2,}/g, " ")
          .replace(/&nbsp;/g, " ")
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"')
          .trim();

        return text.length > maxChars
          ? `${text.slice(0, maxChars)}\n\n[truncated - ${text.length - maxChars} characters]`
          : text;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          return `Timeout: Failed to fetch ${url} within 15s time limit.`;
        }
        return `Error reading URL ${url}: ${error instanceof Error ? error.message : String(error)}`;
      }
    });
  },
  {
    name: "read_url",
    description:
      "Fetch a web page and return it's plain text content." +
      "Use after web_search to read the full of a relevant page. " +
      "Strip HTML tags, scripts, and styles, and return a clean text version of the page.",
    schema: z.object({
      url: z.string().url().describe("Full URL including https://"),
      maxChars: z
        .number()
        .int()
        .min(500)
        .max(20_000)
        .default(8000)
        .describe("The maximum number of characters to return. default(8 000)"),
    }),
    returnDirect: false,
  },
);

const noteStore: { tag: string | undefined; content: string }[] = [];

export const saveNoteTool = tool(
  async ({ note, tag }) => {
    return withRateLimit(saveNoteRateLimiter, async () => {
      noteStore.push({ tag, content: note });
      const label = tag ? `[${tag}]` : "";
      return `Note saved with label: ${label}`;
    });
  },
  {
    name: "save_note",
    description:
      "Save a finding, fact, or intermediate result to memory so you can reference it later." +
      "Use an optional tag to categories notes (e.g. 'finding', 'action', 'warning')",
    schema: z.object({
      note: z.string().min(1).max(2000).describe("The content to save."),
      tag: z
        .string()
        .optional()
        .describe("An optional tag to categorize the note."),
    }),
    returnDirect: false,
  },
);

export const saveUserPreferenceTool = tool(
  async ({ userId, preference, tag }) => {
    return withRateLimit(saveNoteRateLimiter, async () => {
      if (!userId) {
        return "Unable to save user preference: missing user id.";
      }

      await userMemoryStore.savePreference(userId, preference, tag);
      const label = tag ? ` [${tag}]` : "";
      return `Saved user preference${label}: ${preference}`;
    });
  },
  {
    name: "save_user_preference",
    description:
      "Store durable facts about the current user, such as preferences, identity details, goals, or constraints. Use this when the user shares something that should be remembered for future conversations.",
    schema: z.object({
      userId: z
        .string()
        .optional()
        .describe("The current user's id. Injected by the runtime."),
      preference: z
        .string()
        .min(1)
        .max(2000)
        .describe("The fact or preference to remember."),
      tag: z
        .string()
        .max(100)
        .optional()
        .describe(
          "Optional category such as name, preference, goal, or constraint.",
        ),
    }),
    returnDirect: false,
  },
);

export const tools = [
  webSearchTool,
  readUrlTool,
  saveNoteTool,
  saveUserPreferenceTool,
];

type AnyTool = {
  name: string;
  invoke(input: unknown): Promise<unknown>;
};

export const toolsByName = new Map<string, AnyTool>(
  tools.map((toolInstance) => [toolInstance.name, toolInstance as AnyTool]),
);
