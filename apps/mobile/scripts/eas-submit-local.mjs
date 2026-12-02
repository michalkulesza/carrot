import { spawnSync } from 'node:child_process'
import { readdirSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const appDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const platform = process.argv[2]
const extensionByPlatform = { ios: '.ipa', android: '.aab' }
const extension = extensionByPlatform[platform]

if (!extension) {
  console.error('Usage: node scripts/eas-submit-local.mjs <ios|android>')
  process.exit(2)
}

const builds = readdirSync(appDirectory)
  .filter((name) => name.startsWith('build-') && name.endsWith(extension))
  .map((name) => ({ name, mtime: statSync(resolve(appDirectory, name)).mtimeMs }))
  .sort((a, b) => b.mtime - a.mtime)

if (builds.length === 0) {
  console.error(`No local build-*${extension} found. Run pnpm build:${platform} first.`)
  process.exit(1)
}

const latestBuild = builds[0].name
console.log(`Submitting ${latestBuild}`)

const eas = spawnSync(
  'pnpm',
  ['exec', 'eas', 'submit', '--platform', platform, '--profile', 'production', '--path', latestBuild],
  { cwd: appDirectory, stdio: 'inherit', shell: true },
)

if (eas.error) {
  console.error(eas.error)
  process.exit(1)
}

process.exit(eas.status ?? 1)
