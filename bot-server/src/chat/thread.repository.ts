import { getRedisClient } from "../lib/redis.client.ts";

export type ChatThreadSummary = {
  threadId: string;
  title: string;
  preview: string;
  updatedAt: string;
  messageCount: number;
};

type ChatThreadRecord = ChatThreadSummary & {
  ownerId: string;
};

const THREADS_KEY_PREFIX = "chat:threads:user:";
const THREAD_KEY_PREFIX = "chat:thread:";

function sortThreadsByRecency(
  threads: ChatThreadSummary[],
): ChatThreadSummary[] {
  return [...threads].sort((left, right) =>
    right.updatedAt.localeCompare(left.updatedAt),
  );
}

function safeParseThreadMap(
  raw: string | null,
): Record<string, ChatThreadRecord> {
  if (!raw) {
    return {};
  }

  try {
    return JSON.parse(raw) as Record<string, ChatThreadRecord>;
  } catch {
    return {};
  }
}

export class ChatThreadRepository {
  private getUserThreadsKey(userId: string) {
    return `${THREADS_KEY_PREFIX}${userId}`;
  }

  private getThreadKey(threadId: string) {
    return `${THREAD_KEY_PREFIX}${threadId}`;
  }

  async upsertThread(
    userId: string,
    summary: ChatThreadSummary,
  ): Promise<void> {
    const client = await getRedisClient();
    const userThreadsKey = this.getUserThreadsKey(userId);
    const raw = await client.get(userThreadsKey);
    const threads = safeParseThreadMap(raw);

    threads[summary.threadId] = {
      ownerId: userId,
      ...summary,
    };

    await client.set(userThreadsKey, JSON.stringify(threads));
    await client.set(
      this.getThreadKey(summary.threadId),
      JSON.stringify({ ownerId: userId, ...summary }),
    );
  }

  async listThreads(userId: string, limit = 10): Promise<ChatThreadSummary[]> {
    const client = await getRedisClient();
    const raw = await client.get(this.getUserThreadsKey(userId));
    const threads = safeParseThreadMap(raw);

    return sortThreadsByRecency(
      Object.values(threads)
        .filter((thread) => thread.ownerId === userId)
        .map(({ ownerId: _ownerId, ...summary }) => summary)
        .slice(0, limit),
    );
  }

  async getThread(
    userId: string,
    threadId: string,
  ): Promise<ChatThreadRecord | null> {
    const client = await getRedisClient();
    const raw = await client.get(this.getThreadKey(threadId));

    if (!raw) {
      return null;
    }

    const thread = JSON.parse(raw) as ChatThreadRecord;
    if (thread.ownerId !== userId) {
      return null;
    }

    return thread;
  }

  async deleteThread(userId: string, threadId: string): Promise<void> {
    const client = await getRedisClient();
    const raw = await client.get(this.getUserThreadsKey(userId));
    const threads = safeParseThreadMap(raw);

    delete threads[threadId];

    await client.set(this.getUserThreadsKey(userId), JSON.stringify(threads));
    await client.del(this.getThreadKey(threadId));
  }
}

export const chatThreadRepository = new ChatThreadRepository();
