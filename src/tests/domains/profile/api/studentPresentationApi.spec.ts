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
    .mockResolvedValue(Response.json({ id: 'p', description: 'Bonjour', status: 'DRAFT' }))
  expect(await loadStudentPresentation(new AbortController().signal)).toEqual({
    description: 'Bonjour',
  })
  expect(read.mock.calls[0]![0]).toBe('/api/student-profiles/me')
})

it('rejects an unexpected profile', async () => {
  vi.spyOn(useAuthStore(), 'authenticatedFetch').mockResolvedValue(
    Response.json({ description: 3 }),
  )
  await expect(loadStudentPresentation(new AbortController().signal)).rejects.toThrow(
    'Profil étudiant inattendu.',
  )
})

it('saves only the trimmed description, empty as null', async () => {
  const write = vi
    .spyOn(useAuthStore(), 'authenticatedFetch')
    .mockResolvedValue(Response.json({ description: null }))
  await saveStudentPresentation('   ', new AbortController().signal)
  const [path, options] = write.mock.calls[0]!
  expect(path).toBe('/api/student-profiles/me')
  expect(options?.method).toBe('PATCH')
  expect(JSON.parse(options?.body as string)).toEqual({ description: null })
})

it('reads an empty presentation before the student profile exists', async () => {
  vi.spyOn(useAuthStore(), 'authenticatedFetch').mockRejectedValue(
    new ApiError(404, 'Not found', 'STUDENT_PROFILE_NOT_FOUND'),
  )
  expect(await loadStudentPresentation(new AbortController().signal)).toEqual({
    description: null,
  })
})

it('creates the draft profile with the description when it does not exist yet', async () => {
  const write = vi
    .spyOn(useAuthStore(), 'authenticatedFetch')
    .mockRejectedValueOnce(new ApiError(404, 'Not found', 'STUDENT_PROFILE_NOT_FOUND'))
    .mockResolvedValueOnce(Response.json({ description: 'Bonjour' }, { status: 201 }))
  expect(await saveStudentPresentation('Bonjour', new AbortController().signal)).toEqual({
    description: 'Bonjour',
  })
  const [path, options] = write.mock.calls[1]!
  expect(path).toBe('/api/student-profiles')
  expect(options?.method).toBe('POST')
  expect(JSON.parse(options?.body as string)).toEqual({ description: 'Bonjour' })
})
