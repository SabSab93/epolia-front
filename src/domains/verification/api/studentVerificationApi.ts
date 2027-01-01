import { isEducationActions } from '@/domains/studies/api/studiesApi'
import { documentMessages } from '@/domains/verification/documentMessages'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import type {
  ICertificateCoverageDto,
  IStudentVerificationDto,
  IStudentVerificationHistoryDto,
  IStudentVerificationSubmissionDto,
} from '@/domains/verification/models/dtos/studentVerification.dto'

const path = '/api/student-verifications'
const unexpectedResponse = 'Réponse inattendue du service de vérification.'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

// The deposit date is formatted on screen: an unreadable one would break the page.
function isDateTime(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

function isVerificationStatus(value: unknown) {
  return value === 'PENDING' || value === 'APPROVED' || value === 'REJECTED'
}

function hasCertificateDates(value: Record<string, unknown>): boolean {
  return (
    isNullableString(value.validFrom) &&
    isNullableString(value.validUntil) &&
    isNullableString(value.reminderOn) &&
    isNullableString(value.renewalDeadline)
  )
}

function isVerification(value: unknown): value is IStudentVerificationDto {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    isVerificationStatus(value.status) &&
    (value.scanStatus === null ||
      value.scanStatus === 'CLEAN' ||
      value.scanStatus === 'DETECTED') &&
    isNullableString(value.rejectionReason) &&
    isNullableString(value.educationId) &&
    isNullableString(value.replacedOn) &&
    isDateTime(value.createdAt) &&
    isNullableString(value.reviewedAt) &&
    hasCertificateDates(value)
  )
}

function isCoverage(value: unknown): value is ICertificateCoverageDto {
  if (!isRecord(value) || typeof value.allowsPublicProfile !== 'boolean') return false
  const { validityStatus } = value
  return (
    (validityStatus === null ||
      validityStatus === 'NOT_YET_VALID' ||
      validityStatus === 'VALID' ||
      validityStatus === 'EXPIRING_SOON' ||
      validityStatus === 'GRACE_PERIOD' ||
      validityStatus === 'EXPIRED') &&
    hasCertificateDates(value)
  )
}

export async function loadStudentVerificationHistory(
  signal?: AbortSignal,
): Promise<IStudentVerificationHistoryDto> {
  const response = await useAuthStore().authenticatedFetch(`${path}/me`, { signal })
  const value: unknown = await response.json()
  if (
    !isRecord(value) ||
    (value.education !== undefined && !isEducationActions(value.education)) ||
    !isCoverage(value.coverage) ||
    !Array.isArray(value.history) ||
    !value.history.every(isVerification)
  ) {
    throw new Error(unexpectedResponse)
  }
  const currentStatus = value.history[0]?.status ?? null
  if (value.currentStatus !== currentStatus) throw new Error(unexpectedResponse)
  return {
    ...(value.education && { education: value.education }),
    currentStatus,
    coverage: value.coverage,
    // Older responses can carry an internal reason in both current and past decisions.
    history: value.history.map((request) =>
      request.scanStatus === 'DETECTED'
        ? { ...request, rejectionReason: documentMessages.rejected }
        : request,
    ),
  }
}

export async function prepareStudentVerification(activity: boolean, signal: AbortSignal) {
  const response = await useAuthStore().authenticatedFetch(`${path}/prepare`, {
    method: activity ? 'POST' : 'GET',
    signal,
  })
  const data: unknown = await response.json()
  if (isRecord(data)) {
    if (response.status === 200 && data.status === 'ready') return true
    if (response.status === 202 && data.status === 'starting') return false
  }
  throw new Error(unexpectedResponse)
}

export async function submitStudentVerification(
  file: File,
  { educationId, validFrom, validUntil }: IStudentVerificationSubmissionDto,
  signal?: AbortSignal,
): Promise<IStudentVerificationDto> {
  const parameters = new URLSearchParams({ educationId, validFrom, validUntil })
  const response = await useAuthStore().authenticatedFetch(`${path}?${parameters}`, {
    method: 'POST',
    headers: { 'Content-Type': file.type },
    body: file,
    signal,
  })
  const value: unknown = await response.json()
  if (!isVerification(value) || value.status !== 'PENDING' || value.scanStatus !== 'CLEAN') {
    throw new Error(unexpectedResponse)
  }
  return value
}
