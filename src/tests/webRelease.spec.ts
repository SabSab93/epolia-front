// @vitest-environment node
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'

const script = resolve('scripts/web-release.mjs')
const cwd = mkdtempSync(join(tmpdir(), 'web-release-'))
const env = { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }
const git = (...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.org', ...args], {
    cwd,
    env,
    encoding: 'utf8',
  }).trim()

let commit: string
let previous: string

beforeAll(() => {
  git('init', '-q')
  git('commit', '--allow-empty', '-m', 'Previous')
  previous = git('rev-parse', 'HEAD')
  git('tag', 'pp-v1.0.1-rc0')
  git('tag', 'v1.0.1')
  git('commit', '--allow-empty', '-m', 'Candidate')
  commit = git('rev-parse', 'HEAD')
  git('update-ref', 'refs/remotes/origin/feature/example', commit)
  git('update-ref', 'refs/remotes/origin/release/v1.0.2', commit)
  git('tag', '-a', 'dev-221-rc0', '-m', 'Feature')
  git('tag', 'pp-v1.1.0-rc1')
  git('tag', 'v1.0.2')
  git('tag', 'v1.0.3', previous)
  git('update-ref', 'refs/remotes/origin/release/v1.0.3', commit)
  git('branch', 'refs/tags/dev-222-rc0')
  writeFileSync(
    join(cwd, 'api.mjs'),
    `
    globalThis.fetch = async (url, options) => {
      const expected = 'https://epolia-' + process.env.SITE + '.vercel.app'
      if (options.headers.Origin !== expected || options.credentials !== 'omit' ||
          options.cache !== 'no-store' || !url.startsWith('https://epolia-api-dev.onrender.com/'))
        throw Error('Wrong site or API')
      const health = url.endsWith('/health')
      const body = health ? {status:'ok'} : {items:[], nextCursor:null}
      if (!health && process.env.FAIL === 'student') body.items = [null]
      if (!health && process.env.FAIL === 'cursor') body.nextCursor = ' '
      if (!health && process.env.FAIL === 'size') body.items = Array(21).fill({userId:'id', services:[{}]})
      return Response.json(body, {
        status: !health && process.env.FAIL === 'directory' ? 500 : 200,
        headers: {'access-control-allow-origin': process.env.FAIL === 'cors' ? 'https://other.invalid' : expected},
      })
    }
  `,
  )
})

afterAll(() => rmSync(cwd, { recursive: true, force: true }))

function run(step: string, tag: string, options: Record<string, string> = {}) {
  const manual = Boolean(options.operation)
  const ref = manual ? 'refs/heads/main' : 'refs/tags/' + tag
  const sha = options.sha || commit
  const event = manual
    ? { inputs: { tag, confirm: 'true', prod_api: 'compatible', ...options } }
    : { ref, after: sha, created: true, deleted: false, forced: false }

  writeFileSync(join(cwd, 'event.json'), JSON.stringify(event))
  return spawnSync(process.execPath, ['--import', './api.mjs', script, step], {
    cwd,
    encoding: 'utf8',
    env: {
      ...env,
      GITHUB_EVENT_NAME: manual ? 'workflow_dispatch' : 'push',
      GITHUB_EVENT_PATH: 'event.json',
      GITHUB_REF: options.ref || ref,
      GITHUB_SHA: sha,
      GITHUB_OUTPUT: 'out',
      GITHUB_STEP_SUMMARY: 'summary',
      TESTED_COMMIT: options.tested || commit,
      RUNNER_TEMP: cwd,
      SITE: tag.split('-')[0],
      FAIL: options.failure,
    },
  })
}

it.each(['dev-221-rc0', 'pp-v1.1.0-rc1'])('simulates %s independently on its own site', (tag) => {
  const sha = git('rev-parse', 'refs/tags/' + tag)
  for (const step of ['identify', 'plan', 'apply']) {
    const result = run(step, tag, { sha })
    expect(result.status, result.stderr).toBe(0)
  }
  expect(readFileSync(join(cwd, 'out'), 'utf8')).toContain('commit=' + commit)
})

it.each(['dev-v1.0.2-rc0', 'dev-0221-rc0', 'pp-v1.0.2', 'DEV-221-rc0', 'v1.0.2'])(
  'rejects a push of %s',
  (tag) => {
    const message = tag === 'v1.0.2' ? 'Production is manual only' : 'Invalid web tag'
    expect(run('identify', tag).stderr).toContain(message)
  },
)

it('rejects a branch named like a tag, a moved tag or a different tested commit', () => {
  expect(run('identify', 'dev-222-rc0').status).not.toBe(0)
  expect(run('identify', 'dev-221-rc0', { sha: previous }).stderr).toContain('changed since push')
  expect(run('plan', 'dev-221-rc0', { tested: previous }).stderr).toContain('after validation')
})

it.each(['student', 'size', 'cursor'])('blocks malformed directory data (%s)', (failure) => {
  expect(run('plan', 'dev-221-rc0', { failure }).stderr).toContain('Incompatible directory')
})

it('blocks missing CORS and directory failures even with a healthy API', () => {
  expect(run('plan', 'pp-v1.1.0-rc1', { failure: 'cors' }).stderr).toContain('CORS denied')
  expect(run('plan', 'dev-221-rc0', { failure: 'directory' }).stderr).toContain('HTTP 500')
})

it('simulates a stable release without any matching PP tag and requires confirmation', () => {
  const options = { operation: 'prod' }
  expect(run('identify', 'v1.0.3', options).stderr).toContain('release branch tip')
  expect(run('identify', 'v1.0.2', { ...options, ref: 'refs/heads/feature' }).stderr).toContain(
    'from main',
  )
  expect(run('plan', 'v1.0.2', { ...options, prod_api: 'missing-directory' }).stderr).toContain(
    'lacks the directory',
  )
  expect(run('plan', 'v1.0.2', options).status).toBe(0)
  expect(run('apply', 'v1.0.2', { ...options, confirm: 'false' }).stderr).toContain(
    'confirmation required',
  )
  expect(existsSync(join(cwd, 'web-prod.json'))).toBe(false)
  expect(run('apply', 'v1.0.2', options).status).toBe(0)
})

it('restores only the selected site and rejects a different plan', () => {
  const options = { operation: 'rollback', current_tag: 'pp-v1.1.0-rc1', tested: previous }
  writeFileSync(join(cwd, 'web-dev.json'), JSON.stringify({ commit }))
  writeFileSync(join(cwd, 'web-pp.json'), JSON.stringify({ tag: options.current_tag, commit }))
  expect(run('plan', 'v1.0.1', options).stderr).toContain('Cannot switch sites')
  expect(run('plan', 'pp-v1.0.1-rc0', options).status).toBe(0)
  expect(run('apply', 'v1.0.1', { ...options, current_tag: 'v1.0.2' }).stderr).toContain(
    'Plan changed',
  )
  expect(run('apply', 'pp-v1.0.1-rc0', options).status).toBe(0)
  expect(JSON.parse(readFileSync(join(cwd, 'web-pp.json'), 'utf8')).commit).toBe(previous)
  expect(JSON.parse(readFileSync(join(cwd, 'web-dev.json'), 'utf8')).commit).toBe(commit)
})
