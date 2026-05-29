import { createClient } from "redis";
import { env } from "../config/env.config.ts";

type RedisClient = ReturnType<typeof createClient>;

let redisClientPromise: Promise<RedisClient> | null = null;

export async function getRedisClient(): Promise<RedisClient> {
  if (!redisClientPromise) {
    const client = createClient({ url: env.REDIS_URL });
    client.on("error", (error) => {
      console.error("Redis client error", error);
    });

    redisClientPromise = client
      .connect()
      .then(() => client)
      .catch((error) => {
        redisClientPromise = null;
        throw error;
      });
  }

  return redisClientPromise;
}
