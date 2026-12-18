import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { ApiError } from '@/shared/api/apiClient'
import {
  loadStudentPublication,
  publishStudentProfile,
  unpublishStudentProfile,
} from '@/domains/profile/api/studentPublicationApi'

beforeEach(() => {
  setActivePinia(createPinia())
})
afterEach(() => {
  vi.restoreAllMocks()
})

it('reads only the status and what is missing from the own student profile', async () => {
  const read = vi.spyOn(useAuthStore(), 'authenticatedFetch').mockResolvedValue(
    Response.json({
      userId: 'u',
      description: 'Bonjour',
      status: 'DRAFT',
      missing: ['city', 'verification'],
    }),
  )
  expect(await loadStudentPublication(new AbortController().signal)).toEqual({
    status: 'DRAFT',
    missing: ['city', 'verification'],
  })
  expect(read.mock.calls[0]![0]).toBe('/api/student-profiles/me')
})

it.each([
  { status: 'PUBLISHED', missing: [] },
  { status: 'DRAFT' },
  { status: 'DRAFT', missing: [3] },
])('rejects an unexpected profile %o', async (body) => {
  vi.spyOn(useAuthStore(), 'authenticatedFetch').mockResolvedValue(Response.json(body))
  await expect(loadStudentPublication(new AbortController().signal)).rejects.toThrow(
    'Profil étudiant inattendu.',
  )
})

it('reads no publication before the student profile exists', async () => {
  vi.spyOn(useAuthStore(), 'authenticatedFetch').mockRejectedValue(
    new ApiError(404, 'Not found', 'STUDENT_PROFILE_NOT_FOUND'),
  )
  expect(await loadStudentPublication(new AbortController().signal)).toBeNull()
})

it('lets other errors through', async () => {
  const error = new ApiError(500, 'Server error')
  vi.spyOn(useAuthStore(), 'authenticatedFetch').mockRejectedValue(error)
  await expect(loadStudentPublication(new AbortController().signal)).rejects.toBe(error)
})

it.each([{ action: unpublishStudentProfile, path: '/api/student-profiles/me/unpublish' }])(
  'posts to $path',
  async ({ action, path }) => {
    const write = vi
      .spyOn(useAuthStore(), 'authenticatedFetch')
      .mockResolvedValue(Response.json({ status: 'DRAFT' }))
    await action(new AbortController().signal)
    const [calledPath, options] = write.mock.calls[0]!
    expect(calledPath).toBe(path)
    expect(options?.method).toBe('POST')
  },
)

const preview = { firstName: 'Camille', lastNameInitial: 'L', city: 'Grenoble', travelRadiusKm: 10 }
it('posts exactly the four presented values without account fields', async () => {
  const signal = new AbortController().signal
  const write = vi
    .spyOn(useAuthStore(), 'authenticatedFetch')
    .mockResolvedValueOnce(
      Response.json({
        status: 'DRAFT',
        missing: [],
        publicationPreview: { ...preview, lastName: 'Laurent' },
      }),
    )
    .mockResolvedValueOnce(Response.json({ status: 'VISIBLE' }))
  const result = await loadStudentPublication(signal)
  expect(result?.publicationPreview).toEqual(preview)
  await publishStudentProfile(signal, result!.publicationPreview!)
  expect(write).toHaveBeenLastCalledWith('/api/student-profiles/me/publish', {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ publicIdentity: preview }),
  })
})

it.each([
  { lastNameInitial: 'Laurent' },
  { city: '' },
  { firstName: null },
  { travelRadiusKm: 1.5 },
])('rejects invalid confirmation values', async (patch) => {
  vi.spyOn(useAuthStore(), 'authenticatedFetch').mockResolvedValue(
    Response.json({ status: 'DRAFT', missing: [], publicationPreview: { ...preview, ...patch } }),
  )
  await expect(loadStudentPublication(new AbortController().signal)).rejects.toThrow(
    'Invalid public identity',
  )
})
