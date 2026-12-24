// @vitest-environment node
import { EventEmitter } from 'node:events'
import { build as compile, createLogger, resolveConfig, type ProxyOptions } from 'vite'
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
    const config = await build()
    expect(config.server.proxy).toBeUndefined()
    expect(config.define?.['import.meta.env.EPOLIA_SHARED_DEV']).toBeUndefined()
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

  it('ships only the offline API for document submission in the PROD rehearsal', async () => {
    vi.stubEnv('GITHUB_ACTIONS', 'true')
    vi.stubEnv('EPOLIA_WEB_TARGET', 'prod-simulation')
    vi.stubEnv('VITE_API_URL', 'https://api.epolia.invalid')
    vi.stubEnv('NODE_ENV', 'production')
    const result = await compile({
      configFile: 'vite.config.ts',
      envFile: false,
      customLogger: logger,
      build: { write: false },
    })
    const code = [result]
      .flat()
      .flatMap((bundle) => {
        if (!('output' in bundle)) throw new Error('Expected compiled website assets')
        return bundle.output.flatMap((asset) => (asset.type === 'chunk' ? [asset.code] : []))
      })
      .join('\n')
    expect(code.includes('https://api.epolia.invalid')).toBe(true)
    expect(code.includes('/api/student-verifications')).toBe(true)
    expect(code.includes('epolia-api-dev.onrender.com')).toBe(false)
    expect(/https?:\/\/(localhost|127\.0\.0\.1):3000/.test(code)).toBe(false)
  }, 60_000)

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

describe('Development API routing', () => {
  afterEach(() => vi.unstubAllEnvs())

  const serve = (mode = 'development', preview = false) =>
    resolveConfig(
      { configFile: 'vite.config.ts', mode, envDir: 'src/tests', customLogger: logger },
      'serve',
      mode,
      'development',
      preview,
    )

  it('only proxies the shared API from the development server', async () => {
    const target = 'https://epolia-api-dev.onrender.com'
    vi.stubEnv('VITE_API_URL', target)
    const config = await serve()
    expect(config.define?.['import.meta.env.EPOLIA_SHARED_DEV']).toBe('true')
    expect(config.server.proxy).toEqual({
      '/api/': expect.objectContaining({ target, changeOrigin: true }),
    })
    expect((await serve('development', true)).server.proxy).toBeUndefined()
    expect((await serve('test')).server.proxy).toBeUndefined()
  })

  it('uses shared DEV by default without forwarding browser cookies', async () => {
    vi.stubEnv('VITE_API_URL', undefined)
    const config = await serve()
    const proxy = config.server.proxy?.['/api/'] as ProxyOptions
    expect(proxy.target).toBe('https://epolia-api-dev.onrender.com')
    const events = new EventEmitter()
    proxy.configure?.(events as Parameters<NonNullable<ProxyOptions['configure']>>[0], proxy)
    const removeHeader = vi.fn()
    events.emit('proxyReq', { removeHeader })
    expect(removeHeader).toHaveBeenCalledWith('cookie')
    const headers = { 'set-cookie': ['example=value'], 'content-type': 'application/json' }
    events.emit('proxyRes', { headers })
    expect(headers).toEqual({ 'content-type': 'application/json' })
  })

  it('connects directly to the local backend when selected', async () => {
    vi.stubEnv('VITE_API_URL', 'http://localhost:3000')
    const config = await serve()
    expect(config.server.proxy).toBeUndefined()
    expect(config.define?.['import.meta.env.EPOLIA_SHARED_DEV']).toBeUndefined()
  })

  it.each(['', 'https://epolia-api-dev.onrender.com.example', 'http://localhost:3000@example.org'])(
    'rejects unexpected API targets (%s)',
    async (api) => {
      vi.stubEnv('VITE_API_URL', api)
      await expect(serve()).rejects.toThrow('VITE_API_URL')
    },
  )
})
