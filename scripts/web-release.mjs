import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { argv, env } from 'node:process'
import { checkApi } from './check-web-api.mjs'
import { checkAppVersion } from './app-version.mjs'

const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8'))
const number = '(?:0|[1-9][0-9]*)'
const version = `v${number}\\.${number}\\.${number}`
const tags = {
  dev: new RegExp(`^dev-[1-9][0-9]*-rc${number}$`),
  pp: new RegExp(`^pp-${version}-rc${number}$`),
  prod: new RegExp(`^${version}$`),
}

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim()
}

function exactRef(ref) {
  return git('show-ref', '--verify', '--hash', ref)
}

function release(tag) {
  const target = Object.keys(tags).find((key) => tags[key].test(tag))
  assert(target, 'Invalid web tag')
  const object = exactRef(`refs/tags/${tag}`)
  const commit = git('rev-parse', '--verify', `${object}^{commit}`)
  return { target, tag, commit, object }
}

function resolveRequest() {
  assert(env.GITHUB_EVENT_NAME === 'push', 'Expected a tag push')
  assert(event.created && !event.deleted && !event.forced, 'Expected a new tag')
  assert(event.ref.startsWith('refs/tags/') && event.ref === env.GITHUB_REF, 'Invalid tag ref')
  const next = release(event.ref.slice('refs/tags/'.length))
  if (next.target === 'prod') {
    assert(env.GITHUB_REF_PROTECTED === 'true', 'Expected a protected stable tag')
    assert.equal(
      next.commit,
      exactRef('refs/remotes/origin/release/' + next.tag),
      'Stable tag must match the release branch tip',
    )
  }
  const ids = [next.object, next.commit]
  assert(ids.includes(event.after) && ids.includes(env.GITHUB_SHA), 'Tag changed since push')
  assert(
    git('for-each-ref', '--count=1', `--contains=${next.commit}`, 'refs/remotes/origin/'),
    'Commit must belong to a pushed branch',
  )
  return next
}

const step = argv[2]
const request = resolveRequest()
const { target, commit, tag } = request
const expected = target === 'dev' ? undefined : tag.replace(/^(pp-)?v/, '').split('-')[0]
const base = git('rev-list', '--parents', '-1', commit).split(' ')[1]
const app = checkAppVersion({ commit, base, expected })
if (step === 'identify') {
  globalThis.console.log(`[app] tag=${tag} version=${app.version} androidBuild=${app.versionCode}`)
  appendFileSync(env.GITHUB_OUTPUT, `commit=${commit}\ntarget=${target}\n`)
} else {
  assert(step === 'plan' || step === 'apply', 'Unknown release step')
  const publishPP = target === 'pp'
  const project = target === 'prod' ? undefined : `epolia-${target}`
  if (publishPP) {
    assert(env.GITHUB_REF_PROTECTED === 'true', 'Expected a protected PP tag')
  }
  if (project) {
    assert(
      /^[1-9]\d*$/.test(env.SITE_ARTIFACT ?? ''),
      `Missing ${target.toUpperCase()} site artifact`,
    )
  }
  assert.equal(commit, env.TESTED_COMMIT, 'Tag changed after validation')
  const image = env.BUILD_IMAGE
  assert(/^sha256:[a-f0-9]{64}$/.test(image), 'Missing Docker build')
  const plan = {
    ...request,
    ...app,
    api: await checkApi(target),
    project,
    artifact: project ? env.SITE_ARTIFACT : undefined,
    image,
    planner: git('rev-parse', 'HEAD'),
    run: env.GITHUB_RUN_ID,
    attempt: env.GITHUB_RUN_ATTEMPT,
  }
  const fingerprint = createHash('sha256').update(JSON.stringify(plan)).digest('hex')
  if (step === 'plan') {
    appendFileSync(env.GITHUB_OUTPUT, 'plan=' + fingerprint + '\n')
  } else {
    assert.equal(env.APPROVED_PLAN, fingerprint, 'Plan changed. Re-run all jobs')
    if (target === 'prod') {
      assert(env.PROD_APPROVED === 'true', 'Manual confirmation required')
      writeFileSync(join(env.RUNNER_TEMP, 'web-prod.json'), JSON.stringify({ tag, commit }))
    } else {
      appendFileSync(env.GITHUB_OUTPUT, `version=${app.version}\n`)
    }
    if (publishPP) {
      appendFileSync(env.GITHUB_OUTPUT, 'publish_pp=true\n')
    }
  }
  const mode = publishPP ? 'PP deployment checks' : 'Simulation'
  const site = project ? `, project ${project}, site artifact ${plan.artifact}` : ''
  const summary = `**${mode} / ${step}** — Front ${target}, ${tag} (${commit}), version ${app.version}, Android build ${app.versionCode}, ${plan.api}, image ${image}${site}`
  globalThis.console.log(summary)
  appendFileSync(env.GITHUB_STEP_SUMMARY, summary + '\n')
}
