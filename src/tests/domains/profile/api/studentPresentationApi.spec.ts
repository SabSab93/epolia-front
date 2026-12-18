import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { ApiError } from '@/shared/api/apiClient'
import {
  loadStudentPresentation,
  saveStudentPresentation,
} from '@/domains/profile/api/studentPresentationApi'

beforeEach(() => {
  setActivePinia(createPinia())
})
afterEach(() => {
  vi.restoreAllMocks()
})

it('reads the description of the own student profile', async () => {
  const read = vi
    .spyOn(useAuthStore(), 'authenticatedFetch')
    .mockResolvedValue(
      Response.json({ id: 'p', description: 'Bonjour', travelRadiusKm: 8, status: 'VISIBLE' }),
    )
  expect(await loadStudentPresentation(new AbortController().signal)).toEqual({
    description: 'Bonjour',
    travelRadiusKm: 8,
    isDraft: false,
  })
  expect(read.mock.calls[0]![0]).toBe('/api/student-profiles/me')
})

it('rejects an unexpected profile', async () => {
  vi.spyOn(useAuthStore(), 'authenticatedFetch').mockResolvedValue(
    Response.json({ description: 3 }),
  )
  await expect(loadStudentPresentation(new AbortController().signal)).rejects.toThrow(
    'Invalid student profile',
  )
})

it('clears both fields without changing the publication status', async () => {
  const write = vi
    .spyOn(useAuthStore(), 'authenticatedFetch')
    .mockResolvedValue(Response.json({ description: null, travelRadiusKm: null }))
  await saveStudentPresentation(
    { description: '   ', travelRadiusKm: null },
    new AbortController().signal,
  )
  const [path, options] = write.mock.calls[0]!
  expect(path).toBe('/api/student-profiles/me')
  expect(options?.method).toBe('PATCH')
  expect(JSON.parse(options?.body as string)).toEqual({ description: null, travelRadiusKm: null })
})

it('reads an empty presentation before the student profile exists', async () => {
  vi.spyOn(useAuthStore(), 'authenticatedFetch').mockRejectedValue(
    new ApiError(404, 'Not found', 'STUDENT_PROFILE_NOT_FOUND'),
  )
  expect(await loadStudentPresentation(new AbortController().signal)).toEqual({
    description: null,
    travelRadiusKm: null,
    isDraft: true,
  })
})

it('creates the draft then saves the radius through the update endpoint', async () => {
  const write = vi
    .spyOn(useAuthStore(), 'authenticatedFetch')
    .mockRejectedValueOnce(new ApiError(404, 'Not found', 'STUDENT_PROFILE_NOT_FOUND'))
    .mockResolvedValueOnce(
      Response.json({ description: 'Bonjour', travelRadiusKm: null }, { status: 201 }),
    )
    .mockResolvedValueOnce(Response.json({ description: 'Bonjour', travelRadiusKm: 15 }))
  expect(
    await saveStudentPresentation(
      { description: ' Bonjour ', travelRadiusKm: 15 },
      new AbortController().signal,
    ),
  ).toEqual({
    description: 'Bonjour',
    travelRadiusKm: 15,
  })
  const [path, options] = write.mock.calls[1]!
  expect(path).toBe('/api/student-profiles')
  expect(options?.method).toBe('POST')
  expect(JSON.parse(options?.body as string)).toEqual({ description: 'Bonjour' })
  expect(write.mock.calls[2]![0]).toBe('/api/student-profiles/me')
  expect(write.mock.calls[2]![1]?.method).toBe('PATCH')
  expect(JSON.parse(write.mock.calls[2]![1]?.body as string)).toEqual({
    description: 'Bonjour',
    travelRadiusKm: 15,
  })
})

it('rejects a response that did not persist the requested radius', async () => {
  vi.spyOn(useAuthStore(), 'authenticatedFetch').mockResolvedValue(
    Response.json({ description: null, travelRadiusKm: null }),
  )
  await expect(
    saveStudentPresentation(
      { description: null, travelRadiusKm: 10 },
      new AbortController().signal,
    ),
  ).rejects.toThrow('Student profile changes were not saved')
})
