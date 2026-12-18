import { draftHeaders } from '@/domains/onboarding/studentDraftRequest'
import { useAuthStore } from '@/domains/auth/stores/authStore'

const path = '/api/user-profiles/me'

function readCity(profile: unknown) {
  if (
    !profile ||
    typeof profile !== 'object' ||
    !('city' in profile) ||
    !(profile.city === null || typeof profile.city === 'string')
  ) {
    throw new Error('Invalid profile city')
  }
  return profile.city
}

export async function loadProfileCity(signal: AbortSignal) {
  const response = await useAuthStore().authenticatedFetch(path, { signal })
  return readCity(await response.json())
}

export async function saveProfileCity(city: string | null, signal: AbortSignal, automatic = false) {
  const response = await useAuthStore().authenticatedFetch(path, {
    method: 'PATCH',
    headers: { ...draftHeaders(automatic), 'Content-Type': 'application/json' },
    body: JSON.stringify({ city }),
    signal,
  })
  if (readCity(await response.json()) !== city) throw new Error('City was not saved')
}
