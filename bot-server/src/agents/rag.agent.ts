import { StateGraph, START, END, interrupt } from "@langchain/langgraph";
import { MemorySaver } from "@langchain/langgraph-checkpoint";
import { ChatOpenAI } from "@langchain/openai";
import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { AgentState, type AgentStateType } from "../state/agent-state.state.ts";
import {
  knowledgeSearchTool,
  searchCompanyKnowledge,
} from "../knowledge/rag-tool.ts";
import { webSearchTool, toolsByName } from "../tools/index.ts";
import { trimMessages } from "../memory/context-manager.memory.ts";
import { checkpointer } from "../memory/checkpointer.memory.ts";

const model = new ChatOpenAI({
  model: "gpt-5",
  timeout: 30000,
  maxRetries: 1,
}).bindTools([knowledgeSearchTool, webSearchTool]);

const RAG_AGENT_SYSTEM_PROMPT =
  "You are a dedicated RAG assistant. Prefer the company knowledge base first, cite it when relevant, and only request web_search when the answer needs current or external information that is not available in the internal knowledge base.";

function getLatestHumanMessage(
  messages: AgentStateType["messages"],
): string | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message instanceof HumanMessage) {
      return String(message.content);
    }
  }

  return null;
}

async function buildModelMessages(state: AgentStateType) {
  const latestHumanMessage = getLatestHumanMessage(state.messages);
  const companyKnowledge = latestHumanMessage
    ? await searchCompanyKnowledge(latestHumanMessage, {
        collection: "COMPANY_DOCS",
        topK: 5,
      })
    : "";

  const knowledgeContext =
    companyKnowledge.trim().length > 0
      ? `Relevant company knowledge:\n${companyKnowledge}`
      : "No relevant company knowledge was found for this question.";

  const systemPrompt = [RAG_AGENT_SYSTEM_PROMPT, knowledgeContext]
    .filter(Boolean)
    .join("\n\n");

  return trimMessages(state.messages, systemPrompt);
}

async function callModel(state: AgentStateType) {
  const messagesForModel = await buildModelMessages(state);
  const response = await model.invoke(messagesForModel);

  return {
    messages: [response],
    iteration: state.iteration + 1,
  };
}

function getRequestedWebSearches(lastMessage: AIMessage) {
  return (lastMessage.tool_calls ?? []).filter(
    (toolCall) => toolCall.name === "web_search",
  );
}

async function requestWebSearchApproval(state: AgentStateType) {
  const lastMessage = state.messages[state.messages.length - 1];
  if (!(lastMessage instanceof AIMessage)) {
    throw new Error("Expected last message to be an AIMessage");
  }

  const webSearchCalls = getRequestedWebSearches(lastMessage);
  if (webSearchCalls.length === 0) {
    return {
      messages: [],
    };
  }

  const requestedQuery = webSearchCalls
    .map((call) => String((call.args as { query?: unknown }).query ?? ""))
    .filter((query) => query.trim().length > 0)
    .join("; ");

  const humanDecision = interrupt({
    type: "web_search_approval_required",
    question:
      "The RAG agent wants to search the web for current or external information. Approve this web search?",
    query: requestedQuery,
    toolCalls: webSearchCalls.map((call) => ({
      id: call.id,
      name: call.name,
      args: call.args,
    })),
  }) as { approved?: boolean; reason?: string };

  const toolMessages: ToolMessage[] = [];

  for (const toolCall of lastMessage.tool_calls ?? []) {
    if (toolCall.name === "web_search") {
      if (!humanDecision.approved) {
        toolMessages.push(
          new ToolMessage({
            tool_call_id: toolCall.id ?? "web_search_approval",
            content: `Web search was rejected${humanDecision.reason ? `: ${humanDecision.reason}` : ""}. Answer using the company knowledge base only.`,
          }),
        );
        continue;
      }

      const webSearchArgs = toolCall.args as {
        query?: unknown;
        maxResults?: unknown;
      };
      const result = await webSearchTool.invoke({
        query: String(webSearchArgs.query ?? requestedQuery),
        ...(typeof webSearchArgs.maxResults === "number"
          ? { maxResults: webSearchArgs.maxResults }
          : {}),
      });
      toolMessages.push(
        new ToolMessage({
          tool_call_id: toolCall.id ?? "web_search",
          content: typeof result === "string" ? result : JSON.stringify(result),
        }),
      );
      continue;
    }

    const tool = toolsByName.get(toolCall.name);
    if (!tool) {
      toolMessages.push(
        new ToolMessage({
          tool_call_id: toolCall.id ?? "",
          content: `Unknown tool: ${toolCall.name}`,
        }),
      );
      continue;
    }

    try {
      const result = await tool.invoke(toolCall.args);
      toolMessages.push(
        new ToolMessage({
          tool_call_id: toolCall.id ?? "",
          content: typeof result === "string" ? result : JSON.stringify(result),
        }),
      );
    } catch (error) {
      toolMessages.push(
        new ToolMessage({
          tool_call_id: toolCall.id ?? "",
          content: `Error executing tool ${toolCall.name}: ${error instanceof Error ? error.message : String(error)}`,
        }),
      );
    }
  }

  if (!humanDecision.approved) {
    return {
      messages: toolMessages,
    };
  }

  return {
    messages: toolMessages,
    toolsUsed: ["web_search"],
  };
}

async function executeTools(state: AgentStateType) {
  const lastMessage = state.messages[state.messages.length - 1];
  if (!(lastMessage instanceof AIMessage)) {
    throw new Error("Expected last message to be an AIMessage");
  }

  const toolMessages: ToolMessage[] = [];
  const toolsUsed: string[] = [];

  for (const toolCall of lastMessage.tool_calls ?? []) {
    if (toolCall.name === "web_search") {
      continue;
    }

    const tool = toolsByName.get(toolCall.name);
    if (!tool) {
      toolMessages.push(
        new ToolMessage({
          tool_call_id: toolCall.id ?? "",
          content: `Unknown tool: ${toolCall.name}`,
        }),
      );
      continue;
    }

    try {
      const result = await tool.invoke(toolCall.args);
      toolMessages.push(
        new ToolMessage({
          tool_call_id: toolCall.id ?? "",
          content: typeof result === "string" ? result : JSON.stringify(result),
        }),
      );
      toolsUsed.push(toolCall.name);
    } catch (error) {
      toolMessages.push(
        new ToolMessage({
          tool_call_id: toolCall.id ?? "",
          content: `Error executing tool ${toolCall.name}: ${error instanceof Error ? error.message : String(error)}`,
        }),
      );
    }
  }

  return {
    messages: toolMessages,
    toolsUsed,
  };
}

function shouldContinue(state: AgentStateType): "approval" | "tools" | "end" {
  const lastMessage = state.messages[state.messages.length - 1];
  if (
    lastMessage instanceof AIMessage &&
    (lastMessage.tool_calls?.length ?? 0) > 0
  ) {
    if (getRequestedWebSearches(lastMessage).length > 0) {
      return "approval";
    }
    return "tools";
  }

  return "end";
}

function createRagAgentGraph(checkpointerInstance: any) {
  return new StateGraph(AgentState)
    .addNode("call_model", callModel)
    .addNode("execute_tools", executeTools)
    .addNode("request_web_search_approval", requestWebSearchApproval)
    .addEdge(START, "call_model")
    .addConditionalEdges("call_model", shouldContinue, {
      approval: "request_web_search_approval",
      tools: "execute_tools",
      end: END,
    })
    .addEdge("execute_tools", "call_model")
    .addEdge("request_web_search_approval", "call_model")
    .compile({ checkpointer: checkpointerInstance });
}

const ragAgentGraph = createRagAgentGraph(checkpointer);
const anonymousRagAgentGraph = createRagAgentGraph(new MemorySaver());

export { anonymousRagAgentGraph, createRagAgentGraph, ragAgentGraph };
