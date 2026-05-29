import type { FastifyInstance } from "fastify";
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  ingestKnowledgeBase,
  type IngestResult,
} from "../knowledge/ingestion/pipeline.ts";
import { requireSessionUser } from "./auth-routes.api.ts";

const DOCS_ROOT = path.resolve(process.cwd(), "src", "docs");
const UPLOAD_DIR = path.join(DOCS_ROOT, "uploads");

type UploadRecord = {
  filename: string;
  storedAs: string;
  bytes: number;
  mimetype: string;
};

function resolveDocsPath(input: string | undefined) {
  const candidate = path.resolve(DOCS_ROOT, input ?? ".");
  const relative = path.relative(DOCS_ROOT, candidate);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("sourceDir must stay within src/docs");
  }
  return candidate;
}

type IngestResponse = IngestResult & {
  sourceDir: string;
  collectionName: string;
};

export async function registerDocumentsRoutes(app: FastifyInstance) {
  app.post("/knowledge/docs/upload", async (request, reply) => {
    const user = requireSessionUser(request, reply);
    if (!user) {
      return;
    }

    await fs.mkdir(UPLOAD_DIR, { recursive: true });

    const uploads: UploadRecord[] = [];

    for await (const part of request.files()) {
      if (part.type !== "file") {
        continue;
      }

      const safeName = path.basename(part.filename || "document");
      const storedAs = `${Date.now()}-${randomUUID()}-${safeName}`;
      const targetPath = path.join(UPLOAD_DIR, storedAs);

      const buffer = await part.toBuffer();
      await fs.writeFile(targetPath, buffer);
      uploads.push({
        filename: safeName,
        storedAs,
        bytes: buffer.length,
        mimetype: part.mimetype,
      });
    }

    if (uploads.length === 0) {
      return reply
        .code(400)
        .send({ error: "At least one document is required." });
    }

    return {
      ok: true,
      uploadDir: path.relative(process.cwd(), UPLOAD_DIR),
      uploads,
    };
  });

  app.post(
    "/knowledge/docs/ingest",
    async (request, reply): Promise<IngestResponse | void> => {
      const user = requireSessionUser(request, reply);
      if (!user) {
        return;
      }

      try {
        const body = request.body as {
          sourceDir?: string;
          collectionName?: string;
          department?: string;
          docType?: string;
          batchSize?: number;
        };

        const sourceDir = resolveDocsPath(body.sourceDir);
        const collectionName =
          body.collectionName?.trim() || "company-knowledge";

        const result = await ingestKnowledgeBase({
          sourceDir,
          collectionName,
          department: body.department?.trim() || undefined,
          docType: body.docType?.trim() || undefined,
          batchSize: body.batchSize,
        });

        return {
          ...result,
          sourceDir: path.relative(process.cwd(), sourceDir),
          collectionName,
        };
      } catch (error) {
        return reply.code(400).send({
          error:
            error instanceof Error ? error.message : "Invalid ingest request.",
        });
      }
    },
  );
}
