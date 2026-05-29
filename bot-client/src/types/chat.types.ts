export type Source = {
  ref?: string;
  source?: string;
  score?: number;
};

export type ChatMessage = {
  id?: string;
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
};

export type ChatThreadSummary = {
  threadId: string;
  title: string;
  preview: string;
  updatedAt: string;
  messageCount: number;
};

export type ChatThreadDetail = {
  threadId: string;
  updatedAt: string;
  messages: ChatMessage[];
};
