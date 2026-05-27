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

  let proc
  try {
    proc = Bun.spawn(['claude', '--dangerously-skip-permissions', '--print'], {
      stdout: 'pipe',
      stderr: 'pipe',
      stdin: new TextEncoder().encode(prompt),
      cwd: process.cwd()
    })
  } catch (spawnError) {
    // 命令未找到
    logger.error('Claude CLI 未安装或不在 PATH 中')
    logger.info('请运行: npm install -g @anthropic-ai/claude-code')
    throw new ClaudeError(127, String(spawnError))
  }

  // Use separate decoders for stdout and stderr
  const stdoutDecoder = new TextDecoder()
  const stderrDecoder = new TextDecoder()
  let buffer = ''
  let lastStage = ''

  logger.info('--- Claude 输出开始 ---')

  // Read stdout with proper lock handling
  const stdoutReader = proc.stdout.getReader()
  try {
    while (true) {
      const { done, value } = await stdoutReader.read()
      if (done) break

      const chunk = stdoutDecoder.decode(value, { stream: true })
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
  } finally {
    stdoutReader.releaseLock()
  }

  logger.info('--- Claude 输出结束 ---')

  // Read stderr with proper lock handling
  const stderrReader = proc.stderr.getReader()
  let errBuffer = ''
  try {
    while (true) {
      const { done, value } = await stderrReader.read()
      if (done) break
      errBuffer += stderrDecoder.decode(value, { stream: true })
    }
  } finally {
    stderrReader.releaseLock()
  }

  await proc.exited

  if (proc.exitCode !== 0) {
    logger.error(`Claude Code 执行失败 (exit code: ${proc.exitCode ?? 1})`)
    if (errBuffer) {
      logger.error('stderr:', errBuffer)
    }
    throw new ClaudeError(proc.exitCode ?? 1, errBuffer)
  }

  logger.success('Claude Code 执行完成')
  logger.info(`输出长度: ${buffer.length} 字符`)

  return buffer
}
