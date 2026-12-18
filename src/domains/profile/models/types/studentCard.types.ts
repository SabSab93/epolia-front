import type { IPublicServiceDto } from '@/domains/profile/models/dtos/studentDirectory.dto'
import type { IPublicIdentityDto } from '@/domains/profile/models/dtos/studentPublication.dto'

// Presentation only. The directory API still supplies only published identity and services.
export interface IStudentCard {
  publicIdentity: Omit<IPublicIdentityDto, 'travelRadiusKm'> & { travelRadiusKm?: number }
  services: IPublicServiceDto[]
  photoUrl?: string
  verified?: boolean
  reviews?: { average: number; count: number }
  education?: string
  availability?: string
}
