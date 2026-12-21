import { draftHeaders } from '@/domains/onboarding/studentDraftRequest'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import {
  maxTravelRadiusKm,
  type IStudentPresentationDto,
} from '@/domains/profile/models/dtos/studentPresentation.dto'
import { ApiError } from '@/shared/api/apiClient'

const path = '/api/student-profiles/me'

function presentation(value: unknown): IStudentPresentationDto {
  if (
    !value ||
    typeof value !== 'object' ||
    !('description' in value) ||
    !(value.description === null || typeof value.description === 'string') ||
    !('travelRadiusKm' in value) ||
    !(
      value.travelRadiusKm === null ||
      (typeof value.travelRadiusKm === 'number' &&
        Number.isInteger(value.travelRadiusKm) &&
        value.travelRadiusKm > 0 &&
        value.travelRadiusKm <= maxTravelRadiusKm)
    )
  ) {
    throw new Error('Invalid student profile')
  }
  return { description: value.description, travelRadiusKm: value.travelRadiusKm }
}

// Identity is the first step: the private student profile may not exist yet.
function missingProfile(error: unknown) {
  return (
    error instanceof ApiError && error.status === 404 && error.code === 'STUDENT_PROFILE_NOT_FOUND'
  )
}

export async function loadStudentPresentation(signal: AbortSignal): Promise<
  IStudentPresentationDto & {
    isDraft: boolean
    requiresCitySelection?: boolean
    hasPastAvailability?: boolean
  }
> {
  try {
    const response = await useAuthStore().authenticatedFetch(path, { signal })
    const data: unknown = await response.json()
    const isDraft =
      !!data && typeof data === 'object' && 'status' in data && data.status === 'DRAFT'
    const requiresCitySelection =
      isDraft &&
      'missing' in data &&
      Array.isArray(data.missing) &&
      data.missing.includes('citySelection')
    const hasPastAvailability =
      !!data &&
      typeof data === 'object' &&
      'hasPastAvailability' in data &&
      data.hasPastAvailability === true
    return {
      ...presentation(data),
      isDraft,
      ...(hasPastAvailability && { hasPastAvailability }),
      ...(requiresCitySelection && { requiresCitySelection }),
    }
  } catch (error) {
    if (missingProfile(error)) return { description: null, travelRadiusKm: null, isDraft: true }
    throw error
  }
}

export async function saveStudentPresentation(
  { description, travelRadiusKm }: IStudentPresentationDto,
  signal: AbortSignal,
  automatic = false,
): Promise<IStudentPresentationDto> {
  const auth = useAuthStore()
  const text = description?.trim() || null
  const options = {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ description: text, travelRadiusKm }),
    signal,
  }
  async function update() {
    const response = await auth.authenticatedFetch(path, {
      ...options,
      headers: { ...options.headers, ...draftHeaders(automatic) },
      method: 'PATCH',
    })
    return presentation(await response.json())
  }
  let saved: IStudentPresentationDto
  try {
    saved = await update()
  } catch (error) {
    if (!missingProfile(error)) throw error
    // The creation endpoint only accepts the description. Set the radius on the new draft.
    const response = await auth.authenticatedFetch('/api/student-profiles', {
      ...options,
      method: 'POST',
      body: JSON.stringify({ description: text }),
    })
    saved = presentation(await response.json())
    if (travelRadiusKm !== null) saved = await update()
  }
  if (saved.travelRadiusKm !== travelRadiusKm || saved.description !== text) {
    throw new Error('Student profile changes were not saved')
  }
  return saved
}
