// src/core/types.ts

export enum ErrorType {
  ClaudeError = 'ClaudeError',
  CodeError = 'CodeError',
  EnvError = 'EnvError',
}

export interface LintError {
  file: string
  line: number
  column: number
  rule: string
  message: string
}

export interface RecoveryContext {
  originalTask: string
  attemptCount: number
  maxAttempts: number
  errorHistory: Error[]
}

export class ClaudeError extends Error {
  constructor(public exitCode: number, public stderr: string) {
    super(`Claude CLI failed with exit code ${exitCode}`)
    this.name = 'ClaudeError'
    Object.setPrototypeOf(this, ClaudeError.prototype)
  }

  isRetryable(): boolean {
    // exitCode 127 表示命令未找到，不可重试
    return this.exitCode !== 127
  }

  isRateLimited(): boolean {
    // 检测 API 限流相关错误
    return this.stderr.includes('rate limit') ||
           this.stderr.includes('429') ||
           this.stderr.includes('Too Many Requests')
  }
}

export class CodeError extends Error {
  constructor(public lintErrors: LintError[]) {
    super(`Generated code has ${lintErrors.length} lint errors`)
    this.name = 'CodeError'
    Object.setPrototypeOf(this, CodeError.prototype)
  }

  formatErrors(): string {
    return this.lintErrors.map(e =>
      `${e.file}:${e.line}:${e.column} ${e.rule} - ${e.message}`
    ).join('\n')
  }
}

export class EnvError extends Error {
  constructor(
    public code: 'DEPENDENCY_MISSING' | 'CONFIG_MISSING',
    public details: string
  ) {
    super(`Environment error: ${code} - ${details}`)
    this.name = 'EnvError'
    Object.setPrototypeOf(this, EnvError.prototype)
  }
}
