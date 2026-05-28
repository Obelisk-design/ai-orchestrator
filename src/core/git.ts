import simpleGit from 'simple-git'

const git = simpleGit('./workspace/your-project')

export async function getDiff() {
  return git.diff()
}

export async function commit(message: string) {
  await git.add('.')
  await git.commit(message)
}
