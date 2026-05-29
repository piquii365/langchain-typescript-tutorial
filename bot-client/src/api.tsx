import axios, { type AxiosInstance } from "axios";
import type { ChatThreadDetail, ChatThreadSummary } from "./types/chat.types";
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

export type DocumentUploadRecord = {
  filename: string;
  storedAs: string;
  bytes: number;
  mimetype: string;
};

export type DocumentUploadResponse = {
  ok: boolean;
  uploadDir: string;
  uploads: DocumentUploadRecord[];
};

export type DocumentIngestResponse = {
  totalDocs: number;
  totalChunks: number;
  skippedDuplicates: number;
  durationMs: number;
  sourceDir: string;
  collectionName: string;
};

export type ChatStreamEvent =
  | { type: "token"; data: string }
  | { type: "tool_start"; data: { name: string; input: unknown } }
  | { type: "tool_end"; data: { name: string; output: unknown } }
  | {
      type: "approval_required";
      data: { threadId: string; interruptId: string; payload: unknown };
    }
  | { type: "done"; data: null }
  | { type: "error"; data: string }
  | { type: "run_id"; data: string };

type StreamRagChatArgs = {
  message: string;
  threadId: string;
  signal?: AbortSignal;
  onEvent: (event: ChatStreamEvent) => void;
};

export const api: AxiosInstance = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
}) as AxiosInstance;

api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (error.response) {
      const message =
        error.response.data?.error || "An error occurred. Please try again.";
      return Promise.reject(new Error(message));
    }
    return Promise.reject(
      new Error("Network error. Please check your connection."),
    );
  },
);

async function consumeSseResponse(
  response: Response,
  onEvent: (event: ChatStreamEvent) => void,
) {
  if (!response.body) {
    throw new Error("The stream response body is empty.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const handleBlock = (block: string) => {
    const data = block
      .split(/\r?\n/)
      .map((line) => line.trimStart())
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n")
      .trim();

    if (!data) {
      return;
    }

    if (data === "[DONE]") {
      return;
    }

    try {
      onEvent(JSON.parse(data) as ChatStreamEvent);
    } catch {
      throw new Error("Received malformed stream data.");
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    buffer += value ? decoder.decode(value, { stream: !done }) : "";

    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() ?? "";

    for (const rawBlock of blocks) {
      const block = rawBlock.trim();
      if (block) {
        handleBlock(block);
      }
    }

    if (done) {
      break;
    }
  }

  const trailingBlock = buffer.trim();
  if (trailingBlock) {
    handleBlock(trailingBlock);
  }
}

export async function streamRagChat({
  message,
  threadId,
  signal,
  onEvent,
}: StreamRagChatArgs) {
  const response = await fetch(
    `${API_URL.replace(/\/$/, "")}/chat/rag/stream`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      credentials: "include",
      body: JSON.stringify({ message, threadId }),
      signal,
    },
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Failed to start chat stream.");
  }

  await consumeSseResponse(response, onEvent);
}

export async function terminateRun(runId: string) {
  return api.post(`/chat/terminate`, { runId });
}

export async function getChatHistory(limit = 10): Promise<{
  threads: ChatThreadSummary[];
}> {
  return api.get(`/chat/history`, {
    params: {
      limit,
    },
  });
}

export async function getChatThread(
  threadId: string,
): Promise<ChatThreadDetail> {
  return api.get(`/chat/history/${threadId}`);
}

export type AuthUserResponse = {
  user: {
    id: string;
    email: string;
    name: string;
    companyName?: string;
    companyRole?: string;
    phoneNumber?: string;
    role: "user" | "admin";
    createdAt: string;
  } | null;
};

export async function getCurrentUser(): Promise<AuthUserResponse> {
  return api.get("/auth/me");
}

export async function loginUser(payload: { email: string; password: string }) {
  return api.post("/auth/login", payload);
}

export async function registerUser(payload: {
  name: string;
  email: string;
  password: string;
  companyName?: string;
  companyRole?: string;
  phoneNumber?: string;
}) {
  return api.post("/auth/register", payload);
}

export async function logoutUser() {
  return api.post("/auth/logout");
}

export async function uploadKnowledgeDocuments(files: File[]) {
  const formData = new FormData();

  for (const file of files) {
    formData.append("files", file, file.name);
  }

  const response = await api.post<DocumentUploadResponse>(
    "/knowledge/docs/upload",
    formData,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    },
  );

  return response as unknown as DocumentUploadResponse;
}

export async function ingestKnowledgeDocuments(payload: {
  sourceDir?: string;
  collectionName?: string;
  department?: string;
  docType?: string;
  batchSize?: number;
}) {
  const response = await api.post<DocumentIngestResponse>(
    "/knowledge/docs/ingest",
    payload,
  );

  return response as unknown as DocumentIngestResponse;
}
