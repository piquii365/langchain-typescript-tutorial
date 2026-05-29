import { fileURLToPath } from "node:url";
import { ChatOpenAI } from "@langchain/openai";
import { searchCompanyKnowledge } from "../rag-tool.ts";
import { COLLECTIONS } from "../retrieval/chroma-store.ts";

const DEFAULT_QUERIES = [
  "ZHD Consulting",
  "company profile",
  "about services",
  "company services",
  "ZHD company profile",
];

async function main() {
  const [query = "ZHD Consulting", limitArg = "8"] = process.argv.slice(2);
  const parsedLimit = Number.parseInt(limitArg, 10);
  const topK =
    Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 8;
  const queries = Array.from(
    new Set(
      [query, ...DEFAULT_QUERIES].map((item) => item.trim()).filter(Boolean),
    ),
  );

  console.log(`Collection: ${COLLECTIONS.COMPANY_DOCS}`);
  console.log(`Queries: ${queries.join(" | ")}`);
  console.log(`Top K: ${topK}`);
  console.log("--- Retrieval ---");

  const retrievals = await Promise.all(
    queries.map(async (currentQuery) => ({
      query: currentQuery,
      result: await searchCompanyKnowledge(currentQuery, {
        collection: "COMPANY_DOCS",
        topK,
      }),
    })),
  );

  const retrieved = retrievals
    .map(({ query: currentQuery, result }) => `### ${currentQuery}\n${result}`)
    .join("\n\n");

  console.log(retrieved);
  console.log("--- Summary ---");

  const summarizer = new ChatOpenAI({ model: "gpt-5" });
  const summary = await summarizer.invoke([
    {
      role: "system",
      content:
        "Summarize the retrieved company knowledge about ZHD Consulting. Keep it concise, factual, and organized by themes. Do not invent details that are not in the retrieved context.",
    },
    {
      role: "user",
      content: `Summarize everything you have about ZHD Consulting from this retrieval context:\n\n${retrieved}`,
    },
  ]);

  console.log(String(summary.content));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
