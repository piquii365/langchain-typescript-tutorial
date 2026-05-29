import { MemorySaver } from "@langchain/langgraph-checkpoint";
import { RedisSaver } from "@langchain/langgraph-checkpoint-redis";
import { env } from "../config/env.config.ts";

async function createCheckpointer() {
  try {
    return await RedisSaver.fromUrl(env.REDIS_URL);
  } catch (error) {
    console.warn(
      `Redis checkpoint storage unavailable at ${env.REDIS_URL}; falling back to in-memory checkpoints.`,
    );
    console.warn(error instanceof Error ? error.message : String(error));
    return new MemorySaver();
  }
}

const checkpointer = await createCheckpointer();

export { createCheckpointer, checkpointer };
