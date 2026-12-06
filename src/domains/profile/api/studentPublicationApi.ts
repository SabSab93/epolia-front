import { useAuthStore } from '@/domains/auth/stores/authStore'
import type { IStudentPublicationDto } from '@/domains/profile/models/dtos/studentPublication.dto'
import { ApiError } from '@/shared/api/apiClient'

const path = '/api/student-profiles/me'

function isStatus(value: unknown) {
  return value === 'DRAFT' || value === 'VISIBLE' || value === 'SUSPENDED'
}

function publication(value: unknown): IStudentPublicationDto {
  if (
    !value ||
    typeof value !== 'object' ||
    !('status' in value) ||
    !isStatus(value.status) ||
    !('missing' in value) ||
    !Array.isArray(value.missing) ||
    !value.missing.every((gap) => typeof gap === 'string')
  ) {
    throw new Error('Profil étudiant inattendu.')
  }
  return { status: value.status as IStudentPublicationDto['status'], missing: value.missing }
}

// Null while the student profile does not exist yet (first onboarding step not saved).
export async function loadStudentPublication(
  signal: AbortSignal,
): Promise<IStudentPublicationDto | null> {
  try {
    const response = await useAuthStore().authenticatedFetch(path, { signal })
    return publication(await response.json())
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === 404 &&
      error.code === 'STUDENT_PROFILE_NOT_FOUND'
    ) {
      return null
    }
    throw error
  }
}

// The API decides: it refuses with 409 PROFILE_NOT_PUBLISHABLE when something is missing,
// and with 403 when the profile is suspended. The caller reads the profile again afterwards.
export async function publishStudentProfile(signal: AbortSignal): Promise<void> {
  await useAuthStore().authenticatedFetch(`${path}/publish`, { method: 'POST', signal })
}

export async function unpublishStudentProfile(signal: AbortSignal): Promise<void> {
  await useAuthStore().authenticatedFetch(`${path}/unpublish`, { method: 'POST', signal })
}
