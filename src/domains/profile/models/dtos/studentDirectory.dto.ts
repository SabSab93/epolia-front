import type { IPublicIdentityDto } from '@/domains/profile/models/dtos/studentPublication.dto'
import type { ServicePricingTypeTypes } from '@/domains/services/models/dtos/servicePricing.dto'

export interface IPublicServiceDto {
  id: string
  label: string
  pricingType: ServicePricingTypeTypes
  priceCents: number
}

export interface ICityCenterDto {
  longitude: number
  latitude: number
}

export interface IStudentResultDto {
  cityCenter?: ICityCenterDto
  userId: string
  publicIdentity: IPublicIdentityDto
  education?: string
  services: IPublicServiceDto[]
}

export interface IStudentPageDto {
  items: IStudentResultDto[]
  nextCursor: string | null
}

export interface IPublicStudentDto {
  userId: string
  publicIdentity: IPublicIdentityDto | null
  services: IPublicServiceDto[]
  description: string
}
