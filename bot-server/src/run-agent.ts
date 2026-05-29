import { HumanMessage } from "@langchain/core/messages";
import { fileURLToPath } from "node:url";
import { agentGraph } from "./agents/simple-agent.agent.ts";

export async function runAgentForUser(userId: string, message: string) {
  return agentGraph.invoke(
    {
      userId,
      messages: [new HumanMessage(message)],
    },
    {
      configurable: {
        thread_id: userId,
      },
    },
  );
}

async function main() {
  const userId = process.argv[2] ?? "user-123";
  const message =
    process.argv.slice(3).join(" ") || "What is the current weather in Harare?";
  const result = await runAgentForUser(userId, message);

  console.log(result.messages.at(-1)?.content);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
