import { logger } from './logger'

export interface RetryOptions {
  maxAttempts: number
  delayMs: number
  backoff: 'fixed' | 'exponential'
}

const DEFAULT_OPTIONS: RetryOptions = {
  maxAttempts: 3,
  delayMs: 1000,
  backoff: 'exponential',
}

export async function retry<T>(
  action: () => Promise<T>,
  options: RetryOptions = DEFAULT_OPTIONS
): Promise<T> {
  if (options.maxAttempts < 1) {
    throw new Error('maxAttempts must be at least 1')
  }

  for (let attempt = 1; attempt <= options.maxAttempts; attempt++) {
    logger.info(`尝试 ${attempt}/${options.maxAttempts}`)

    try {
      const result = await action()
      return result
    } catch (error) {
      if (attempt === options.maxAttempts) {
        throw error
      }

      const delay = options.delayMs * (options.backoff === 'exponential' ? attempt : 1)
      logger.warn(`失败，${delay}ms 后重试...`)
      await sleep(delay)
    }
  }

  throw new Error('Retry logic error: should not reach here')
}

export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}