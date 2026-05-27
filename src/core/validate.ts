// src/core/validate.ts

import { LintError } from './types'
import { logger } from './logger'

export async function validate(): Promise<LintError[]> {
  logger.info('正在执行 lint 校验...')

  try {
    const result = Bun.spawn(['npm', 'run', 'lint'], {
      stdout: 'pipe',
      stderr: 'pipe',
      cwd: process.cwd()
    })

    const stdout = await new Response(result.stdout).text()
    const stderr = await new Response(result.stderr).text()

    await result.exited

    if (result.exitCode === 0) {
      logger.success('lint 校验通过')
      return []
    }

    // Parse stdout for errors
    const lintErrors = parseLintOutput(stdout)

    // If stderr has content, add it as an error
    if (stderr.trim()) {
      lintErrors.push({
        file: 'stderr',
        line: 0,
        column: 0,
        rule: 'stderr-output',
        message: stderr.slice(0, 200)
      })
    }

    if (lintErrors.length === 0) {
      // No parsed errors but exitCode != 0, return fallback
      return [{
        file: 'unknown',
        line: 0,
        column: 0,
        rule: 'unknown',
        message: stdout.slice(0, 200) || stderr.slice(0, 200)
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

  // ESLint format
  const regex = /(\S+):\s+(\d+):(\d+)\s+(.+?)\s+(\S+)$/gm
  let match
  while ((match = regex.exec(output)) !== null) {
    errors.push({
      file: match[1],
      line: parseInt(match[2], 10),
      column: parseInt(match[3], 10),
      message: match[4].trim(),
      rule: match[5]
    })
  }

  // Fallback format
  if (errors.length === 0) {
    const simpleRegex = /error:\s+(.+?)\s+at\s+(\S+):(\d+):(\d+)/gm
    while ((match = simpleRegex.exec(output)) !== null) {
      errors.push({
        file: match[2],
        line: parseInt(match[3], 10),
        column: parseInt(match[4], 10),
        message: match[1],
        rule: 'general'
      })
    }
  }

  return errors
}