import { useAuthStore } from '@/domains/auth/stores/authStore'
import type { IStudentPresentationDto } from '@/domains/profile/models/dtos/studentPresentation.dto'

const path = '/api/student-profiles/me'

function nullableText(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

function presentation(value: unknown): IStudentPresentationDto {
  if (
    !value ||
    typeof value !== 'object' ||
    !('title' in value) ||
    !('description' in value) ||
    !nullableText(value.title) ||
    !nullableText(value.description)
  ) {
    throw new Error('Profil étudiant inattendu.')
  }
  return { title: value.title, description: value.description }
}

export async function loadStudentPresentation(
  signal: AbortSignal,
): Promise<IStudentPresentationDto> {
  const response = await useAuthStore().authenticatedFetch(path, { signal })
  return presentation(await response.json())
}

// Never sends `status`: the profile stays a draft.
export async function saveStudentPresentation(
  input: { title: string; description: string },
  signal: AbortSignal,
): Promise<IStudentPresentationDto> {
  const response = await useAuthStore().authenticatedFetch(path, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: input.title.trim(),
      description: input.description.trim() || null,
    }),
    signal,
  })
  return presentation(await response.json())
}
