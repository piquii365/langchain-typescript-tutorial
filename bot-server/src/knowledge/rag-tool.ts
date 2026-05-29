import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { Document } from "@langchain/core/documents";
import { hybridSearch } from "./retrieval/hybrid-search.ts";
import { rerankDocuments } from "./retrieval/reranker.ts";
import { COLLECTIONS } from "./retrieval/chroma-store.ts";
import { getChromaStore } from "./retrieval/chroma-store.ts";

type KnowledgeSearchOptions = {
  collection?: keyof typeof COLLECTIONS;
  department?: string;
  topK?: number;
};

type StoredKnowledgeDocument = {
  pageContent: string;
  metadata: Record<string, unknown>;
};

async function getStoredKnowledgeDocuments(
  collectionName: string,
  limit: number,
): Promise<StoredKnowledgeDocument[]> {
  const store = getChromaStore(collectionName);
  const collection = await store.ensureCollection();
  const count =
    typeof collection.count === "function" ? await collection.count() : limit;
  const result = await collection.get({
    limit: Math.min(count, limit),
    include: ["documents", "metadatas"],
  });

  const documents = result.documents ?? [];
  const metadatas = result.metadatas ?? [];

  return documents.map((pageContent, index) => ({
    pageContent: pageContent ?? "",
    metadata: (metadatas[index] ?? {}) as Record<string, unknown>,
  }));
}

function scoreStoredDocument(
  query: string,
  doc: StoredKnowledgeDocument,
): number {
  const queryTerms = query
    .toLowerCase()
    .split(/\W+/)
    .map((term) => term.trim())
    .filter((term) => term.length >= 3);

  if (queryTerms.length === 0) {
    return 0;
  }

  const haystack =
    `${doc.pageContent}\n${JSON.stringify(doc.metadata)}`.toLowerCase();
  return queryTerms.reduce(
    (score, term) => score + (haystack.includes(term) ? 1 : 0),
    0,
  );
}

function formatKnowledgeDocuments(
  docs: Array<Document | StoredKnowledgeDocument>,
): string {
  if (docs.length === 0) {
    return "No relevant information found in the knowledge base.";
  }

  return docs
    .map((doc, index) => {
      const metadata = doc.metadata as Record<string, unknown>;
      const source = String(metadata.filename ?? metadata.source ?? "unknown");
      const docDepartment = String(metadata.department ?? "general");
      const docType = String(metadata.docType ?? "document");
      const content = doc.pageContent.trim();

      return `[${index + 1}] Source: ${source} (${docDepartment}, ${docType})\n${content}`;
    })
    .join("\n\n---\n\n");
}

export async function searchCompanyKnowledge(
  query: string,
  options: KnowledgeSearchOptions = {},
): Promise<string> {
  const collection = options.collection ?? "COMPANY_DOCS";
  const collectionName = COLLECTIONS[collection] ?? COLLECTIONS.COMPANY_DOCS;
  const topK = options.topK ?? 5;

  try {
    const filter = options.department
      ? { department: options.department }
      : undefined;
    const candidates = await hybridSearch(
      query,
      collectionName,
      topK * 3,
      filter,
    );

    if (candidates.length > 0) {
      const reranked = await rerankDocuments(query, candidates, topK);
      return formatKnowledgeDocuments(reranked);
    }
  } catch (error) {
    console.warn(
      `Knowledge search fell back to stored-doc inspection: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const storedDocs = await getStoredKnowledgeDocuments(collectionName, 200);
  const ranked = storedDocs
    .map((doc) => ({ doc, score: scoreStoredDocument(query, doc) }))
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, topK)
    .map(({ doc }) => doc);

  if (ranked.length > 0) {
    return `Knowledge search used a local keyword fallback because the semantic retriever failed.\n\n${formatKnowledgeDocuments(ranked)}`;
  }

  const sampleDocs = storedDocs.slice(0, topK);
  if (sampleDocs.length > 0) {
    return `I couldn't find a strong semantic match, so here are the most recently stored documents in the collection:\n\n${formatKnowledgeDocuments(sampleDocs)}`;
  }

  return "Sorry, I couldn't find any relevant information in the knowledge base.";
}

export const knowledgeSearchTool = tool(
  async ({ query, collection, department, topK }) => {
    return searchCompanyKnowledge(query, {
      collection,
      ...(department ? { department } : {}),
      topK,
    });
  },
  {
    name: "search_company_knowledge",
    description:
      "Search the internal company knowledge base. Use this about company polices, procedures. internal documentation, runbooks, HR polices and engineering standards.",
    schema: z.object({
      query: z
        .string()
        .min(3)
        .describe(
          "Specific search query. Be as specific as possible to get the best results.",
        ),
      collection: z
        .enum(["COMPANY_DOCS", "ENGINEERING", "HR", "SUPPORT_TICKETS"])
        .default("COMPANY_DOCS")
        .describe("Which knowledge collection to search"),
      department: z
        .string()
        .optional()
        .describe(
          "Optional filter for department, e.g. 'engineering', 'hr', 'support'",
        ),
      topK: z.number().min(1).max(10).default(5),
    }),
  },
);
