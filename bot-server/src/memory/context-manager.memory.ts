import {
  AIMessage,
  BaseMessage,
  SystemMessage,
  ToolMessage,
} from "@langchain/core/messages";

const TOKEN_LIMIT = 4096;
const SUMMARY_THRESHOLD = 0.7;

export async function trimMessages(
  messages: BaseMessage[],
  systemPrompt: string,
): Promise<BaseMessage[]> {
  const sanitizedMessages = sanitizeMessages(messages);
  const estimateTokens = (msgs: BaseMessage[]) =>
    msgs.reduce((acc, msg) => acc + String(msg.content).length / 4, 0);

  if (estimateTokens(sanitizedMessages) <= TOKEN_LIMIT * SUMMARY_THRESHOLD) {
    return [new SystemMessage(systemPrompt), ...sanitizedMessages];
  }

  let startIndex = Math.max(0, sanitizedMessages.length - 8);
  startIndex = rewindToSafeBoundary(sanitizedMessages, startIndex);

  // Avoid cutting into tool-call/tool-result sequences.
  while (
    startIndex > 0 &&
    sanitizedMessages[startIndex] instanceof ToolMessage
  ) {
    startIndex -= 1;
  }

  while (
    startIndex > 0 &&
    sanitizedMessages[startIndex - 1] instanceof AIMessage &&
    (sanitizedMessages[startIndex - 1].tool_calls?.length ?? 0) > 0
  ) {
    startIndex -= 1;
  }

  const recentMessages = sanitizedMessages.slice(startIndex);
  const olderMessages = sanitizedMessages.slice(0, startIndex);
  const summary = buildLocalSummary(olderMessages);
  return [
    new SystemMessage(
      `System prompt: ${systemPrompt}\n\nSummary of earlier conversation: ${summary}`,
    ),
    ...recentMessages,
  ];
}

function rewindToSafeBoundary(messages: BaseMessage[], startIndex: number) {
  let candidate = startIndex;

  while (candidate > 0) {
    const currentMessage = messages[candidate];
    const previousMessage = messages[candidate - 1];

    if (
      currentMessage instanceof ToolMessage &&
      previousMessage instanceof AIMessage &&
      (previousMessage.tool_calls?.length ?? 0) > 0
    ) {
      candidate -= 1;
      continue;
    }

    if (
      previousMessage instanceof AIMessage &&
      (previousMessage.tool_calls?.length ?? 0) > 0
    ) {
      const toolCallCount = previousMessage.tool_calls?.length ?? 0;
      const followingMessages = messages.slice(
        candidate,
        candidate + toolCallCount,
      );
      const allToolMessages =
        followingMessages.length === toolCallCount &&
        followingMessages.every((message) => message instanceof ToolMessage);

      if (!allToolMessages) {
        candidate -= 1;
        continue;
      }
    }

    break;
  }

  return candidate;
}

function buildLocalSummary(messages: BaseMessage[]): string {
  if (messages.length === 0) {
    return "No earlier conversation.";
  }

  const lines = messages
    .slice(-12)
    .map((message) => {
      const role = message._getType?.() ?? "message";
      const content = String(message.content).trim();
      if (!content) {
        return null;
      }

      return `${role}: ${content}`;
    })
    .filter((line): line is string => Boolean(line));

  if (lines.length === 0) {
    return "Earlier messages contained no printable content.";
  }

  return lines.join("\n");
}

function sanitizeMessages(messages: BaseMessage[]): BaseMessage[] {
  const sanitized: BaseMessage[] = [];

  for (let index = 0; index < messages.length; index += 1) {
    const message = messages[index];

    if (message instanceof AIMessage && (message.tool_calls?.length ?? 0) > 0) {
      const toolCalls = message.tool_calls ?? [];
      const matchesAllToolCalls = toolCalls.every((toolCall, offset) => {
        const followingMessage = messages[index + 1 + offset];
        return (
          followingMessage instanceof ToolMessage &&
          followingMessage.tool_call_id === toolCall.id
        );
      });

      if (!matchesAllToolCalls) {
        while (messages[index + 1] instanceof ToolMessage) {
          index += 1;
        }
        continue;
      }

      sanitized.push(message);
      for (let offset = 0; offset < toolCalls.length; offset += 1) {
        sanitized.push(messages[index + 1 + offset]);
      }
      index += toolCalls.length;
      continue;
    }

    if (message instanceof ToolMessage) {
      continue;
    }

    sanitized.push(message);
  }

  return sanitized;
}
