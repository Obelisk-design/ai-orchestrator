import fs from 'fs/promises'

export async function buildPrompt(task: string) {
  const vue2 = await fs.readFile('./src/prompts/vue2.md', 'utf-8')
  const governance = await fs.readFile('./src/prompts/governance.md', 'utf-8')
  const tableSkill = await fs.readFile('./src/skills/table-pattern.md', 'utf-8')

  return `
${vue2}

${governance}

${tableSkill}

# 当前任务
${task}

# 要求
1. 不允许破坏现有功能
2. 修改完成后确保 lint 通过
3. 尽量复用已有组件
4. 输出修改说明
`
}
