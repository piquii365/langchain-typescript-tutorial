import { Document } from "@langchain/core/documents";
import {
  RecursiveCharacterTextSplitter,
  MarkdownTextSplitter,
} from "@langchain/textsplitters";

const CHUNKERS = {
  prose: new RecursiveCharacterTextSplitter({
    chunkSize: 1200,
    chunkOverlap: 240,
    separators: ["\n\n", "\n", ". ", ""],
  }),
  code: new RecursiveCharacterTextSplitter({
    chunkSize: 2000,
    chunkOverlap: 400,
    separators: [
      "\n\n",
      "\nclass",
      "\nfunction",
      "\nconst",
      "\nlet",
      "\nvar",
      "\nimport",
      "\nexport",
      "\n",
    ],
  }),
  markdown: new MarkdownTextSplitter({
    chunkSize: 1500,
    chunkOverlap: 200,
  }),
};
type ChunkerType = keyof typeof CHUNKERS;

export async function chunkDocuments(
  docs: Document[],
  strategy: ChunkerType = "prose",
): Promise<Document[]> {
  const splitter = CHUNKERS[strategy];
  const chunks = await splitter.splitDocuments(docs);

  return chunks.map((chunk, i) => ({
    ...chunk,
    metadata: {
      ...chunk.metadata,
      chunkIndex: i,
      chunkyStrategy: strategy,
      charCount: chunk.pageContent.length,
    },
  }));
}
export function inferChunkStrategy(fileType: string): ChunkerType {
  if (fileType === "md") return "markdown";
  if (["py", "js", "ts", "java", "go", "rb"].includes(fileType)) return "code";
  return "prose";
}
