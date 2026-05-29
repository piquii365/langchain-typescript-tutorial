import { StateGraph, START, END } from "@langchain/langgraph";
import { MemorySaver } from "@langchain/langgraph-checkpoint";
import { ChatOpenAI } from "@langchain/openai";
import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { AgentState, type AgentStateType } from "../state/agent-state.state.ts";
import { tools, toolsByName } from "../tools/index.ts";
import { env } from "../config/env.config.ts";
import { searchCompanyKnowledge } from "../knowledge/rag-tool.ts";
import { trimMessages } from "../memory/context-manager.memory.ts";
import { checkpointer } from "../memory/checkpointer.memory.ts";
import { userMemoryStore } from "../memory/long-term.memory.ts";

const AGENT_SYSTEM_PROMPT =
  "You are a helpful assistant. Use web_search for current information about external topics, and save_user_preference when the user shares durable personal facts or preferences that should be remembered for future conversations.";

const model = new ChatOpenAI({
  model: "gpt-5",
  timeout: 30000, // 30 second timeout for knowledge queries
  maxRetries: 1,
}).bindTools(tools);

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
  const relevantFacts =
    state.userId && latestHumanMessage
      ? await userMemoryStore.recall(state.userId, latestHumanMessage, 5)
      : [];

  const companyKnowledge = latestHumanMessage
    ? await searchCompanyKnowledge(latestHumanMessage, {
        collection: "COMPANY_DOCS",
        topK: 4,
      })
    : "";

  const memoryContext =
    relevantFacts.length > 0
      ? `Relevant facts about this user:\n${relevantFacts.map((fact) => `- ${fact}`).join("\n")}`
      : "";

  const knowledgeContext =
    typeof companyKnowledge === "string" && companyKnowledge.trim().length > 0
      ? `Relevant company knowledge (from search_company_knowledge tool):\n${companyKnowledge}`
      : "";

  const systemPrompt = [AGENT_SYSTEM_PROMPT, memoryContext, knowledgeContext]
    .filter(Boolean)
    .join("\n\n");

  return trimMessages(state.messages, systemPrompt);
}

async function callModel(state: AgentStateType) {
  const messagesForModel = await buildModelMessages(state);

  let response;
  try {
    response = await model.invoke(messagesForModel);
  } catch (error) {
    throw error;
  }

  // If the model returns no content and no tool calls, check if we have knowledge context to return
  if (
    (!response.content || String(response.content).trim().length === 0) &&
    (!response.tool_calls || response.tool_calls.length === 0)
  ) {
    const latestHumanMessage = getLatestHumanMessage(state.messages);
    if (latestHumanMessage) {
      const knowledgeContent = await searchCompanyKnowledge(
        latestHumanMessage,
        {
          collection: "COMPANY_DOCS",
          topK: 4,
        },
      );
      if (knowledgeContent.trim().length > 0) {
        const fallbackMessage = new AIMessage(knowledgeContent);
        return {
          messages: [fallbackMessage],
          iteration: state.iteration + 1,
        };
      }
    }
  }

  return {
    messages: [response],
    iteration: state.iteration + 1,
  };
}

async function executeTools(state: AgentStateType) {
  const lastMessage = state.messages[state.messages.length - 1];
  if (!(lastMessage instanceof AIMessage))
    throw new Error("Expected last message to be an AIMessage");

  const toolMessages: ToolMessage[] = [];
  const toolsUsed: string[] = [];

  for (const toolCall of lastMessage.tool_calls ?? []) {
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
      const toolArgs =
        toolCall.name === "save_user_preference"
          ? { ...toolCall.args, userId: state.userId }
          : toolCall.args;

      const result = await tool.invoke(toolArgs);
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

function shouldContinue(state: AgentStateType): "tools" | "end" {
  const lastMessage = state.messages[state.messages.length - 1];
  if (state.iteration >= env.MAX_AGENT_ITERATIONS) {
    return "end";
  }
  if (
    lastMessage instanceof AIMessage &&
    (lastMessage.tool_calls?.length ?? 0) > 0
  ) {
    return "tools";
  }
  return "end";
}

function createAgentGraph(checkpointerInstance: any) {
  return new StateGraph(AgentState)
    .addNode("call_model", callModel)
    .addNode("execute_tools", executeTools)
    .addEdge(START, "call_model")
    .addConditionalEdges("call_model", shouldContinue, {
      tools: "execute_tools",
      end: END,
    })
    .addEdge("execute_tools", "call_model")
    .compile({ checkpointer: checkpointerInstance });
}

const agentGraph = createAgentGraph(checkpointer);
const anonymousAgentGraph = createAgentGraph(new MemorySaver());

export { anonymousAgentGraph, agentGraph, createAgentGraph };
