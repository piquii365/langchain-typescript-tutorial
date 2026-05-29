import { ToolMessage } from "@langchain/core/messages";
import { StructuredToolInterface } from "@langchain/core/tools";

interface ToolCallRequest {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export async function executeToolCall(
  toolCall: ToolCallRequest,
  toolsMap: Map<string, StructuredToolInterface>,
  options: { maxRetries?: number; timeoutMs?: number } = {},
): Promise<ToolMessage> {
  const { maxRetries = 3, timeoutMs = 30_000 } = options;
  const tool = toolsMap.get(toolCall.name);

  if (!tool) {
    return new ToolMessage({
      tool_call_id: toolCall.id,
      content: `Unknown tool: ${toolCall.name} Available tools: ${[...toolsMap.keys()].join(", ")}`,
    });
  }

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(
          () => reject(new Error("Tool execution timed out")),
          timeoutMs,
        ),
      );
      const result = await Promise.race([
        tool.invoke(toolCall.args),
        timeoutPromise,
      ]);

      return new ToolMessage({
        tool_call_id: toolCall.id,
        content: typeof result === "string" ? result : JSON.stringify(result),
      });
    } catch (error) {
      const isLast = attempt === maxRetries;
      if (isLast) {
        return new ToolMessage({
          tool_call_id: toolCall.id,
          content: `Error executing tool ${toolCall.name} after ${maxRetries} attempts: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
      await new Promise((resolve) =>
        setTimeout(resolve, 1000 * Math.pow(2, attempt)),
      );
    }
  }
  throw new Error("Unexpected error in executeToolCall");
}
