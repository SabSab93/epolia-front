import { useAuthStore } from '@/domains/auth/stores/authStore'
import type { IStudentPresentationDto } from '@/domains/profile/models/dtos/studentPresentation.dto'
import { ApiError } from '@/shared/api/apiClient'

const path = '/api/student-profiles/me'

function presentation(value: unknown): IStudentPresentationDto {
  if (
    !value ||
    typeof value !== 'object' ||
    !('description' in value) ||
    !(value.description === null || typeof value.description === 'string')
  ) {
    throw new Error('Profil étudiant inattendu.')
  }
  return { description: value.description }
}

// Identity is the first step: the private student profile may not exist yet.
function missingProfile(error: unknown) {
  return (
    error instanceof ApiError && error.status === 404 && error.code === 'STUDENT_PROFILE_NOT_FOUND'
  )
}

export async function loadStudentPresentation(
  signal: AbortSignal,
): Promise<IStudentPresentationDto> {
  try {
    const response = await useAuthStore().authenticatedFetch(path, { signal })
    return presentation(await response.json())
  } catch (error) {
    if (missingProfile(error)) return { description: null }
    throw error
  }
}

// Only sends the description: the profile status stays a draft.
export async function saveStudentPresentation(
  description: string,
  signal: AbortSignal,
): Promise<IStudentPresentationDto> {
  const auth = useAuthStore()
  const options = {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ description: description.trim() || null }),
    signal,
  }
  try {
    return presentation(
      await (await auth.authenticatedFetch(path, { ...options, method: 'PATCH' })).json(),
    )
  } catch (error) {
    if (!missingProfile(error)) throw error
  }
  const response = await auth.authenticatedFetch('/api/student-profiles', {
    ...options,
    method: 'POST',
  })
  return presentation(await response.json())
}
