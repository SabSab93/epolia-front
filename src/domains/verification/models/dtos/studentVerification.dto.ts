import type { IEducationActionsDto } from '@/domains/studies/models/dtos/education.dto'

export type StudentVerificationStatusTypes = 'PENDING' | 'APPROVED' | 'REJECTED'
export type CertificateValidityStatusTypes =
  'NOT_YET_VALID' | 'VALID' | 'EXPIRING_SOON' | 'GRACE_PERIOD' | 'EXPIRED'

interface ICertificateDatesDto {
  validFrom: string | null
  validUntil: string | null
  reminderOn: string | null
  renewalDeadline: string | null
}

export interface IStudentVerificationDto extends ICertificateDatesDto {
  id: string
  status: StudentVerificationStatusTypes
  scanStatus: 'CLEAN' | 'DETECTED' | null
  rejectionReason: string | null
  educationId: string | null
  replacedOn: string | null
  createdAt: string
  reviewedAt: string | null
}

export interface ICertificateCoverageDto extends ICertificateDatesDto {
  validityStatus: CertificateValidityStatusTypes | null
  allowsPublicProfile: boolean
}

export interface IStudentVerificationHistoryDto {
  education?: IEducationActionsDto
  currentStatus: StudentVerificationStatusTypes | null
  coverage: ICertificateCoverageDto
  history: IStudentVerificationDto[]
}

export interface IStudentVerificationSubmissionDto {
  educationId: string
  validFrom: string
  validUntil: string
}
