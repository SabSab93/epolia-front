import { apiFetch } from '@/shared/api/apiClient'
import type { IRecoveryRequestDto } from '@/domains/auth/models/dtos/passwordRecovery.dto'

export async function requestPasswordReset(input: IRecoveryRequestDto, signal: AbortSignal) {
  const response = await apiFetch('/api/auth/password-reset/request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    signal,
  })
  if (response.status !== 202) throw new Error('Unexpected recovery response')
}
