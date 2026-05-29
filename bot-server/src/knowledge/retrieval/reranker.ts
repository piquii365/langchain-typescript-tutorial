import { HuggingFaceInferenceEmbeddings } from "@langchain/community/embeddings/hf";
import { Document } from "@langchain/core/documents";
import { env } from "../../config/env.config.ts";
export async function rerankDocuments(
  query: string,
  docs: Document[],
  topK: number = 5,
): Promise<Document[]> {
  if (docs.length <= topK) return docs;

  const response = await fetch(
    "https://api-inference.huggingface.co/models/BAAI/bge-rerank-base",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.HUGGINGFACE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        inputs: docs.map((doc) => ({
          text: query,
          text_pair: doc.pageContent.slice(0, 512),
        })),
      }),
    },
  );

  const scores = (await response.json()) as number[];
  return docs
    .map((doc, idx) => ({ doc, score: scores[idx] ?? 0 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map(({ doc }) => doc);
}
