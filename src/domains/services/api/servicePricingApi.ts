import { draftHeaders } from '@/domains/onboarding/studentDraftRequest'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import type {
  IServicePriceDto,
  IServicePriceGuideDto,
  IServicePriceUpdateDto,
  ServicePricingTypeTypes,
} from '@/domains/services/models/dtos/servicePricing.dto'

const path = '/api/student-service-prices/me'

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object'
}

function pricingType(value: unknown): value is ServicePricingTypeTypes {
  return value === 'HOURLY' || value === 'FIXED'
}

function cents(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

function textOrNull(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

function priceGuide(value: unknown): value is IServicePriceGuideDto {
  return (
    object(value) &&
    pricingType(value.pricingType) &&
    cents(value.baseCents) &&
    (value.ceilingCents === undefined ||
      value.ceilingCents === null ||
      (cents(value.ceilingCents) && value.ceilingCents === value.maxCents)) &&
    cents(value.minCents) &&
    cents(value.maxCents) &&
    value.minCents <= value.maxCents &&
    textOrNull(value.area) &&
    textOrNull(value.qualification) &&
    textOrNull(value.details)
  )
}

function price(value: unknown): value is IServicePriceDto {
  return (
    object(value) &&
    typeof value.id === 'string' &&
    typeof value.label === 'string' &&
    typeof value.domainId === 'string' &&
    typeof value.domainLabel === 'string' &&
    typeof value.eligible === 'boolean' &&
    ((value.pricingType === null && value.priceCents === null) ||
      (pricingType(value.pricingType) && cents(value.priceCents))) &&
    Array.isArray(value.guides) &&
    value.guides.every(priceGuide)
  )
}

async function responsePrices(response: Response): Promise<IServicePriceDto[]> {
  const rows: unknown = await response.json()
  if (
    Array.isArray(rows) &&
    rows.every(price) &&
    new Set(rows.map((row) => row.id)).size === rows.length
  )
    return rows
  throw new Error('Tarifs étudiants inattendus.')
}

export async function loadServicePrices(signal: AbortSignal) {
  return responsePrices(await useAuthStore().authenticatedFetch(path, { signal }))
}

export function hasSavedPrices(items: IServicePriceDto[]) {
  const editable = items.filter((item) => item.eligible && item.guides.length)
  return editable.length > 0 && editable.every((item) => item.priceCents !== null)
}

export async function saveServicePrices(
  prices: IServicePriceUpdateDto[],
  signal: AbortSignal,
  automatic = false,
) {
  const response = await useAuthStore().authenticatedFetch(path, {
    method: 'PUT',
    headers: { ...draftHeaders(automatic), 'Content-Type': 'application/json' },
    body: JSON.stringify({ prices }),
    signal,
  })
  const saved = await responsePrices(response)
  if (
    !prices.every((change) =>
      saved.some(
        (row) =>
          row.id === change.id &&
          row.pricingType === change.pricingType &&
          row.priceCents === change.priceCents,
      ),
    )
  ) {
    throw new Error('Les tarifs enregistrés ne correspondent pas aux montants envoyés.')
  }
  return saved
}
