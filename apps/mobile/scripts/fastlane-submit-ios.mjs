import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { dirname, join, resolve } from 'node:path'

const appDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const builds = readdirSync(appDirectory)
  .filter((name) => name.startsWith('build-') && name.endsWith('.ipa'))
  .map((name) => ({ name, mtime: statSync(resolve(appDirectory, name)).mtimeMs }))
  .sort((a, b) => b.mtime - a.mtime)

if (builds.length === 0) {
  console.error('No local build-*.ipa found. Run pnpm build:ios first.')
  process.exit(1)
}

const keyPath = resolve(process.env.ASC_API_KEY_PATH || join(homedir(), '.appstoreconnect', 'key.json'))

if (!existsSync(keyPath)) {
  console.error(`App Store Connect API key file not found: ${keyPath}`)
  console.error(
    [
      'Create an API key in App Store Connect -> Users and Access -> Integrations -> App Store Connect API',
      '(App Manager role), download the .p8 file, then create the key JSON file with:',
      '  {',
      '    "key_id": "<key id>",',
      '    "issuer_id": "<issuer id>",',
      '    "key_filepath": "<absolute path to AuthKey_XXXX.p8>",',
      '    "in_house": false',
      '  }',
      'Default location is ~/.appstoreconnect/key.json; override with the ASC_API_KEY_PATH env var.',
    ].join('\n'),
  )
  process.exit(1)
}

const latestBuild = resolve(appDirectory, builds[0].name)
console.log(`Uploading ${builds[0].name} to TestFlight with fastlane pilot`)

const fastlane = spawnSync(
  'fastlane',
  [
    'pilot',
    'upload',
    '--ipa',
    latestBuild,
    '--api_key_path',
    keyPath,
    '--skip_waiting_for_build_processing',
    'true',
  ],
  { cwd: appDirectory, stdio: 'inherit' },
)

if (fastlane.error) {
  if (fastlane.error.code === 'ENOENT') {
    console.error('fastlane was not found on PATH. Install with: gem install --user-install fastlane --no-document')
  } else {
    console.error(fastlane.error)
  }
  process.exit(1)
}

process.exit(fastlane.status ?? 1)
