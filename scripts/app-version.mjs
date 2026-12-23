import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { argv, env } from 'node:process'
import { pathToFileURL } from 'node:url'

function read(path, ref) {
  return ref
    ? execFileSync('git', ['show', `${ref}:${path}`], { encoding: 'utf8' })
    : readFileSync(path, 'utf8')
}

function androidVersion(ref) {
  const gradle = read('android/app/build.gradle', ref)
  const names = [...gradle.matchAll(/^\s*versionName\s+"([^"]+)"\s*$/gm)]
  const codes = [...gradle.matchAll(/^\s*versionCode\s+([1-9]\d*)\s*$/gm)]
  assert(names.length === 1, 'Expected one Android versionName')
  assert(codes.length === 1, 'Expected one positive Android versionCode')
  const code = Number(codes[0][1])
  assert(code <= 2100000000, 'Android versionCode exceeds the Google Play limit')
  return { name: names[0][1], code }
}

export function checkAppVersion({ commit, base, expected, lastBuild } = {}) {
  const { version } = JSON.parse(read('package.json', commit))
  const lock = JSON.parse(read('package-lock.json', commit))
  assert(
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version),
    'Expected package.json version X.Y.Z',
  )
  assert.equal(lock.version, version, 'package-lock.json version mismatch')
  assert.equal(
    lock.packages?.['']?.version,
    version,
    'package-lock.json root package version mismatch',
  )
  if (expected) assert.equal(version, expected, 'Release tag version mismatch')

  const { name, code } = androidVersion(commit)
  assert.equal(name, version, 'Android versionName mismatch')
  if (base) {
    const previous = androidVersion(base)
    assert(code >= previous.code, 'Android versionCode cannot decrease')
    assert(
      name === previous.name || code > previous.code,
      'Increase versionCode for a new app version',
    )
  }
  if (lastBuild !== undefined) {
    assert(
      /^[1-9]\d*$/.test(lastBuild) && code > Number(lastBuild),
      'Android versionCode must exceed the last distributed build',
    )
  }
  return { version, versionCode: code }
}

if (import.meta.url === pathToFileURL(argv[1]).href) {
  const result = checkAppVersion({
    base: env.BASE_COMMIT,
    lastBuild: env.LAST_ANDROID_VERSION_CODE,
  })
  globalThis.console.log(`[app] version=${result.version} androidBuild=${result.versionCode}`)
}
