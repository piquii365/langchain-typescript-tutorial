import Fastify from "fastify";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import { fileURLToPath } from "node:url";
import { env } from "./config/env.config.ts";
import { registerAuthPlugin } from "./auth/auth.plugin.ts";
import { registerAuthRoutes } from "./api/auth-routes.api.ts";
import { registerDocumentsRoutes } from "./api/documents-routes.api.ts";
import { registerHistoryRoutes } from "./api/history-routes.api.ts";
import { registerStreamingRoutes } from "./api/streaming-routes.api.ts";
import { registerApprovalRoutes } from "./api/approval-routes.api.ts";

export async function createServer() {
  const app = Fastify({ logger: true });

  await app.register(cors, {
    origin: ["http://localhost:5173"],
    methods: ["GET", "POST", "OPTIONS"],
    credentials: true,
  });

  await app.register(multipart, {
    limits: {
      files: 10,
      fileSize: 25 * 1024 * 1024,
    },
  });

  app.get("/health", async () => ({ status: "ok" }));

  await registerAuthPlugin(app);
  await registerAuthRoutes(app);
  await registerDocumentsRoutes(app);
  await registerHistoryRoutes(app);
  await registerStreamingRoutes(app);
  await registerApprovalRoutes(app);

  return app;
}

async function main() {
  const app = await createServer();

  await app.listen({
    port: Number(env.PORT),
    host: "0.0.0.0",
  });

  const address = app.server.address();
  if (address && typeof address === "object") {
    console.log(`Server listening on http://localhost:${address.port}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
//API documentation: https://documenter.getpostman.com/view/26344924/2s93XoVZzM#intro
