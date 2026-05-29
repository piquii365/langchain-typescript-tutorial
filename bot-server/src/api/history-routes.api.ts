import type { FastifyInstance } from "fastify";
import { chatThreadRepository } from "../chat/thread.repository.ts";
import { checkpointer } from "../memory/checkpointer.memory.ts";
import { requireSessionUser } from "./auth-routes.api.ts";

type ChatMessageDto = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

type ChatThreadSummaryDto = {
  threadId: string;
  title: string;
  preview: string;
  updatedAt: string;
  messageCount: number;
};

function toChatMessages(messages: unknown): ChatMessageDto[] {
  if (!Array.isArray(messages)) {
    return [];
  }

  const chatMessages: ChatMessageDto[] = [];

  messages.forEach((message, index) => {
    const content = String(
      (message as { content?: unknown }).content ?? "",
    ).trim();
    if (!content) {
      return;
    }

    const type = (message as { _getType?: () => string })._getType?.();
    if (type === "human") {
      chatMessages.push({
        id: String((message as { id?: unknown }).id ?? `user-${index}`),
        role: "user",
        content,
      });
      return;
    }

    chatMessages.push({
      id: String((message as { id?: unknown }).id ?? `assistant-${index}`),
      role: "assistant",
      content,
    });
  });

  return chatMessages;
}

export async function registerHistoryRoutes(app: FastifyInstance) {
  app.get("/chat/history", async (request, reply) => {
    const user = requireSessionUser(request, reply);
    if (!user) {
      return;
    }

    const { limit } = request.query as { limit?: string };
    const parsedLimit = Number(limit);
    const normalizedLimit =
      Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 10;

    const threads = await chatThreadRepository.listThreads(
      user.id,
      normalizedLimit,
    );

    return {
      threads,
    } satisfies { threads: ChatThreadSummaryDto[] };
  });

  app.get("/chat/history/:threadId", async (request, reply) => {
    const user = requireSessionUser(request, reply);
    if (!user) {
      return;
    }

    const { threadId } = request.params as { threadId: string };
    const thread = await chatThreadRepository.getThread(user.id, threadId);
    if (!thread) {
      return reply.code(404).send({ error: "Chat thread not found." });
    }

    const tuple = await checkpointer.getTuple({
      configurable: {
        thread_id: threadId,
      },
    });

    if (!tuple) {
      return reply.code(404).send({ error: "Chat thread not found." });
    }

    return {
      threadId,
      updatedAt: tuple.checkpoint.ts,
      messages: toChatMessages(tuple.checkpoint.channel_values.messages),
    };
  });
}
