import { Chroma } from "@langchain/community/vectorstores/chroma";
import { Document } from "@langchain/core/documents";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { loadDocumentsFromDir } from "./document-loader.ts";
import { chunkDocuments, inferChunkStrategy } from "./chunker.ts";
import { getEmbeddings } from "../retrieval/chroma-store.ts";

export interface IngestResult {
  totalDocs: number;
  totalChunks: number;
  skippedDuplicates: number;
  durationMs: number;
}

export async function ingestKnowledgeBase(options: {
  sourceDir: string;
  collectionName: string;
  department?: string;
  docType?: string;
  batchSize?: number;
}): Promise<IngestResult> {
  const {
    sourceDir,
    collectionName,
    department,
    docType,
    batchSize = 100,
  } = options;
  const startTime = Date.now();
  const defaultMeta = {
    ...(department ? { department } : {}),
    ...(docType ? { docType } : {}),
  };

  console.log(`Loading documents from ${sourceDir}...`);
  const rawDocs = await loadDocumentsFromDir(sourceDir, defaultMeta);
  console.log(
    `Loaded ${rawDocs.length} documents. Inferring chunk strategy...`,
  );

  const allChunks: Document[] = [];
  for (const doc of rawDocs) {
    const strategy = inferChunkStrategy(doc.metadata.fileType as string);
    const chunks = await chunkDocuments([doc], strategy);
    allChunks.push(...chunks);
  }
  console.log(
    `Chunked into ${allChunks.length} pieces. Generating embeddings...`,
  );

  const seen = new Set<string>();
  const uniqueChunks = allChunks.filter((chunk) => {
    const hash = createHash("sha256")
      .update(chunk.pageContent.trim())
      .digest("hex")
      .slice(0, 16);

    if (seen.has(hash)) {
      return false;
    }
    seen.add(hash);
    return true;
  });
  const skipped = allChunks.length - uniqueChunks.length;
  if (skipped > 0) {
    console.log(`Skipped ${skipped} duplicate chunks.`);
  }
  const store = new Chroma(getEmbeddings(), {
    collectionName,
    url: process.env.CHROMA_URL ?? "http://localhost:8000",
    collectionMetadata: {
      "hnsw:space": "cosine",
    },
  });
  for (let i = 0; i < uniqueChunks.length; i += batchSize) {
    const batch = uniqueChunks.slice(i, i + batchSize);
    await store.addDocuments(batch);
    console.log(
      `Added batch ${i / batchSize + 1} of ${Math.ceil(uniqueChunks.length / batchSize)}`,
    );
  }
  return {
    totalDocs: rawDocs.length,
    totalChunks: uniqueChunks.length,
    skippedDuplicates: skipped,
    durationMs: Date.now() - startTime,
  };
}

async function main() {
  await ingestKnowledgeBase({
    sourceDir: "src/docs/",
    collectionName: "company-knowledge",
    department: "administration",
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
