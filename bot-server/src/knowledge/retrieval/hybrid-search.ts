import MinSearch from "minisearch";
import { Document } from "@langchain/core/documents";
import { retrieveDocuments } from "./chroma-store.ts";

const keyIndexCache = new Map<string, MinSearch>();

export async function buildKeywordIndex(
  docs: Array<{
    id: string;
    content: string;
    metadata: Record<string, unknown>;
  }>,
  collectionName: string,
): Promise<void> {
  const index = new MinSearch({
    fields: ["content"],
    storeFields: ["content", "metadata"],
    searchOptions: { boost: { content: 1 }, fuzzy: 0.2 },
  });
  index.addAll(docs);
  keyIndexCache.set(collectionName, index);
}

export async function hybridSearch(
  query: string,
  collectionName: string,
  topK: number = 8,
  filter?: {
    department?: string;
    docType?: string;
    fileType?: string;
  },
): Promise<Document[]> {
  const retrievalOptions = filter ? { k: topK * 2, filter } : { k: topK * 2 };
  const [vectorResults, keywordIndex] = await Promise.all([
    retrieveDocuments(query, collectionName, retrievalOptions),
    Promise.resolve(keyIndexCache.get(collectionName)),
  ]);

  const vectorRanking = vectorResults.map((r) => ({
    id: hashContent(r.doc.pageContent),
    doc: r.doc,
  }));

  let keywordRanking: typeof vectorRanking = [];
  if (keywordIndex) {
    const kwResults = keywordIndex.search(query).slice(0, topK * 2);
    keywordRanking = kwResults.map((r) => ({
      id: r.id as string,
      doc: new Document({
        pageContent: r.content as string,
        metadata: r.metadata as Record<string, unknown>,
      }),
    }));
  }
  return reciprocalRankFusion([vectorRanking, keywordRanking], topK);
}

function reciprocalRankFusion(
  rankings: Array<Array<{ id: string; doc: Document }>>,
  k = 60,
): Document[] {
  const scores = new Map<string, { score: number; doc: Document }>();

  for (const ranking of rankings) {
    ranking.forEach(({ id, doc }, rank) => {
      const rrf = 1 / (k + rank + 1);
      const prev = scores.get(id);
      scores.set(id, { score: (prev?.score ?? 0) + rrf, doc });
    });
  }
  return [...scores.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map(({ doc }) => doc);
}

function hashContent(text: string): string {
  return text.slice(0, 32).replace(/\s/g, "-");
}
