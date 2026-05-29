import { StateGraph, START, END, interrupt } from "@langchain/langgraph";
import { ChatOpenAI } from "@langchain/openai";
import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { AgentState, type AgentStateType } from "../state/agent-state.state.ts";
import { tools, toolsByName } from "../tools/index.ts";
import { env } from "../config/env.config.ts";
import { trimMessages } from "../memory/context-manager.memory.ts";
import { createCheckpointer } from "../memory/checkpointer.memory.ts";
import { userMemoryStore } from "../memory/long-term.memory.ts";

const checkpointer = await createCheckpointer();
const model = new ChatOpenAI({ model: "gpt-5" }).bindTools(tools);

const AGENT_SYSTEM_PROMPT =
  "You are a helpful assistant. Use the save_user_preference tool when the user shares durable personal facts or preferences that should be remembered for future conversations.";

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

  const memoryContext =
    relevantFacts.length > 0
      ? `Relevant facts about this user:\n${relevantFacts.map((fact) => `- ${fact}`).join("\n")}`
      : "";

  const systemPrompt = [AGENT_SYSTEM_PROMPT, memoryContext]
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

async function executeAction(proposedAction: any) {
  // Support AIMessage with tool_calls or a single tool call-like object
  const toolMessages: ToolMessage[] = [];

  const actionCalls =
    proposedAction instanceof AIMessage
      ? (proposedAction.tool_calls ?? [])
      : proposedAction.tool_calls
        ? proposedAction.tool_calls
        : [proposedAction];

  for (const toolCall of actionCalls) {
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
      const toolArgs = toolCall.args ?? {};
      const result = await tool.invoke(toolArgs);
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

  // Return single concatenated content for ease of use by review flow
  return toolMessages.map((m) => String(m.content)).join("\n\n");
}

async function reviewAndExecute(state: AgentStateType) {
  const proposedAction = state.messages[state.messages.length - 1];

  const humanDecision = interrupt({
    type: "approval_required",
    action: proposedAction,
    message: `Agent proposes: ${String((proposedAction as any).description ?? "an action")}. Do you approve?`,
  });

  if (humanDecision.approved) {
    const result = await executeAction(proposedAction);
    return {
      messages: [
        new ToolMessage({ content: result, tool_call_id: "approval" }),
      ],
    };
  }

  return {
    messages: [
      new ToolMessage({
        content: `Action rejected by user: ${humanDecision.reason ?? "no reason provided"}`,
        tool_call_id: "approval",
      }),
    ],
  };
}

function shouldContinue(state: AgentStateType): "tools" | "review" | "end" {
  const lastMessage = state.messages[state.messages.length - 1];
  if (state.iteration >= env.MAX_AGENT_ITERATIONS) {
    return "end";
  }
  if (
    lastMessage instanceof AIMessage &&
    (lastMessage.tool_calls?.length ?? 0) > 0
  ) {
    // If the model explicitly requests approval via a reserved tool name, route to review
    if (
      lastMessage.tool_calls?.some((c: any) => c.name === "approval_required")
    ) {
      return "review";
    }
    return "tools";
  }
  return "end";
}

const graph = new StateGraph(AgentState)
  .addNode("call_model", callModel)
  .addNode("execute_tools", async (state: AgentStateType) => {
    // Reuse executeAction by passing the last message
    const result = await executeAction(
      state.messages[state.messages.length - 1],
    );
    return {
      messages: [new ToolMessage({ content: result, tool_call_id: "execute" })],
      toolsUsed: [],
    };
  })
  .addNode("review_and_execute", reviewAndExecute)
  .addEdge(START, "call_model")
  .addConditionalEdges("call_model", shouldContinue, {
    tools: "execute_tools",
    review: "review_and_execute",
    end: END,
  })
  .addEdge("execute_tools", "call_model")
  .compile({ checkpointer });

export { graph as agentGraph };
