import type {
  ICandidateDto,
  IServiceCatalogueEntryDto,
} from '@/domains/services/models/dtos/catalogue.dto'
import { apiFetch } from '@/shared/api/apiClient'

const cataloguePath = '/api/education-catalog'
const invalid = () => new Error('Réponse inattendue du service des études.')

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object'
}

function isCandidate(value: unknown): value is ICandidateDto {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.label === 'string' &&
    typeof value.description === 'string'
  )
}

function isCatalogueEntry(value: unknown): value is IServiceCatalogueEntryDto {
  return isCandidate(value) && 'family' in value && typeof value.family === 'string'
}

function readList<T>(value: unknown, check: (item: unknown) => item is T): T[] {
  if (!Array.isArray(value) || !value.every(check)) throw invalid()
  return value
}

export async function getOfferCandidates(offerId: string, signal?: AbortSignal) {
  const response = await apiFetch(
    cataloguePath + '/offers/' + encodeURIComponent(offerId) + '/candidates',
    { signal },
  )
  const value: unknown = await response.json()
  if (!isRecord(value) || value.offerId !== offerId) throw invalid()
  return readList(value.candidates, isCandidate)
}

export async function getServiceCatalogue(signal: AbortSignal) {
  const response = await apiFetch(cataloguePath + '/candidates', { signal })
  return readList(await response.json(), isCatalogueEntry)
}
