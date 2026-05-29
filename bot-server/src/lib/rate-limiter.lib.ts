export class RateLimiter {
  private tokens: number;
  private lastRefill: number = Date.now();
  private readonly maxTokens: number;
  private readonly refillRatePerSecond: number;

  constructor(maxTokens: number, refillRatePerSecond: number) {
    this.maxTokens = maxTokens;
    this.refillRatePerSecond = refillRatePerSecond;
    this.tokens = maxTokens;
  }

  async acquire(cost = 1): Promise<void> {
    while (true) {
      this.refill();
      if (this.tokens >= cost) {
        this.tokens -= cost;
        return;
      }

      const waitMs = Math.ceil(
        ((cost - this.tokens) / this.refillRatePerSecond) * 1000,
      );
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }

  private refill(): void {
    const now = Date.now();
    const elapsed = (now - this.lastRefill) / 1000;
    if (elapsed <= 0) {
      return;
    }
    this.tokens = Math.min(
      this.maxTokens,
      this.tokens + elapsed * this.refillRatePerSecond,
    );
    this.lastRefill = now;
  }
}

export async function withRateLimit<T>(
  rateLimiter: RateLimiter,
  operation: () => Promise<T>,
): Promise<T> {
  await rateLimiter.acquire();
  return operation();
}

export const webSearchRateLimiter = new RateLimiter(10, 1);
export const readUrlRateLimiter = new RateLimiter(10, 1);
export const saveNoteRateLimiter = new RateLimiter(20, 5);
export const weatherRateLimiter = new RateLimiter(10, 1);
export const knowledgeSearchRateLimiter = new RateLimiter(10, 1);
