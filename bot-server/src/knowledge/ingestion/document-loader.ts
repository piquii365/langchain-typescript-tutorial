import { Document } from "@langchain/core/documents";
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import { DocxLoader } from "@langchain/community/document_loaders/fs/docx";
import path from "path";
import fs from "node:fs/promises";

export interface KnowledgeDocMeta {
  source: string;
  filename: string;
  fileType: string;
  department?: string;
  docType?: string;
  version?: string;
  ingestedAt: number;
}

export async function loadDocumentsFromDir(
  dirPath: string,
  defaultMeta: Partial<KnowledgeDocMeta> = {},
): Promise<Document[]> {
  const docs: Document[] = [];

  const files = await walk(dirPath);

  for (const filePath of files) {
    const ext = path.extname(filePath).toLowerCase();

    try {
      if (ext === ".pdf") {
        const loader = new PDFLoader(filePath, {
          splitPages: true,
        });

        const pdfDocs = await loader.load();
        docs.push(
          ...pdfDocs.map((doc) => enrichDocument(doc, filePath, defaultMeta)),
        );
      } else if (ext === ".docx") {
        const loader = new DocxLoader(filePath);
        const wordDocs = loader.load();

        docs.push(
          ...(await wordDocs).map((doc) =>
            enrichDocument(doc, filePath, defaultMeta),
          ),
        );
      } else if (ext === ".txt" || ext === ".md") {
        const text = await fs.readFile(filePath, "utf-8");
        const doc = new Document({
          pageContent: cleanText(text),
          metadata: {},
        });
        docs.push(enrichDocument(doc, filePath, defaultMeta));
      }
    } catch (error) {
      console.error(`Failed to load ${filePath}`, error);
    }
  }
  return docs;
}
async function walk(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });

  const files = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        return walk(fullPath);
      }
      return fullPath;
    }),
  );
  return files.flat();
}
function enrichDocument(
  doc: Document,
  filePath: string,
  defaultMeta: Partial<KnowledgeDocMeta>,
): Document {
  return new Document({
    pageContent: cleanText(doc.pageContent),
    metadata: {
      ...doc.metadata,
      ...defaultMeta,
      source: filePath,
      filename: path.basename(filePath),
      fileType: path.extname(filePath).slice(1),
      ingestedAt: Date.now(),
    },
  });
}
function cleanText(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
