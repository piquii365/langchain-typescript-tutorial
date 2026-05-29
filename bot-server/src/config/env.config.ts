import { z } from "zod";
import "dotenv/config";

const EnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  OPENAI_API_KEY: z.string().nonempty().startsWith("sk-"),
  OPENAI_API_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
  PORT: z.string().regex(/^\d+$/).default("3000"),
  SESSION_SECRET: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/)
    .default(
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    ),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  MAX_AGENT_ITERATIONS: z.coerce.number().int().positive().default(5),
  LANGCHAIN_TRACING_V2: z.enum(["true", "false"]).default("false"),
  LANGCHAIN_API_KEY: z.string().optional(),
  TAVILY_API_KEY: z.string().nonempty().startsWith("tvly-"),
  TAVILY_API_BASE_URL: z.string().url().default("https://api.tavily.com/v1"),
  OPENWEATHER_API_KEY: z.string().nonempty(),
  HUGGINGFACE_API_KEY: z.string().nonempty().startsWith("hf_"),
  CHROMA_URL: z.string().url().default("http://localhost:8000"),
});

const parsedEnv = EnvSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.log("Environment variable validation failed");
  console.error(parsedEnv.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsedEnv.data;
export type Env = z.infer<typeof EnvSchema>;
