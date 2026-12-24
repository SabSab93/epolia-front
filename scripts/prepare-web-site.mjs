import assert from 'node:assert/strict'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { env } from 'node:process'

const { TARGET: target, APP_VERSION: version } = env
assert(target === 'dev' || target === 'pp', 'Unexpected Vercel target')
assert(/^\d+\.\d+\.\d+$/.test(version), 'Missing verified app version')

// Only static files from the verified artifact enter the Vercel output.
const output = join(env.RUNNER_TEMP, target, '.vercel/output')
const index = readFileSync(join(output, 'static/index.html'), 'utf8')
assert(index.includes(`name="application-version" content="${version}"`), 'Unexpected site version')
const routes = [{ handle: 'filesystem' }, { src: '/.*', dest: '/index.html' }]
writeFileSync(join(output, 'config.json'), JSON.stringify({ version: 3, routes }))

if (target === 'dev') {
  appendFileSync(
    env.GITHUB_STEP_SUMMARY,
    `DEV simulation: prepared epolia-dev ${version} for https://epolia-dev.vercel.app. No Vercel login or deployment.\n`,
  )
}
