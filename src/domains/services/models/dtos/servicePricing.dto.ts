import type { IStudentServiceDto } from '@/domains/services/models/dtos/serviceSelection.dto'

export type ServicePricingTypeTypes = 'HOURLY' | 'FIXED'

export interface IServicePriceGuideDto {
  pricingType: ServicePricingTypeTypes
  baseCents: number
  ceilingCents?: number | null
  minCents: number
  maxCents: number
  area: string | null
  qualification: string | null
  details: string | null
}

export interface IServicePriceDto extends IStudentServiceDto {
  domainLabel: string
  eligible: boolean
  pricingType: ServicePricingTypeTypes | null
  priceCents: number | null
  guides: IServicePriceGuideDto[]
}

export interface IServicePriceUpdateDto {
  id: string
  pricingType: ServicePricingTypeTypes
  priceCents: number
}
