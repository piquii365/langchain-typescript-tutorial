import type { FastifyInstance, FastifyRequest } from "fastify";
import { HumanMessage } from "@langchain/core/messages";
import {
  agentGraph,
  anonymousAgentGraph,
} from "../agents/simple-agent.agent.ts";
import { anonymousRagAgentGraph, ragAgentGraph } from "../agents/rag.agent.ts";
import { chatThreadRepository } from "../chat/thread.repository.ts";
import { checkpointer } from "../memory/checkpointer.memory.ts";
import { getSessionUser } from "./auth-routes.api.ts";

const RAG_STREAM_TIMEOUT_MS = 50_000;

function writeSseHeaders(
  request: Pick<FastifyRequest, "headers">,
  response: {
    raw: {
      writeHead: (statusCode: number, headers: Record<string, string>) => void;
    };
  },
) {
  const origin = request.headers.origin;

  response.raw.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
    ...(origin ? { "Access-Control-Allow-Origin": origin } : {}),
    "Access-Control-Allow-Credentials": "true",
    Vary: "Origin",
  });
}

function toChatMessages(messages: unknown) {
  if (!Array.isArray(messages)) {
    return [];
  }

  return messages
    .map((message, index) => {
      const content = String(
        (message as { content?: unknown }).content ?? "",
      ).trim();
      if (!content) {
        return null;
      }

      const type = (message as { type?: string }).type;
      if (type === "human") {
        return {
          id: String((message as { id?: unknown }).id ?? `user-${index}`),
          role: "user" as const,
          content,
        };
      }

      if (type === "ai") {
        return {
          id: String((message as { id?: unknown }).id ?? `assistant-${index}`),
          role: "assistant" as const,
          content,
        };
      }

      return null;
    })
    .filter(Boolean)
    .map((message) => message!);
}

async function updateThreadSummary(userId: string, threadId: string) {
  const checkpoint = await checkpointer.getTuple({
    configurable: {
      thread_id: threadId,
    },
  });

  if (!checkpoint) {
    return;
  }

  const messages = toChatMessages(
    checkpoint.checkpoint.channel_values.messages,
  );
  const title =
    messages.find((message) => message.role === "user")?.content ??
    messages.at(-1)?.content ??
    "New chat";
  const preview = messages.at(-1)?.content ?? "";

  await chatThreadRepository.upsertThread(userId, {
    threadId,
    title,
    preview,
    updatedAt: checkpoint.checkpoint.ts,
    messageCount: messages.length,
  });
}

function getGraphForSession(isAuthenticated: boolean, useRag: boolean) {
  if (useRag) {
    return isAuthenticated ? ragAgentGraph : anonymousRagAgentGraph;
  }

  return isAuthenticated ? agentGraph : anonymousAgentGraph;
}

export async function registerStreamingRoutes(app: FastifyInstance) {
  // Track active async iterators so they can be terminated by runId
  const activeRuns = new Map<string, AsyncIterator<unknown, any, unknown>>();

  app.post("/chat/terminate", async (request, response) => {
    const body = request.body as { runId?: string } | undefined;
    const runId = body?.runId;

    if (!runId) {
      response.code(400);
      return { error: "runId is required" };
    }

    const iter = activeRuns.get(runId);
    if (!iter) {
      return { ok: true, message: "run not found or already finished" };
    }

    try {
      if (typeof (iter as any).return === "function") {
        await (iter as any).return();
      }
    } catch (err) {
      // ignore errors from return()
    } finally {
      activeRuns.delete(runId);
    }

    return { ok: true };
  });
  app.post("/chat/stream", async (request, response) => {
    const { message, threadId } = request.body as {
      message: string;
      threadId: string;
    };
    const user = getSessionUser(request);

    writeSseHeaders(request, response);

    const sendEvent = (type: string, data: unknown) => {
      response.raw.write(`data: ${JSON.stringify({ type, data })}\n\n`);
    };
    let approvalRequested = false;
    try {
      const stream = await getGraphForSession(!!user, false).streamEvents(
        { userId: user?.id ?? "", messages: [new HumanMessage(message)] },
        {
          version: "v2",
          configurable: {
            thread_id: threadId,
          },
        },
      );

      const runId =
        (globalThis as any).crypto?.randomUUID?.() ??
        `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      activeRuns.set(runId, stream as AsyncIterator<unknown, any, unknown>);
      // inform client about run id so it can request termination
      sendEvent("run_id", runId);

      // if client disconnects, attempt to terminate the iterator
      request.raw.on("close", async () => {
        try {
          if (typeof (stream as any).return === "function") {
            await (stream as any).return();
          }
        } catch {
          /* ignore */
        } finally {
          activeRuns.delete(runId);
        }
      });

      if (user) {
        await updateThreadSummary(user.id, threadId);
      }
      for await (const event of stream) {
        switch (event.event) {
          case "on_chat_model_stream":
            if (event.data.chunk.content) {
              sendEvent("token", event.data.chunk.content);
            }
            break;
          case "on_tool_start":
            sendEvent("tool_start", {
              name: event.name,
              input: event.data.input,
            });
            break;
          case "on_tool_end":
            sendEvent("tool_end", {
              name: event.name,
              output: event.data.output,
            });
            break;
          case "on_chain_end":
            if (event.name == "LangGraph") {
              sendEvent("done", null);
            }
            break;
        }
      }
    } catch (error) {
      sendEvent(
        "error",
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      response.raw.end();
    }
  });

  app.post("/chat/rag/stream", async (request, response) => {
    const { message, threadId } = request.body as {
      message: string;
      threadId: string;
    };

    const user = getSessionUser(request);

    writeSseHeaders(request, response);

    const sendEvent = (type: string, data: unknown) => {
      response.raw.write(`data: ${JSON.stringify({ type, data })}\n\n`);
    };

    let approvalRequested = false;
    let runId = "";
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let finished = false;
    const graph = getGraphForSession(!!user, true);

    const cleanupRun = async () => {
      if (finished) {
        return;
      }

      finished = true;
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
      if (runId) {
        activeRuns.delete(runId);
      }
      if (!response.raw.writableEnded) {
        response.raw.end();
      }
    };

    try {
      const stream = await graph.streamEvents(
        { userId: user?.id ?? "", messages: [new HumanMessage(message)] },
        {
          version: "v2",
          configurable: {
            thread_id: threadId,
          },
        },
      );

      runId =
        (globalThis as any).crypto?.randomUUID?.() ??
        `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      activeRuns.set(runId, stream as AsyncIterator<unknown, any, unknown>);
      sendEvent("run_id", runId);

      request.raw.on("close", async () => {
        try {
          if (typeof (stream as any).return === "function") {
            await (stream as any).return();
          }
        } catch {
          /* ignore */
        } finally {
          await cleanupRun();
        }
      });

      if (user) {
        await updateThreadSummary(user.id, threadId);
      }

      const streamLoop = (async () => {
        for await (const event of stream) {
          switch (event.event) {
            case "on_chat_model_stream":
              if (event.data.chunk.content) {
                sendEvent("token", event.data.chunk.content);
              }
              break;
            case "on_tool_start":
              sendEvent("tool_start", {
                name: event.name,
                input: event.data.input,
              });
              break;
            case "on_tool_end":
              sendEvent("tool_end", {
                name: event.name,
                output: event.data.output,
              });
              break;
            case "on_chain_stream": {
              const interrupt = event.data.chunk?.__interrupt__?.[0];
              if (interrupt) {
                approvalRequested = true;
                sendEvent("approval_required", {
                  threadId,
                  interruptId: interrupt.id,
                  payload: interrupt.value,
                });
              }
              break;
            }
            case "on_chain_end":
              if (event.name === "LangGraph" && !approvalRequested) {
                sendEvent("done", null);
              }
              break;
          }
        }
      })();

      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
          void (async () => {
            try {
              if (typeof (stream as any).return === "function") {
                await (stream as any).return();
              }
            } catch {
              /* ignore */
            }
          })();
          reject(
            new Error(
              `RAG request timed out after ${RAG_STREAM_TIMEOUT_MS / 1000} seconds`,
            ),
          );
        }, RAG_STREAM_TIMEOUT_MS);
      });

      await Promise.race([streamLoop, timeoutPromise]);
    } catch (error) {
      sendEvent(
        "error",
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      await cleanupRun();
    }
  });
}
