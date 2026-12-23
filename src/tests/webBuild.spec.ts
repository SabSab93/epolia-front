// @vitest-environment node
import { createLogger, resolveConfig } from 'vite'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const logger = createLogger('silent')
const log = vi.spyOn(logger, 'info')
const build = () =>
  resolveConfig({ configFile: 'vite.config.ts', envFile: false, customLogger: logger }, 'build')

describe('Web build configuration', () => {
  beforeEach(() => {
    log.mockClear()
    vi.stubEnv('CI', 'true')
    vi.stubEnv('GITHUB_ACTIONS', undefined)
    vi.stubEnv('GITHUB_SHA', 'a'.repeat(40))
    vi.stubEnv('VERCEL', undefined)
    vi.stubEnv('VERCEL_URL', undefined)
    vi.stubEnv('VERCEL_ENV', undefined)
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', undefined)
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', undefined)
    vi.stubEnv('EPOLIA_WEB_TARGET', 'dev')
    vi.stubEnv('VITE_API_URL', 'https://epolia-api-dev.onrender.com')
    vi.stubEnv('VITE_REGISTRATION_TERMS_VERSION', 'cgu-test-v1')
  })

  afterEach(() => vi.unstubAllEnvs())

  it.each(['dev', 'pp'])('identifies the %s build in CI and on Vercel', async (target) => {
    vi.stubEnv('EPOLIA_WEB_TARGET', target)
    await build()
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining(`commit=${'a'.repeat(40)} target=${target}`),
    )

    vi.stubEnv('EPOLIA_WEB_TARGET', undefined)
    vi.stubEnv('VERCEL_ENV', 'production')
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', `epolia-${target}.vercel.app`)
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', 'b'.repeat(40))
    await build()
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining(`commit=${'b'.repeat(40)} target=${target}`),
    )
  })

  it('keeps the production rehearsal offline and outside Vercel', async () => {
    vi.stubEnv('EPOLIA_WEB_TARGET', 'prod-simulation')
    await expect(build()).rejects.toThrow('EPOLIA_WEB_TARGET')
    vi.stubEnv('GITHUB_ACTIONS', 'true')
    await expect(build()).rejects.toThrow('offline API')
    vi.stubEnv('VITE_API_URL', 'https://api.epolia.invalid')
    await expect(build()).resolves.toBeDefined()
    expect(log).toHaveBeenCalledWith(expect.stringContaining('api=https://api.epolia.invalid'))
    vi.stubEnv('VERCEL', '1')
    await expect(build()).rejects.toThrow('Vercel')
  })

  it.each([undefined, 'prod', 'local'])('rejects a CI target of %s', async (target) => {
    vi.stubEnv('EPOLIA_WEB_TARGET', target)
    await expect(build()).rejects.toThrow('EPOLIA_WEB_TARGET')
  })

  it('requires an explicit GitHub Actions target even with a known Vercel project', async () => {
    vi.stubEnv('GITHUB_ACTIONS', 'true')
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'epolia-dev.vercel.app')
    vi.stubEnv('EPOLIA_WEB_TARGET', undefined)
    await expect(build()).rejects.toThrow('EPOLIA_WEB_TARGET')
  })

  it('never logs an unrecognized commit value', async () => {
    vi.stubEnv('GITHUB_SHA', 'sensitive-value')
    await build()
    expect(log).toHaveBeenCalledWith(expect.stringContaining('commit=unavailable target=dev'))
    expect(log).not.toHaveBeenCalledWith(expect.stringContaining('sensitive-value'))
  })

  it.each([undefined, 'unknown.vercel.app', 'epolia-pp.vercel.app'])(
    'rejects a missing, unknown or conflicting Vercel project (%s)',
    async (project) => {
      vi.stubEnv('VERCEL', '1')
      vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', project)
      await expect(build()).rejects.toThrow('Vercel project')
    },
  )

  it.each([
    undefined,
    'http://localhost:3000',
    'https://127.0.0.1',
    'https://production.example',
    'http://epolia-api-dev.onrender.com',
    'https://epolia-api-dev.onrender.com.example',
    'https://user:password@epolia-api-dev.onrender.com',
    'https://epolia-api-dev.onrender.com/?token=example',
  ])('rejects an unsafe or missing API (%s)', async (api) => {
    vi.stubEnv('VITE_API_URL', api)
    await expect(build()).rejects.toThrow('VITE_API_URL')
  })

  it.each([undefined, 'another-version'])('rejects invalid terms (%s)', async (terms) => {
    vi.stubEnv('VITE_REGISTRATION_TERMS_VERSION', terms)
    await expect(build()).rejects.toThrow('VITE_REGISTRATION_TERMS_VERSION')
  })

  it('keeps loopback builds available outside CI without hosted terms', async () => {
    vi.stubEnv('CI', undefined)
    vi.stubEnv('EPOLIA_WEB_TARGET', undefined)
    vi.stubEnv('VITE_API_URL', 'http://localhost:3000')
    vi.stubEnv('VITE_REGISTRATION_TERMS_VERSION', undefined)
    await expect(build()).resolves.toBeDefined()

    vi.stubEnv('VITE_API_URL', 'https://production.example')
    await expect(build()).rejects.toThrow('VITE_API_URL')
  })
})
