import { ApiError } from '@/shared/api/apiClient'

// The server checks this precondition while holding the publication lock.
export function draftHeaders(automatic: boolean): Record<string, string> {
  return automatic ? { 'If-Student-Draft': 'true' } : {}
}

export function isDraftConflict(error: unknown) {
  return (
    error instanceof ApiError && error.status === 409 && error.code === 'STUDENT_PROFILE_NOT_DRAFT'
  )
}
