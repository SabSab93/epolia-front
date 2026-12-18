import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { loadProfileCity, saveProfileCity } from '@/domains/profile/api/profileCityApi'

beforeEach(() => {
  setActivePinia(createPinia())
})
afterEach(() => vi.restoreAllMocks())

it('only reads and patches the private account city', async () => {
  const signal = new AbortController().signal
  const request = vi
    .spyOn(useAuthStore(), 'authenticatedFetch')
    .mockResolvedValueOnce(Response.json({ city: null, firstName: 'Camille' }))
    .mockResolvedValueOnce(Response.json({ city: 'Grenoble (38)' }))
  expect(await loadProfileCity(signal)).toBeNull()
  await saveProfileCity('Grenoble (38)', signal)
  expect(request).toHaveBeenCalledWith('/api/user-profiles/me', { signal })
  expect(request).toHaveBeenCalledWith('/api/user-profiles/me', {
    signal,
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ city: 'Grenoble (38)' }),
  })
})

it('rejects malformed or unapplied account changes', async () => {
  const signal = new AbortController().signal
  vi.spyOn(useAuthStore(), 'authenticatedFetch')
    .mockResolvedValueOnce(Response.json({ city: 38 }))
    .mockResolvedValueOnce(Response.json({ city: 'Grenoble (38)' }))
  await expect(loadProfileCity(signal)).rejects.toThrow('Invalid profile city')
  await expect(saveProfileCity(null, signal)).rejects.toThrow('City was not saved')
})
