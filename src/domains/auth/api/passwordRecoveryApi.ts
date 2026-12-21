import { apiFetch } from '@/shared/api/apiClient'
import type {
  IRecoveryRequestDto,
  IResetLinkDto,
  IResetPasswordDto,
  IResetAccountDto,
} from '@/domains/auth/models/dtos/passwordRecovery.dto'
import { isValidEmail } from '@/domains/auth/email'

export async function requestPasswordReset(input: IRecoveryRequestDto, signal: AbortSignal) {
  const response = await postRecovery('request', input, signal)
  if (response.status !== 202) throw new Error('Unexpected recovery response')
}

function postRecovery(
  action: 'request' | 'inspect' | 'confirm',
  input: IRecoveryRequestDto | IResetLinkDto | IResetPasswordDto,
  signal: AbortSignal,
) {
  return apiFetch('/api/auth/password-reset/' + action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    signal,
  })
}

export async function inspectResetLink(
  input: IResetLinkDto,
  signal: AbortSignal,
): Promise<IResetAccountDto> {
  const response = await postRecovery('inspect', input, signal)
  const data: unknown = await response.json()
  if (
    response.status !== 200 ||
    !data ||
    typeof data !== 'object' ||
    !('email' in data) ||
    typeof data.email !== 'string' ||
    !isValidEmail(data.email)
  )
    throw new Error('Invalid recovery account')
  return { email: data.email }
}

export async function confirmPasswordReset(input: IResetPasswordDto, signal: AbortSignal) {
  const response = await postRecovery('confirm', input, signal)
  if (response.status !== 204) throw new Error('Unexpected password reset response')
}
