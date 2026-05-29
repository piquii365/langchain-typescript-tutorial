export class AgentError extends Error {
  public readonly code: string;
  public readonly context: Record<string, unknown> | undefined;

  constructor(
    message: string,
    code: string,
    context?: Record<string, unknown>,
  ) {
    super(message);
    this.code = code;
    this.context = context;
    this.name = "AgentError";
  }
}

export class AgentExecutionError extends AgentError {
  constructor(toolName: string, cause: unknown) {
    super(
      `Tool '${toolName}' failed: ${cause instanceof Error ? cause.message : String(cause)}`,
      "TOOL_EXECUTION_ERROR",
      { toolName, cause },
    );
    this.name = "ToolExecutionError";
  }
}

export class MaxIterationsError extends AgentError {
  constructor(iterations: number) {
    super(
      `Agent maximum iterations (${iterations}) exceeded`,
      "MAX_ITERATIONS",
      { iterations },
    );
  }
}
