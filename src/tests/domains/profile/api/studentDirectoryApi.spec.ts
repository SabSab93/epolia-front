import { createPinia, setActivePinia } from 'pinia'
import { effectScope } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { loadPublicStudent, loadStudentPage } from '@/domains/profile/api/studentDirectoryApi'
import { useStudentDirectory } from '@/domains/profile/composables/useStudentDirectory'

const student = {
  userId: 'ade1710b-9fec-42c6-961c-be8bb1f6b25b',
  publicIdentity: { firstName: 'Léa', lastNameInitial: 'D', city: 'Grenoble', travelRadiusKm: 10 },
  services: [{ id: 'hors-cesu-192', label: 'Dépannage', pricingType: 'HOURLY', priceCents: 1650 }],
}
const page = { items: [student], nextCursor: null }
const read = vi.fn<typeof fetch>()
beforeEach(() => {
  setActivePinia(createPinia())
  vi.stubGlobal('fetch', read.mockReset())
})
afterEach(() => {
  vi.unstubAllGlobals()
})

it('requests one public page and retains only public fields', async () => {
  read.mockResolvedValueOnce(Response.json({ ...page, items: [{ ...student, email: 'private' }] }))
  expect(await loadStudentPage(new AbortController().signal)).toEqual(page)
  expect(read).toHaveBeenCalledTimes(1)
  const [url, options] = read.mock.calls[0]!
  expect(new URL(String(url)).pathname).toBe('/api/student-profiles')
  expect(options).toMatchObject({ cache: 'no-store', credentials: 'omit' })
  expect(new Headers(options?.headers).has('Authorization')).toBe(false)
})

it('keeps only the public education title on directory cards', async () => {
  const data = {
    ...student,
    education: '  BTS audiovisuel  ',
    school: 'Private campus',
    educationId: 'private',
    verified: true,
  }
  read.mockResolvedValueOnce(Response.json({ ...page, items: [data] }))
  const signal = new AbortController().signal
  const results = await loadStudentPage(signal, null, 'Dépannage')
  expect(results.items).toEqual([{ ...student, education: 'BTS audiovisuel' }])

  const description = 'Présentation'
  read.mockResolvedValueOnce(Response.json({ ...data, status: 'VISIBLE', description }))
  expect(await loadPublicStudent(student.userId, signal)).toEqual({ ...student, description })
})

it.each([null, '   ', { title: 'Private title' }])(
  'keeps the card available without a usable education title (%o)',
  async (education) => {
    read.mockResolvedValueOnce(Response.json({ ...page, items: [{ ...student, education }] }))
    expect(await loadStudentPage(new AbortController().signal)).toEqual(page)
  },
)

it.each([
  {},
  { items: [] },
  { ...page, nextCursor: '' },
  { ...page, items: [student, student] },
  ...[
    { userId: '../me' },
    { publicIdentity: null },
    { services: [] },
    { services: [{ ...student.services[0], priceCents: -1 }] },
  ].map((fields) => ({ ...page, items: [{ ...student, ...fields }] })),
])('rejects malformed results %o', async (body) => {
  read.mockResolvedValueOnce(Response.json(body))
  await expect(loadStudentPage(new AbortController().signal)).rejects.toThrow()
})

it('recovers after an error and distinguishes an empty batch with a continuation', async () => {
  read
    .mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce(Response.json({ items: [], nextCursor: '40' }))
  const scope = effectScope()
  const state = scope.run(useStudentDirectory)!
  expect(state.loading.value).toBe(true)
  await flushPromises()
  expect(state.failed.value).toBe(true)
  await state.reload()
  expect(state.failed.value).toBe(false)
  expect(state.nextCursor.value).toBe('40')
  scope.stop()
})

it('ignores late responses after sign-in, sign-out or leaving the page', async () => {
  const resolve: Array<(r: Response) => void> = []
  read.mockImplementation(() => new Promise((done) => resolve.push(done)))
  const scope = effectScope()
  const state = scope.run(useStudentDirectory)!
  const auth = useAuthStore()
  auth.user = { id: 'other', email: null, emailVerified: true, roles: [] }
  auth.user = null
  resolve[0]!(Response.json(page))
  resolve[1]!(Response.json(page))
  await flushPromises()
  expect(state.students.value).toEqual([])
  expect(state.loading.value).toBe(true)
  scope.stop()
  resolve[2]!(Response.json(page))
  await flushPromises()
  expect(state.students.value).toEqual([])
  for (const [, options] of read.mock.calls) expect(options?.signal?.aborted).toBe(true)
})
