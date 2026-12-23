import assert from 'node:assert/strict'
import { appendFileSync } from 'node:fs'
import { env } from 'node:process'

export async function checkApi(target) {
  // Production has no live endpoint. Never substitute a successful test API check.
  if (target === 'prod') return 'simulated production API'

  const origin = `https://epolia-${target}.vercel.app`
  const api = 'https://epolia-api-dev.onrender.com'
  for (const path of ['/api/health', '/api/student-profiles']) {
    const response = await globalThis.fetch(api + path, {
      headers: { Origin: origin, Accept: 'application/json' },
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      signal: globalThis.AbortSignal.timeout(90000),
    })
    assert(response.status === 200, `${path}: HTTP ${response.status}`)
    if (response.headers.get('access-control-allow-origin') !== origin) {
      const message = `${path}: CORS denied for ${origin}. No deployment. Check CORS_ORIGIN on the DEV API. For rollback, start a new Run workflow. For delivery, re-run all jobs.`
      appendFileSync(env.GITHUB_STEP_SUMMARY, message + '\n')
      throw new Error(message)
    }
    const body = await response.json().catch(() => null)
    if (path === '/api/health') {
      assert(body?.status === 'ok', 'API is not healthy')
    } else {
      const { items, nextCursor } = body ?? {}
      assert(
        Array.isArray(items) &&
          items.length <= 20 &&
          items.every(
            (student) =>
              typeof student?.userId === 'string' &&
              student.userId.trim() &&
              Array.isArray(student.services) &&
              student.services.length > 0,
          ) &&
          (nextCursor === null || (typeof nextCursor === 'string' && nextCursor.trim())),
        'Incompatible directory response',
      )
    }
  }
  return api
}
