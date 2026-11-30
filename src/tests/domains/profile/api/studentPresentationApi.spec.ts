import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/domains/auth/stores/authStore'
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

it('reads the title and description of the own student profile', async () => {
  const read = vi
    .spyOn(useAuthStore(), 'authenticatedFetch')
    .mockResolvedValue(
      Response.json({ id: 'p', title: 'Aide informatique', description: null, status: 'DRAFT' }),
    )
  expect(await loadStudentPresentation(new AbortController().signal)).toEqual({
    title: 'Aide informatique',
    description: null,
  })
  expect(read.mock.calls[0]![0]).toBe('/api/student-profiles/me')
})

it('rejects an unexpected profile', async () => {
  vi.spyOn(useAuthStore(), 'authenticatedFetch').mockResolvedValue(Response.json({ title: 3 }))
  await expect(loadStudentPresentation(new AbortController().signal)).rejects.toThrow(
    'Profil étudiant inattendu.',
  )
})

it('saves the trimmed texts without changing the profile status', async () => {
  const write = vi
    .spyOn(useAuthStore(), 'authenticatedFetch')
    .mockResolvedValue(Response.json({ title: 'Aide informatique', description: null }))
  await saveStudentPresentation(
    { title: '  Aide informatique ', description: '   ' },
    new AbortController().signal,
  )
  const [path, options] = write.mock.calls[0]!
  expect(path).toBe('/api/student-profiles/me')
  expect(options?.method).toBe('PATCH')
  expect(JSON.parse(options?.body as string)).toEqual({
    title: 'Aide informatique',
    description: null,
  })
})
