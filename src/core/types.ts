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