import type { ServicePricingTypeTypes } from '@/domains/services/models/dtos/servicePricing.dto'

const euro = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})
const euroWithCents = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })

export function amountText(cents: number) {
  return euro.format(cents / 100)
}

export function formatServicePrice(cents: number) {
  const formatter = cents % 100 ? euroWithCents : euro
  return formatter.format(cents / 100)
}

export function formatServiceAmount(cents: number, pricingType: ServicePricingTypeTypes) {
  const amount = formatServicePrice(cents)
  return pricingType === 'HOURLY' ? `${amount}/h` : amount
}
