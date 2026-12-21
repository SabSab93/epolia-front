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

it('discards invalid coordinates and keeps only city coordinates from public results', async () => {
  for (const center of [
    undefined,
    null,
    {},
    { latitude: 91, longitude: 6 },
    { latitude: 45, longitude: -181 },
  ]) {
    read.mockResolvedValueOnce(
      Response.json({ items: [{ ...student, cityCenter: center }], nextCursor: null }),
    )
    expect(await loadStudentPage(new AbortController().signal)).toEqual(page)
  }
  const center = { latitude: 45, longitude: 6 }
  read.mockResolvedValueOnce(
    Response.json({
      items: [{ ...student, cityCenter: { ...center, address: 'private' } }],
      nextCursor: null,
    }),
  )
  expect((await loadStudentPage(new AbortController().signal)).items[0]?.cityCenter).toEqual(center)
})

it('shares the filter with map pages and ignores stale responses after a move', async () => {
  const area = { center: [6, 45] as [number, number], zoom: 10, bounds: '5,44,7,46' }
  let finish!: (value: Response) => void
  read
    .mockResolvedValueOnce(Response.json(page))
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    .mockResolvedValueOnce(Response.json({ items: [], nextCursor: 'more' }))
    .mockResolvedValueOnce(Response.json(page))
    .mockResolvedValueOnce(Response.json(page))
  const scope = effectScope()
  const directory = scope.run(useStudentDirectory)!
  await flushPromises()
  directory.searchText.value = 'vidéo'
  const previous = directory.submitSearch()
  await directory.changeArea(area)
  expect(read.mock.calls[1]![1]?.signal?.aborted).toBe(true)
  finish(Response.json(page))
  await previous
  expect(directory.students.value).toHaveLength(0)
  expect(directory.hasMore.value).toBe(true)
  await directory.continueReading(new MouseEvent('click'))
  expect(Object.fromEntries(new URL(String(read.mock.calls[3]![0])).searchParams)).toEqual({
    q: 'vidéo',
    bbox: area.bounds,
    cursor: 'more',
  })
  await directory.changeArea()
  expect(Object.fromEntries(new URL(String(read.mock.calls[4]![0])).searchParams)).toEqual({
    q: 'vidéo',
  })
  scope.stop()
})

it('restores a map visit with fresh area data, then drops it on account change', async () => {
  const area = { center: [6, 45] as [number, number], bounds: '5,44,7,46', zoom: 10 }
  read.mockImplementation(async () => Response.json(page))
  const scope = effectScope()
  const first = scope.run(useStudentDirectory)!
  await flushPromises()
  first.searchText.value = 'Cours'
  await first.submitSearch()
  await first.changeArea(area)
  const map = { panel: 'half' as const, selectedId: student.userId, viewport: area, scrollTop: 82 }
  first.rememberPosition(student.userId, map)
  scope.stop()
  const second = effectScope()
  const directory = second.run(useStudentDirectory)!
  await flushPromises()
  expect(directory.mapVisit.value).toEqual(map)
  expect(directory.activeQuery.value).toBe('Cours')
  expect(new URL(String(read.mock.calls.at(-1)![0])).searchParams.get('bbox')).toEqual(area.bounds)
  useAuthStore().user = { id: 'another', email: null, emailVerified: true, roles: [] }
  expect(directory.mapVisit.value).toBeUndefined()
  expect(directory.viewport.value).toBeUndefined()
  expect(directory.searchText.value).toBe('')
  second.stop()
})
