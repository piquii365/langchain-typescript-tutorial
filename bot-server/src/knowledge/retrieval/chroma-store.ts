import { HuggingFaceInferenceEmbeddings } from "@langchain/community/embeddings/hf";
import { Chroma } from "@langchain/community/vectorstores/chroma";
import { env } from "../../config/env.config.ts";

export function getEmbeddings() {
  return new HuggingFaceInferenceEmbeddings({
    apiKey: env.HUGGINGFACE_API_KEY,
    model: "BAAI/bge-base-en-v1.5",
  });
}

const storeCache = new Map<string, Chroma>();

export function getChromaStore(collectionName: string): Chroma {
  if (storeCache.has(collectionName)) {
    return storeCache.get(collectionName)!;
  }
  const store = new Chroma(getEmbeddings(), {
    collectionName,
    url: env.CHROMA_URL ?? "http://localhost:8000",
    collectionMetadata: {
      "hnsw:space": "cosine",
    },
  });
  storeCache.set(collectionName, store);
  return store;
}
export interface RetrievalOptions {
  k?: number;
  scoreThreshold?: number;
  filter?: {
    department?: string;
    docType?: string;
    fileType?: string;
  };
}

export async function retrieveDocuments(
  query: string,
  collectionName: string,
  options: RetrievalOptions = {},
) {
  const { k = 8, scoreThreshold = 0.35, filter } = options;
  const store = getChromaStore(collectionName);

  const whereClause = buildWhereClause(filter);
  const results = await store.similaritySearchWithScore(query, k, whereClause);

  return results
    .filter(([_, score]) => score > scoreThreshold)
    .map(([doc, score]) => ({ doc, score }));
}

function buildWhereClause(
  filter?: RetrievalOptions["filter"],
): Record<string, unknown> | undefined {
  if (!filter) {
    return undefined;
  }
  const conditions = Object.entries(filter)
    .filter(([_, v]) => v !== undefined)
    .map(([k, v]) => ({ [k]: { $eq: v } }));

  return { $and: conditions };
}

export const COLLECTIONS = {
  COMPANY_DOCS: "company-knowledge",
  SUPPORT_TICKETS: "support-history",
  ENGINEERING: "engineering-docs",
  HR: "hr-policies",
} as const;
