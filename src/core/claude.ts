import { logger } from './logger'
import { ClaudeError } from './types'

// Claude 输出中的阶段标记
const STAGE_MARKERS: Record<string, string> = {
  'Reading files': '正在分析代码...',
  'Reading': '正在读取文件...',
  'Thinking': '正在生成方案...',
  'Editing': '正在修改文件...',
  'Tool use': '正在执行工具操作...',
  'Running': '正在执行命令...',
  'Analyzing': '正在分析...',
}

export async function runClaude(prompt: string): Promise<string> {
  logger.info('开始执行 Claude Code...')
  logger.info(`Prompt 长度: ${prompt.length} 字符`)

  const proc = Bun.spawn(['claude', '--dangerously-skip-permissions', '--print'], {
    stdout: 'pipe',
    stderr: 'pipe',
    stdin: new TextEncoder().encode(prompt),
    cwd: process.cwd()
  })

  // 实时读取 stdout
  const reader = proc.stdout.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let lastStage = ''

  logger.info('--- Claude 输出开始 ---')

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    const chunk = decoder.decode(value, { stream: true })
    buffer += chunk

    // 检测阶段标记
    for (const [marker, message] of Object.entries(STAGE_MARKERS)) {
      if (buffer.includes(marker) && lastStage !== marker) {
        logger.info(`[${message}]`)
        lastStage = marker
      }
    }

    // 实时输出原始内容
    process.stdout.write(chunk)
  }

  logger.info('--- Claude 输出结束 ---')

  // 读取 stderr
  const errReader = proc.stderr.getReader()
  let errBuffer = ''
  while (true) {
    const { done, value } = await errReader.read()
    if (done) break
    errBuffer += decoder.decode(value, { stream: true })
  }

  await proc.exited

  const exitCode = proc.exitCode ?? 1

  if (exitCode !== 0) {
    logger.error(`Claude Code 执行失败 (exit code: ${exitCode})`)
    if (errBuffer) {
      logger.error('stderr:', errBuffer)
    }
    throw new ClaudeError(exitCode, errBuffer)
  }

  logger.success('Claude Code 执行完成')
  logger.info(`输出长度: ${buffer.length} 字符`)

  return buffer
}