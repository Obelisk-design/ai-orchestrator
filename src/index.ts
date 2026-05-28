import { fixBug } from './workflows/fixBug'
import { implementFeature } from './workflows/implement'
import { logger } from './core/logger'

// Bun 提供的全局变量获取命令行参数
const args = Bun.argv.slice(2)

if (args.length === 0) {
  logger.error('请提供需求描述')
  logger.info('使用方式:')
  logger.info('  bun run dev "实现用户登录功能"')
  logger.info('  bun run dev --fix "修复表格分页bug"')
  throw new Error('Missing task argument')
}

// 检查是否有 --fix 标志
const isFixMode = args.includes('--fix')
const task = args.filter((arg: string) => arg !== '--fix').join(' ')

// 执行对应的工作流
if (isFixMode) {
  await fixBug(task)
} else {
  await implementFeature(task)
}