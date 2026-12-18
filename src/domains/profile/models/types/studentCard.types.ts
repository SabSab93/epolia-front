import type { IStudentResultDto } from '@/domains/profile/models/dtos/studentDirectory.dto'
import type { IPublicIdentityDto } from '@/domains/profile/models/dtos/studentPublication.dto'

export interface IStudentCard extends Pick<IStudentResultDto, 'services' | 'education'> {
  publicIdentity: Omit<IPublicIdentityDto, 'travelRadiusKm'> & { travelRadiusKm?: number }
  photoUrl?: string
  verified?: boolean
  reviews?: { average: number; count: number }
  availability?: string
}
