import { maxTravelRadiusKm } from '@/domains/profile/models/dtos/studentPresentation.dto'
import type { IPublicIdentityDto } from '@/domains/profile/models/dtos/studentPublication.dto'

export function readPublicIdentity(value: unknown): IPublicIdentityDto {
  if (!value || typeof value !== 'object') throw new Error('Invalid public identity')
  const { firstName, lastNameInitial, city, travelRadiusKm } = value as Record<string, unknown>
  if (
    typeof firstName !== 'string' ||
    !firstName.trim() ||
    typeof lastNameInitial !== 'string' ||
    !/^\p{L}$/u.test(lastNameInitial) ||
    typeof city !== 'string' ||
    !city.trim() ||
    typeof travelRadiusKm !== 'number' ||
    !Number.isInteger(travelRadiusKm) ||
    travelRadiusKm < 1 ||
    travelRadiusKm > maxTravelRadiusKm
  ) {
    throw new Error('Invalid public identity')
  }
  return { firstName, lastNameInitial, city, travelRadiusKm }
}
