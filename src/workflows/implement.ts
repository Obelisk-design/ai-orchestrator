// src/workflows/implement.ts

import { buildPrompt } from '../core/prompt'
import { runClaude } from '../core/claude'
import { validate } from '../core/validate'
import { commit, getDiff } from '../core/git'
import { logger } from '../core/logger'
import { handleError } from '../core/error-handler'
import { RecoveryContext, CodeError } from '../core/types'

export async function implementFeature(task: string) {
  // 输入验证
  if (!task || task.trim().length === 0) {
    logger.error('需求描述不能为空')
    throw new Error('Task description is required')
  }

  logger.start('开始实现需求')

  const context: RecoveryContext = {
    originalTask: task,
    attemptCount: 0,
    maxAttempts: 3,
    errorHistory: []
  }

  await executeWithRecovery(context)
}

async function executeWithRecovery(context: RecoveryContext): Promise<void> {
  try {
    // 1. 构建提示词
    logger.info('正在构建提示词...')
    const prompt = await buildPrompt(context.originalTask)

    // 2. 执行 Claude
    await runClaude(prompt)

    // 3. 验证代码
    logger.info('正在执行 lint 校验...')
    const lintErrors = await validate()

    if (lintErrors.length > 0) {
      throw new CodeError(lintErrors)
    }

    // 4. 显示修改
    const diff = await getDiff()
    logger.box(diff)

    // 5. 提交
    await commit(`feat: ${context.originalTask}`)
    logger.success('需求实现完成')

  } catch (error) {
    await handleError(error, context, () => executeWithRecovery(context))
  }
}
