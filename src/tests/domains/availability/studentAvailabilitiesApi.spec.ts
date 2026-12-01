import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import {
  createAvailability,
  deleteAvailability,
  loadAvailabilities,
  updateAvailability,
} from '@/domains/availability/api/studentAvailabilitiesApi'
import { ApiError } from '@/shared/api/apiClient'

const slot = {
  id: '9d4f0808-de80-40ce-bfb9-2fae3bb4be2e',
  startsAt: '2026-12-07T13:00:00.000Z',
  endsAt: '2026-12-07T17:00:00.000Z',
}
const times = {
  startsAt: new Date('2026-12-07T13:00:00.000Z'),
  endsAt: new Date('2026-12-07T17:00:00.000Z'),
}

beforeEach(() => {
  setActivePinia(createPinia())
})
afterEach(() => {
  vi.restoreAllMocks()
})

function mockFetch(response: Response | Error) {
  const spy = vi.spyOn(useAuthStore(), 'authenticatedFetch')
  return response instanceof Error
    ? spy.mockRejectedValue(response)
    : spy.mockResolvedValue(response)
}

it('reads the own slots of a period, with UTC bounds', async () => {
  const read = mockFetch(Response.json([slot]))

  const slots = await loadAvailabilities(
    new Date('2026-12-06T23:00:00.000Z'),
    new Date('2026-12-13T23:00:00.000Z'),
    new AbortController().signal,
  )

  expect(slots).toEqual([slot])
  const url = new URL(read.mock.calls[0]![0], 'http://test')
  expect(url.pathname).toBe('/api/student-availabilities/me')
  expect(url.searchParams.get('from')).toBe('2026-12-06T23:00:00.000Z')
  expect(url.searchParams.get('to')).toBe('2026-12-13T23:00:00.000Z')
})

it.each([
  [{ id: 'x', startsAt: 'pas une date', endsAt: slot.endsAt }],
  [{ startsAt: slot.startsAt, endsAt: slot.endsAt }],
  ['texte'],
])('rejects an unexpected slot %j', async (value) => {
  mockFetch(Response.json([value]))

  await expect(
    loadAvailabilities(new Date(), new Date(), new AbortController().signal),
  ).rejects.toThrow('Créneau inattendu.')
})

it('rejects a list that is not an array', async () => {
  mockFetch(Response.json({ items: [] }))

  await expect(
    loadAvailabilities(new Date(), new Date(), new AbortController().signal),
  ).rejects.toThrow('Créneaux inattendus.')
})

it('keeps only the expected fields of a slot', async () => {
  mockFetch(Response.json([{ ...slot, studentId: 'someone' }]))

  expect(await loadAvailabilities(new Date(), new Date(), new AbortController().signal)).toEqual([
    slot,
  ])
})

it('creates a slot with UTC instants and nothing else', async () => {
  const write = mockFetch(Response.json(slot, { status: 201 }))

  expect(await createAvailability(times)).toEqual(slot)
  const [path, options] = write.mock.calls[0]!
  expect(path).toBe('/api/student-availabilities/me')
  expect(options?.method).toBe('POST')
  expect(JSON.parse(options?.body as string)).toEqual({
    startsAt: '2026-12-07T13:00:00.000Z',
    endsAt: '2026-12-07T17:00:00.000Z',
  })
})

it('changes a slot by its identifier', async () => {
  const write = mockFetch(Response.json(slot))

  await updateAvailability(slot.id, times)

  const [path, options] = write.mock.calls[0]!
  expect(path).toBe(`/api/student-availabilities/${slot.id}`)
  expect(options?.method).toBe('PATCH')
})

it('deletes a slot by its identifier', async () => {
  const remove = mockFetch(new Response(null, { status: 204 }))

  await deleteAvailability(slot.id)

  const [path, options] = remove.mock.calls[0]!
  expect(path).toBe(`/api/student-availabilities/${slot.id}`)
  expect(options?.method).toBe('DELETE')
})

it('lets an overlap error reach the caller with its code', async () => {
  mockFetch(new ApiError(409, 'Conflict', 'AVAILABILITY_OVERLAP'))

  await expect(createAvailability(times)).rejects.toMatchObject({
    status: 409,
    code: 'AVAILABILITY_OVERLAP',
  })
})
