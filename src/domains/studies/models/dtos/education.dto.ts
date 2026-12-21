import type { ServicePricingTypeTypes } from '@/domains/services/models/dtos/servicePricing.dto'
import type { EducationSourceTypes } from '@/domains/studies/models/types/educationSource.type'

export interface ICampusDto {
  id: string
  label: string
  city: string
  address: string | null
}

export interface IOfferDto {
  id: string
  campusId: string
  campusLabel: string
  label: string
  level: string | null
  detail: string | null
  studyFieldId: string | null
}

export interface IEducationDto {
  editLock?: 'PENDING' | 'VERIFIED' | null
  studyField?: { id: string; label: string } | null
  id: string
  title: string
  schoolAddress?: string | null
  school: string | null
  level: string | null
  startDate: string | null
  endDate: string | null
  studyFieldId: string | null
  catalogOfferId: string | null
  catalogCampusId: string | null
  source: EducationSourceTypes
}

export interface IEducationInputDto {
  catalogOfferId?: string | null
  title?: string
  schoolAddress?: string | null
  school?: string | null
  level?: string | null
  startDate?: string | null
  endDate?: string | null
}

export interface IEducationServiceDto {
  serviceReference: number
  label: string
  compatible: boolean
  pricingType: ServicePricingTypeTypes | null
  priceCents: number | null
}

export interface IEducationChangeDto {
  id: string
  title: string
  school: string | null
  services: IEducationServiceDto[]
}

export interface IEducationActionsDto extends IEducationDto, IEducationChangeDto {
  activeId: string
  changing: boolean
  changed: boolean
  canChange: boolean
  canRenew: boolean
}
