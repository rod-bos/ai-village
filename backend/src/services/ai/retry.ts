export interface RetryOptions {
  maxRetries: number;
  backoff?: 'linear' | 'exponential';
  delayMs?: number;
  label?: string;
  isRetryable?: (error: any) => boolean;
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function withRetry<T>(
  operation: () => Promise<T>,
  options: RetryOptions,
): Promise<T> {
  const maxRetries = options.maxRetries ?? 3;
  const backoff = options.backoff || 'exponential';
  const delayMs = options.delayMs ?? 500;
  let attempt = 0;

  while (true) {
    try {
      return await operation();
    } catch (error) {
      attempt += 1;
      const canRetry = options.isRetryable ? options.isRetryable(error) : true;
      if (!canRetry || attempt > maxRetries) {
        throw error;
      }

      const sleep =
        backoff === 'linear'
          ? delayMs * attempt
          : delayMs * 2 ** (attempt - 1);

      console.warn(
        `[withRetry] ${options.label || 'operation'} failed (attempt ${attempt}/${maxRetries}), retrying in ${sleep}ms`,
        error,
      );
      await delay(sleep);
    }
  }
}
