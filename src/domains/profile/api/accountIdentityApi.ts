import { useAuthStore } from '@/domains/auth/stores/authStore'
import type { IAccountIdentityDto } from '@/domains/profile/models/dtos/accountIdentity.dto'
import { ApiError } from '@/shared/api/apiClient'

export async function loadAccountIdentity(
  userId: string,
  signal: AbortSignal,
): Promise<IAccountIdentityDto | null> {
  const auth = useAuthStore()
  const response = await auth
    .authenticatedFetch('/api/user-profiles/me', { signal })
    .catch((error) => {
      if (error instanceof ApiError && error.status === 404 && error.code === 'PROFILE_NOT_FOUND') {
        return null
      }
      throw error
    })
  if (!response) return null

  const profile: unknown = await response.json()
  if (
    !profile ||
    typeof profile !== 'object' ||
    !('userId' in profile) ||
    profile.userId !== userId ||
    !('firstName' in profile) ||
    typeof profile.firstName !== 'string' ||
    !profile.firstName.trim() ||
    !('lastName' in profile) ||
    !(profile.lastName === null || typeof profile.lastName === 'string')
  ) {
    throw new Error('Invalid account identity')
  }
  return {
    firstName: profile.firstName.trim(),
    city: 'city' in profile && typeof profile.city === 'string' ? profile.city.trim() : undefined,
    lastName: profile.lastName?.trim() || null,
  }
}
