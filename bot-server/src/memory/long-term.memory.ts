import { Chroma } from "@langchain/community/vectorstores/chroma";
import { HuggingFaceInferenceEmbeddings } from "@langchain/community/embeddings/hf";
import { Document } from "@langchain/core/documents";
import { env } from "../config/env.config.ts";

type UserMemoryMetadata = {
  kind?: "fact" | "preference" | "profile" | "note";
  tag?: string | undefined;
  source?: string | undefined;
};

export class UserMemoryStore {
  private store: Chroma;

  static async create() {
    const embeddings = new HuggingFaceInferenceEmbeddings({
      model: "BAAI/bge-small-en-v1.5",
      apiKey: env.HUGGINGFACE_API_KEY,
    });

    const store = new Chroma(embeddings, {
      collectionName: "user-memory",
      url: env.CHROMA_URL,
      collectionMetadata: {
        "hnsw:space": "cosine",
      },
    });
    return new UserMemoryStore(store);
  }

  private constructor(store: Chroma) {
    this.store = store;
  }

  async remember(
    userId: string,
    fact: string,
    metadata: UserMemoryMetadata = {},
  ): Promise<void> {
    await this.store.addDocuments([
      new Document({
        pageContent: fact,
        metadata: {
          userId,
          timestamp: Date.now(),
          kind: metadata.kind ?? "fact",
          tag: metadata.tag,
          source: metadata.source,
        },
      }),
    ]);
  }

  async savePreference(
    userId: string,
    preference: string,
    tag?: string,
  ): Promise<void> {
    await this.remember(userId, preference, {
      kind: "preference",
      ...(tag ? { tag } : {}),
    });
  }

  async recall(
    userId: string,
    query: string,
    k: number = 5,
  ): Promise<string[]> {
    const results = await this.store.similaritySearch(query, k, { userId });
    return results.map((doc) => doc.pageContent);
  }

  async clearMemory(userId: string): Promise<void> {
    await this.store.delete({ filter: { userId } });
  }
}

export const userMemoryStore = await UserMemoryStore.create();
