// @vitest-environment node
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
let stable: string
let previous: string

function writeVersion(version: string, code: number, overrides: Record<string, string> = {}) {
  const { root = version, entry = version, android = version } = overrides
  writeFileSync(join(cwd, 'package.json'), JSON.stringify({ version }))
  writeFileSync(
    join(cwd, 'package-lock.json'),
    JSON.stringify({ version: root, packages: { '': { version: entry } } }),
  )
  writeFileSync(
    join(cwd, 'android/app/build.gradle'),
    `versionName "${android}"\nversionCode ${code}\n`,
  )
}

beforeAll(() => {
  git('init', '-q')
  mkdirSync(join(cwd, 'android/app'), { recursive: true })
  writeVersion('1.0.1', 1)
  git('add', '.')
  git('commit', '-m', 'Previous')
  previous = git('rev-parse', 'HEAD')
  git('tag', 'pp-v1.0.1-rc0')
  git('tag', 'v1.0.1')
  writeVersion('1.0.2', 2)
  git('commit', '-am', 'Stable')
  stable = git('rev-parse', 'HEAD')
  git('update-ref', 'refs/remotes/origin/main', previous)
  git('tag', 'v1.0.2')
  writeVersion('1.1.0', 3)
  git('commit', '-am', 'Candidate')
  commit = git('rev-parse', 'HEAD')
  git('update-ref', 'refs/remotes/origin/feature/example', commit)
  git('tag', '-a', 'dev-221-rc0', '-m', 'Feature')
  git('tag', 'pp-v1.1.0-rc1')
  git('tag', 'pp-v1.2.0-rc0')
  git('tag', 'v1.2.0')
  git('tag', 'v1.0.3', previous)
  git('branch', 'refs/tags/dev-222-rc0')
  writeFileSync(
    join(cwd, 'api.mjs'),
    `
    globalThis.fetch = async (url, options) => {
      const expected = 'https://epolia-' + process.env.SITE + '.vercel.app'
      if (options.headers.Origin !== expected || options.credentials !== 'omit' ||
          options.cache !== 'no-store' || !url.startsWith('https://epolia-api-dev.onrender.com/'))
        throw Error('Wrong site or API')
      if (url.endsWith('/student-specialty-suggestions')) {
        if (options.method !== 'OPTIONS' || options.body || options.redirect !== 'error' ||
          options.headers['Access-Control-Request-Method'] !== 'POST' ||
          options.headers['Access-Control-Request-Headers'] !== 'authorization,content-type' ||
          Object.keys(options.headers).length !== 3) throw Error('Invalid preflight')
        const failure = process.env.FAIL
        return new Response(null, {status: failure === 'blocked' ? 403 : 204, headers: {
          'Access-Control-Allow-Origin': failure === 'wildcard' ? '*' : expected,
          'Access-Control-Allow-Methods': failure === 'method' ? 'GET' : 'GET, POST',
          'Access-Control-Allow-Headers': failure === 'header' ? 'Content-Type' : 'Authorization, Content-Type'
        }})
      }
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

function checkVersion(lastCode?: string) {
  return spawnSync(process.execPath, [resolve('scripts/app-version.mjs')], {
    cwd,
    encoding: 'utf8',
    env: { ...env, BASE_COMMIT: stable, LAST_ANDROID_VERSION_CODE: lastCode },
  })
}

it.each([
  ['root', 'package-lock.json version mismatch'],
  ['entry', 'root package version mismatch'],
  ['android', 'Android versionName mismatch'],
])('rejects a mismatched %s without rewriting it', (field, error) => {
  writeVersion('1.0.2', 2, { [field]: '1.0.1' })
  const before = git('diff')
  expect(checkVersion().stderr).toContain(error)
  expect(git('diff')).toBe(before)
})

it('allows a web-only rebuild but requires a higher code for a new Android distribution', () => {
  writeVersion('1.0.2', 2)
  expect(checkVersion().status).toBe(0)
  expect(checkVersion('2').stderr).toContain('last distributed build')
  writeVersion('1.0.2', 3)
  expect(checkVersion('2').status).toBe(0)
})

it.each([
  ['1.0.2', 1, 'cannot decrease'],
  ['1.0.3', 2, 'Increase versionCode'],
  ['1.0.3', 0, 'positive Android versionCode'],
  ['1.0.3', 2100000001, 'Google Play limit'],
  ['1.0.3-rc0', 3, 'Expected package.json version'],
] as const)('rejects %s with build %i', (version, code, error) => {
  writeVersion(version, code)
  expect(checkVersion().stderr).toContain(error)
})

function run(step: string, tag: string, options: Record<string, string> = {}) {
  const manual = Boolean(options.operation)
  if (step === 'identify') writeFileSync(join(cwd, 'out'), '')
  const ref = manual ? 'refs/heads/main' : 'refs/tags/' + tag
  const sha = options.sha || (tag === 'v1.0.2' ? stable : tag === 'v1.0.3' ? previous : commit)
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
      GITHUB_REF_PROTECTED: options.protected || 'true',
      GITHUB_RUN_ID: '27',
      GITHUB_RUN_ATTEMPT: options.attempt || '1',
      SITE_ARTIFACT: options.artifact ?? '1234',
      BUILD_IMAGE: options.image || 'sha256:' + '1'.repeat(64),
      PROD_APPROVED: options.approved,
      APPROVED_PLAN: existsSync(join(cwd, 'out'))
        ? readFileSync(join(cwd, 'out'), 'utf8').trim().split('\n').at(-1)?.slice(5)
        : '',
      GITHUB_STEP_SUMMARY: 'summary',
      TESTED_COMMIT: options.tested || commit,
      RUNNER_TEMP: cwd,
      SITE: tag.split('-')[0],
      FAIL: options.failure,
    },
  })
}

it('rejects a different release version in both PP and production', () => {
  expect(run('identify', 'pp-v1.2.0-rc0').stderr).toContain('Release tag version mismatch')
  expect(run('identify', 'v1.2.0').stderr).toContain('Release tag version mismatch')
})

it.each(['dev-221-rc0', 'pp-v1.1.0-rc1'])('validates %s independently on its own site', (tag) => {
  const sha = git('rev-parse', 'refs/tags/' + tag)
  for (const step of ['identify', 'plan', 'apply']) {
    const result = run(step, tag, { sha })
    expect(result.status, result.stderr).toBe(0)
    if (step === 'identify') expect(result.stdout).toContain('version=1.1.0 androidBuild=3')
  }
  const output = readFileSync(join(cwd, 'out'), 'utf8')
  expect(output).toContain('commit=' + commit)
  expect(output.includes('publish_pp=true')).toBe(tag.startsWith('pp-'))
  const version = output.match(/^version=(.*)$/m)?.[1]
  expect(version).toBe('1.1.0')
  const target = tag.split('-')[0]
  const site = join(cwd, target, '.vercel/output')
  mkdirSync(join(site, 'static'), { recursive: true })
  writeFileSync(
    join(site, 'static/index.html'),
    '<meta name="application-version" content="1.1.0">',
  )
  const result = prepareSite(target, version)
  expect(result.status, result.stderr).toBe(0)
  expect(JSON.parse(readFileSync(join(site, 'config.json'), 'utf8'))).toEqual({
    version: 3,
    routes: [{ handle: 'filesystem' }, { src: '/.*', dest: '/index.html' }],
  })
  const report = readFileSync(join(cwd, 'summary'), 'utf8')
  expect(report).toContain(`project epolia-${target}, site artifact 1234`)
  if (target === 'dev') expect(report).toContain('No Vercel login or deployment')
})

function prepareSite(target: string, version?: string) {
  return spawnSync(process.execPath, [resolve('scripts/prepare-web-site.mjs')], {
    cwd,
    encoding: 'utf8',
    env: {
      ...env,
      TARGET: target,
      APP_VERSION: version,
      RUNNER_TEMP: cwd,
      GITHUB_STEP_SUMMARY: 'summary',
    },
  })
}

it('blocks missing or mismatched DEV files and never prepares PROD for Vercel', () => {
  const site = join(cwd, 'dev/.vercel/output')
  rmSync(site, { recursive: true, force: true })
  expect(prepareSite('dev', '1.1.0').status).not.toBe(0)
  mkdirSync(join(site, 'static'), { recursive: true })
  writeFileSync(
    join(site, 'static/index.html'),
    '<meta name="application-version" content="1.0.2">',
  )
  expect(prepareSite('dev', '1.1.0').stderr).toContain('Unexpected site version')
  expect(existsSync(join(site, 'config.json'))).toBe(false)
  expect(prepareSite('prod', '1.1.0').stderr).toContain('Unexpected Vercel target')
})

it('only rehearses DEV with the same artifact, run attempt and working API', () => {
  const tag = 'dev-221-rc0'
  expect(run('identify', tag).status).toBe(0)
  expect(run('plan', tag, { artifact: '' }).stderr).toContain('Missing DEV site artifact')
  expect(run('plan', tag).status).toBe(0)
  expect(run('apply', tag, { artifact: '333' }).stderr).toContain('Plan changed')
  expect(run('apply', tag, { attempt: '2' }).stderr).toContain('Plan changed')
  expect(run('apply', tag, { failure: 'cors' }).stderr).toContain('CORS denied')
  expect(run('apply', tag).status).toBe(0)
  expect(readFileSync(join(cwd, 'out'), 'utf8')).not.toContain('publish_')
})

it('only authorizes the checked artifact of a protected PP push', () => {
  const tag = 'pp-v1.1.0-rc1'
  expect(run('plan', tag, { protected: 'false' }).stderr).toContain('protected PP tag')
  expect(run('plan', tag, { artifact: '' }).stderr).toContain('Missing PP site artifact')
  expect(run('plan', tag).status).toBe(0)
  const output = () => readFileSync(join(cwd, 'out'), 'utf8').trim().split('\n').at(-1)
  expect(run('apply', tag, { artifact: '333' }).stderr).toContain('Plan changed')
  expect(run('apply', tag, { failure: 'cors' }).stderr).toContain('CORS denied')
  expect(run('apply', tag, { failure: 'header' }).stderr).toContain('CORS preflight denied')
  expect(output()).toMatch(/^plan=/)
  expect(run('apply', tag).status).toBe(0)
  expect(output()).toBe('publish_pp=true')
  expect(existsSync(join(cwd, 'web-pp.json'))).toBe(false)
})

it.each(['dev-v1.0.2-rc0', 'dev-0221-rc0', 'pp-v1.0.2', 'DEV-221-rc0'])(
  'rejects a push of %s',
  (tag) => {
    const message = 'Invalid web tag'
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

it.each(['method', 'header', 'wildcard', 'blocked'])(
  'blocks an invalid PP preflight after healthy reads (%s)',
  (failure) => {
    expect(run('plan', 'pp-v1.1.0-rc1', { failure }).stderr).toContain('CORS preflight denied')
  },
)

it('blocks missing CORS and directory failures even with a healthy API', () => {
  expect(run('plan', 'pp-v1.1.0-rc1', { failure: 'cors' }).stderr).toContain('CORS denied')
  expect(run('plan', 'dev-221-rc0', { failure: 'directory' }).stderr).toContain('HTTP 500')
})

it.each(['main', 'release/v1.0.2', 'fix/homepage'])(
  'accepts a stable tag on %s and keeps the tagged commit when the branch moves',
  (branch) => {
    const ref = 'refs/remotes/origin/' + branch
    const tag = 'v1.0.2'
    const options = { tested: stable }
    git('update-ref', ref, stable)
    try {
      expect(run('identify', tag).status).toBe(0)
      expect(run('plan', tag, options).status).toBe(0)
      git('update-ref', ref, commit)
      expect(run('apply', tag, { ...options, approved: 'true' }).status).toBe(0)
      expect(JSON.parse(readFileSync(join(cwd, 'web-prod.json'), 'utf8'))).toEqual({
        tag,
        commit: stable,
      })
    } finally {
      git('update-ref', ref, previous)
      rmSync(join(cwd, 'web-prod.json'), { force: true })
    }
  },
)

it('simulates a stable release without any matching PP tag and requires confirmation', () => {
  const options = { tested: stable }
  expect(run('identify', 'v1.0.3').stderr).toContain('Release tag version mismatch')
  expect(run('identify', 'v1.0.2', { operation: 'prod' }).stderr).toContain('Expected a tag push')
  expect(run('identify', 'v1.0.2', { protected: 'false' }).status).not.toBe(0)
  expect(run('plan', 'v1.0.2', options).status).toBe(0)
  expect(run('apply', 'v1.0.2', options).stderr).toContain('confirmation required')
  expect(existsSync(join(cwd, 'web-prod.json'))).toBe(false)
  const approved = { ...options, approved: 'true' }
  expect(
    run('apply', 'v1.0.2', { ...approved, image: 'sha256:' + '2'.repeat(64) }).stderr,
  ).toContain('Plan changed')
  expect(run('apply', 'v1.0.2', approved).status).toBe(0)
})

it('requires a new production plan for each attempt', () => {
  const options = { tested: stable }
  expect(run('plan', 'v1.0.2', options).status).toBe(0)
  const retry = { ...options, attempt: '2' }
  expect(run('apply', 'v1.0.2', { ...retry, approved: 'true' }).stderr).toContain('Plan changed')
  expect(run('plan', 'v1.0.2', retry).status).toBe(0)
  expect(run('apply', 'v1.0.2', { ...retry, approved: 'true' }).status).toBe(0)
})

it('does not allow rollback through the workflow with Vercel access', () => {
  for (const step of ['identify', 'plan', 'apply']) {
    expect(
      run(step, 'pp-v1.0.1-rc0', {
        operation: 'rollback',
        current_tag: 'pp-v1.1.0-rc1',
        tested: previous,
      }).stderr,
    ).toContain('Expected a tag push')
  }
})
