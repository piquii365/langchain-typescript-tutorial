import type { FastifyInstance } from "fastify";
import { Command } from "@langchain/langgraph";
import { ragAgentGraph } from "../agents/rag.agent.ts";

export async function registerApprovalRoutes(app: FastifyInstance) {
  app.post("/chat/rag/approval", async (request) => {
    const { threadId, approved, reason } = request.body as {
      threadId: string;
      approved: boolean;
      reason?: string;
    };

    const result = await ragAgentGraph.invoke(
      new Command({
        resume: {
          approved,
          reason,
        },
      }),
      {
        configurable: {
          thread_id: threadId,
        },
      },
    );

    return {
      threadId,
      status: result.taskStatus,
      finalAnswer: result.finalAnswer,
      message: result.messages.at(-1)?.content ?? null,
    };
  });
}
