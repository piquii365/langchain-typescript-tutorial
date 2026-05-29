import { Annotation, messagesStateReducer } from "@langchain/langgraph";
import { BaseMessage } from "@langchain/core/messages";

export const AgentState = Annotation.Root({
  userId: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  messages: Annotation<BaseMessage[]>({
    reducer: messagesStateReducer,
    default: () => [],
  }),
  iteration: Annotation<number>({
    reducer: (_, next) => next,
    default: () => 0,
  }),
  taskStatus: Annotation<"running" | "completed" | "failed">({
    reducer: (_, next) => next,
    default: () => "running",
  }),
  toolsUsed: Annotation<string[]>({
    reducer: (current, next) => [...current, ...next],
    default: () => [],
  }),
  finalAnswer: Annotation<string | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),
});
export type AgentStateType = typeof AgentState.State;
