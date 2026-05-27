// src/core/validate.ts

import { LintError } from './types'
import { logger } from './logger'

export async function validate(): Promise<boolean | LintError[]> {
  logger.info('正在执行 lint 校验...')

  try {
    // 尝试运行 lint 命令
    const result = Bun.spawn(['npm', 'run', 'lint'], {
      stdout: 'pipe',
      stderr: 'pipe',
      cwd: process.cwd()
    })

    await result.exited

    if (result.exitCode === 0) {
      logger.success('lint 校验通过')
      return true
    }

    // 解析 lint 错误
    const output = await new Response(result.stdout).text()
    const lintErrors = parseLintOutput(output)

    if (lintErrors.length === 0) {
      // 无法解析，返回通用错误
      return [{
        file: 'unknown',
        line: 0,
        column: 0,
        rule: 'unknown',
        message: output.slice(0, 200)
      }]
    }

    logger.warn(`发现 ${lintErrors.length} 个 lint 错误`)
    return lintErrors

  } catch (error) {
    logger.error('lint 命令执行失败')
    return [{
      file: 'unknown',
      line: 0,
      column: 0,
      rule: 'execution-error',
      message: String(error)
    }]
  }
}

function parseLintOutput(output: string): LintError[] {
  const errors: LintError[] = []

  // ESLint 输出格式: file:line:col message rule
  const regex = /(\S+):\s+(\d+):(\d+)\s+(.+?)\s+(\S+)$/gm

  let match
  while ((match = regex.exec(output)) !== null) {
    errors.push({
      file: match[1],
      line: parseInt(match[2]),
      column: parseInt(match[3]),
      message: match[4].trim(),
      rule: match[5]
    })
  }

  // 如果没有匹配到 ESLint 格式，尝试其他格式
  if (errors.length === 0) {
    const simpleRegex = /error:\s+(.+)\s+at\s+(\S+):(\d+):(\d+)/gm
    while ((match = simpleRegex.exec(output)) !== null) {
      errors.push({
        file: match[2],
        line: parseInt(match[3]),
        column: parseInt(match[4]),
        message: match[1],
        rule: 'general'
      })
    }
  }

  return errors
}