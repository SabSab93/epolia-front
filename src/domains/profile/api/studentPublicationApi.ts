import { useAuthStore } from '@/domains/auth/stores/authStore'
import { maxTravelRadiusKm } from '@/domains/profile/models/dtos/studentPresentation.dto'
import type {
  IPublicIdentityDto,
  IStudentPublicationDto,
} from '@/domains/profile/models/dtos/studentPublication.dto'
import { ApiError } from '@/shared/api/apiClient'

const path = '/api/student-profiles/me'

function isStatus(value: unknown) {
  return value === 'DRAFT' || value === 'VISIBLE' || value === 'SUSPENDED'
}

function readPreview(value: unknown): IPublicIdentityDto {
  if (!value || typeof value !== 'object') throw new Error('Invalid public identity')
  const { firstName, lastNameInitial, city, travelRadiusKm } = value as Record<string, unknown>
  if (
    typeof firstName !== 'string' ||
    !firstName.trim() ||
    typeof lastNameInitial !== 'string' ||
    !/^\p{L}$/u.test(lastNameInitial) ||
    typeof city !== 'string' ||
    !city.trim() ||
    typeof travelRadiusKm !== 'number' ||
    !Number.isInteger(travelRadiusKm) ||
    travelRadiusKm < 1 ||
    travelRadiusKm > maxTravelRadiusKm
  ) {
    throw new Error('Invalid public identity')
  }
  return { firstName, lastNameInitial, city, travelRadiusKm }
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
  const result: IStudentPublicationDto = {
    status: value.status as IStudentPublicationDto['status'],
    missing: value.missing,
  }
  if (result.status === 'DRAFT' && !result.missing.length && 'publicationPreview' in value) {
    result.publicationPreview = readPreview(value.publicationPreview)
  }
  return result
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
export async function publishStudentProfile(
  signal: AbortSignal,
  preview: IPublicIdentityDto,
): Promise<void> {
  await useAuthStore().authenticatedFetch(`${path}/publish`, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ publicIdentity: readPreview(preview) }),
  })
}

export async function unpublishStudentProfile(signal: AbortSignal): Promise<void> {
  await useAuthStore().authenticatedFetch(`${path}/unpublish`, { method: 'POST', signal })
}
