import { useAuthStore } from '@/domains/auth/stores/authStore'
import type { IServiceSpecialtySuggestionInputDto } from '@/domains/services/models/dtos/serviceSpecialtySuggestion.dto'

export async function sendSpecialtySuggestion(
  input: IServiceSpecialtySuggestionInputDto,
  signal: AbortSignal,
): Promise<void> {
  const response = await useAuthStore().authenticatedFetch('/api/student-specialty-suggestions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      domainId: input.domainId,
      name: input.name,
      description: input.description,
    }),
    signal,
  })
  const result: unknown = await response.json()
  if (
    response.status !== 201 ||
    !result ||
    typeof result !== 'object' ||
    !('status' in result) ||
    result.status !== 'PENDING' ||
    !('domainId' in result) ||
    result.domainId !== input.domainId ||
    !('id' in result) ||
    typeof result.id !== 'string' ||
    !result.id
  ) {
    throw new Error('Confirmation de demande inattendue.')
  }
}
