import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import Icons from 'unplugin-icons/vite'
import { defineConfig, loadEnv, type Plugin } from 'vite'

const testApi = 'https://epolia-api-dev.onrender.com'
const webProjects = new Map([
  ['epolia-dev.vercel.app', 'dev'],
  ['epolia-pp.vercel.app', 'pp'],
])

function webTarget() {
  const { EPOLIA_WEB_TARGET: target, VERCEL_PROJECT_PRODUCTION_URL: project } = process.env
  if (process.env.GITHUB_ACTIONS && !target) {
    throw new Error('GitHub Actions requires an explicit EPOLIA_WEB_TARGET.')
  }

  // Both Vercel projects can report VERCEL_ENV=production.
  if (
    project !== undefined ||
    process.env.VERCEL ||
    process.env.VERCEL_ENV ||
    process.env.VERCEL_URL
  ) {
    const detected = webProjects.get(project ?? '')
    if (!detected || (target !== undefined && target !== detected)) {
      throw new Error('Unknown Vercel project or conflicting EPOLIA_WEB_TARGET.')
    }
    return detected
  }
  if (target === 'prod-simulation' && process.env.GITHUB_ACTIONS === 'true') return target
  if (target === 'dev' || target === 'pp') return target
  if (target !== undefined || process.env.CI) {
    throw new Error('EPOLIA_WEB_TARGET must be dev or pp.')
  }
  return 'local'
}

function readVersion(path: string): string {
  return JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')).version
}

const appVersion = readVersion('./package.json')

// Keep the shared API behind the local Vite origin only during development.
const devApiPlugin: Plugin = {
  name: 'epolia:dev-api',
  apply: (_, { command, mode, isPreview }) =>
    command === 'serve' && mode === 'development' && !isPreview,
  config({ envDir }) {
    const { VITE_API_URL: api = testApi } = loadEnv(
      'development',
      envDir || process.cwd(),
      'VITE_API_URL',
    )
    if (api === 'http://localhost:3000' || api === 'http://localhost:3000/') return
    if (api !== testApi && api !== testApi + '/') {
      throw new Error('VITE_API_URL must point to the Epolia DEV API or http://localhost:3000.')
    }
    return {
      define: { 'import.meta.env.EPOLIA_SHARED_DEV': 'true' },
      server: {
        proxy: {
          '/api/': {
            target: testApi,
            changeOrigin: true,
            configure(proxy) {
              proxy.on('proxyReq', (request) => request.removeHeader('cookie'))
              proxy.on('proxyRes', (response) => {
                delete response.headers['set-cookie']
              })
            },
          },
        },
      },
    }
  },
}

const checkApiUrlPlugin: Plugin = {
  name: 'epolia:check-api-url',
  apply: 'build',
  // Runs for every build, whatever the mode. Storybook removes it in .storybook/main.ts.
  configResolved(config) {
    const target = webTarget()
    const api = config.env.VITE_API_URL
    if (!api) throw new Error('VITE_API_URL is required.')
    if (target === 'local') {
      if (!URL.canParse(api) || !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(api)) {
        throw new Error('Use a local VITE_API_URL or set EPOLIA_WEB_TARGET to dev or pp.')
      }
      return
    }
    if (target === 'prod-simulation') {
      if (api !== 'https://api.epolia.invalid')
        throw new Error('Production rehearsal requires an offline API.')
    } else if (api !== testApi && api !== `${testApi}/`) {
      throw new Error('VITE_API_URL must point to the Epolia test API.')
    }
    const terms = readVersion('./src/domains/auth/content/cgu-test-v1.json')
    if (!terms || config.env.VITE_REGISTRATION_TERMS_VERSION !== terms) {
      throw new Error('VITE_REGISTRATION_TERMS_VERSION must match the registration terms.')
    }

    const sha = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || ''
    const commit = /^[a-f0-9]{40}$/i.test(sha) ? sha : 'unavailable'
    config.logger.info(`[web] version=${appVersion} commit=${commit} target=${target} api=${api}`)
  },
}

export default defineConfig({
  define: { 'import.meta.env.APP_VERSION': JSON.stringify(appVersion) },
  plugins: [vue(), tailwindcss(), Icons({ compiler: 'vue3' }), devApiPlugin, checkApiUrlPlugin],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
