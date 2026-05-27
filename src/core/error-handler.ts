// src/core/error-handler.ts

import { logger } from './logger'
import { ClaudeError, CodeError, EnvError, ErrorType, RecoveryContext } from './types'
import { sleep } from './retry'

export function classifyError(error: unknown): ErrorType | null {
  if (error instanceof ClaudeError) return ErrorType.ClaudeError
  if (error instanceof CodeError) return ErrorType.CodeError
  if (error instanceof EnvError) return ErrorType.EnvError

  // 未知错误类型，不自动恢复
  return null
}

export async function handleError(
  error: unknown,
  context: RecoveryContext,
  retryAction: () => Promise<void>
): Promise<void> {
  const type = classifyError(error)

  // 未知错误类型，直接抛出不尝试恢复
  if (type === null) {
    logger.error('遇到未知错误类型，无法自动恢复')
    logger.error(String(error))
    throw error
  }

  // 检查是否达到最大重试次数
  if (context.attemptCount >= context.maxAttempts) {
    logger.error('达到最大重试次数，放弃自动修复')
    logger.box(formatErrorReport(context, error))
    throw error
  }

  context.attemptCount++
  context.errorHistory.push(error as Error)

  switch (type) {
    case ErrorType.ClaudeError:
      return handleClaudeError(error as ClaudeError, context, retryAction)

    case ErrorType.CodeError:
      return handleCodeError(error as CodeError, context, retryAction)

    case ErrorType.EnvError:
      return handleEnvError(error as EnvError, context, retryAction)
  }
}

async function handleClaudeError(
  error: ClaudeError,
  context: RecoveryContext,
  retryAction: () => Promise<void>
): Promise<void> {
  // 命令未找到
  if (error.exitCode === 127) {
    logger.error('Claude CLI 未安装')
    logger.info('请运行: npm install -g @anthropic-ai/claude-code')
    throw error
  }

  // API 限流
  if (error.isRateLimited()) {
    const waitTime = 5000 * context.attemptCount
    logger.warn(`API 限流，等待 ${waitTime}ms 后重试...`)
    await sleep(waitTime)
    return retryAction()
  }

  // 其他可重试错误
  if (error.isRetryable()) {
    const delay = 2000 * context.attemptCount
    logger.warn(`Claude 执行失败，${delay}ms 后重试 (${context.attemptCount}/${context.maxAttempts})`)
    await sleep(delay)
    return retryAction()
  }

  throw error
}

async function handleCodeError(
  error: CodeError,
  context: RecoveryContext,
  retryAction: () => Promise<void>
): Promise<void> {
  logger.warn('生成的代码存在 lint 错误，正在请求 Claude 修复')

  const errorContext = error.formatErrors()

  // Update context with new task description
  context.originalTask = `${context.originalTask}\n\n之前生成的代码有以下 lint 错误，请修复：\n${errorContext}`

  // Use retryAction to maintain proper flow and attempt tracking
  return retryAction()
}

async function handleEnvError(
  error: EnvError,
  context: RecoveryContext,
  retryAction: () => Promise<void>
): Promise<void> {
  if (error.code === 'DEPENDENCY_MISSING') {
    logger.info(`正在安装缺失的依赖: ${error.details}`)

    try {
      const proc = Bun.spawn(['npm', 'install', error.details], {
        stdout: 'inherit',
        cwd: process.cwd()
      })

      await proc.exited

      if (proc.exitCode !== 0) {
        logger.error(`依赖安装失败: ${error.details}`)
        throw error
      }

      logger.success('依赖安装完成')
      return retryAction()
    } catch (spawnError) {
      logger.error(`依赖安装执行失败: ${String(spawnError)}`)
      throw error
    }
  }

  if (error.code === 'CONFIG_MISSING') {
    logger.warn(`配置文件缺失: ${error.details}`)
    logger.info('请手动创建配置文件或检查项目设置')
    throw error
  }

  throw error
}

function formatErrorReport(context: RecoveryContext, finalError: unknown): string {
  const lines = [
    '自动修复失败报告',
    '',
    `原始任务: ${context.originalTask}`,
    `尝试次数: ${context.attemptCount}/${context.maxAttempts}`,
    '',
    '错误历史:',
  ]

  context.errorHistory.forEach((e, i) => {
    lines.push(`  ${i + 1}. ${e.name}: ${e.message.slice(0, 100)}`)
  })

  lines.push('')
  lines.push('最终错误:')
  lines.push(`  ${String(finalError).slice(0, 200)}`)
  lines.push('')
  lines.push('建议操作:')
  lines.push('  1. 检查 Claude CLI 是否正确安装')
  lines.push('  2. 检查项目配置文件是否完整')
  lines.push('  3. 手动修复 lint 错误后重新运行')

  return lines.join('\n')
}