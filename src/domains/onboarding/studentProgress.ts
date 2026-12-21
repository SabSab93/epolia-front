import { loadFilledWeeks } from '@/domains/availability/api/studentAvailabilitiesApi'
import { formatServiceAmount } from '@/domains/services/formatServiceAmount'
import type { IStudentSummaryRow } from '@/domains/onboarding/models/types/studentSummary.type'
import { loadProfileCity } from '@/domains/profile/api/profileCityApi'
import { loadStudentPresentation } from '@/domains/profile/api/studentPresentationApi'
import { hasSavedPrices, loadServicePrices } from '@/domains/services/api/servicePricingApi'
import {
  hasSavedSelection,
  loadServiceSelection,
  savedServiceChoices,
} from '@/domains/services/api/serviceSelectionApi'
import type { IServicePriceDto } from '@/domains/services/models/dtos/servicePricing.dto'
import type { IServiceSelectionDto } from '@/domains/services/models/dtos/serviceSelection.dto'
import { listEducations } from '@/domains/studies/api/studiesApi'
import { isCompleteCurrentEducation } from '@/domains/studies/currentEducation'
import { loadStudentVerificationHistory } from '@/domains/verification/api/studentVerificationApi'
import { ApiError } from '@/shared/api/apiClient'

function formatPrices(prices: IServicePriceDto[]) {
  return prices
    .flatMap(({ eligible, label, priceCents, pricingType }) => {
      if (!eligible || priceCents === null || !pricingType) return []
      const amount = formatServiceAmount(priceCents, pricingType)
      return [label + ' ' + amount + (pricingType === 'FIXED' ? ' forfait' : '')]
    })
    .join(', ')
}

function formatWeeks(weeks: number) {
  if (!weeks) return ''
  return weeks === 1 ? '1 semaine renseignée' : weeks + ' semaines renseignées'
}

function formatServices(selection: IServiceSelectionDto) {
  const choices = savedServiceChoices(selection)
  const domains = selection.domains.filter((domain) =>
    choices.some((choice) => choice.domainId === domain.id),
  )
  const count = choices.length
  if (!count) return ''
  return [
    ...domains.map((domain) => 'Domaine ' + domain.label),
    count + (count === 1 ? ' prestation' : ' prestations'),
  ].join(', ')
}

// The first visit may precede the creation of a student draft. Other errors
// must stay distinguishable from an incomplete step.
async function draftData<T>(request: Promise<T>) {
  try {
    return await request
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === 404 &&
      error.code === 'STUDENT_PROFILE_NOT_FOUND'
    )
      return null
    throw error
  }
}

export async function loadStudentProgress(
  signal: AbortSignal,
  educationId?: string,
  entry: 'account' | 'onboarding' = 'onboarding',
) {
  const [profile, city, studies, verification, selection, prices, weeks] = await Promise.all([
    loadStudentPresentation(signal),
    loadProfileCity(signal),
    listEducations(signal),
    draftData(loadStudentVerificationHistory(signal)),
    draftData(loadServiceSelection(signal)),
    draftData(loadServicePrices(signal)),
    draftData(loadFilledWeeks(signal)),
  ])
  const study =
    studies.find((item) => item.id === educationId) ??
    studies.find(isCompleteCurrentEducation) ??
    studies[0]
  const radius = profile.travelRadiusKm
  // An expired slot must not send a returning student through onboarding again.
  const hasAvailability = !!weeks || (entry === 'account' && profile.hasPastAvailability === true)
  const submitted = !!verification?.currentStatus || !!verification?.education?.changing
  const rows: IStudentSummaryRow[] = [
    {
      id: 'identity',
      label: 'Identité',
      detail: [
        !profile.requiresCitySelection && city,
        radius && 'se déplace jusqu’à ' + radius + '\u00a0km',
      ]
        .filter(Boolean)
        .join(', '),
      complete: Boolean(
        !profile.requiresCitySelection && city?.trim() && radius && profile.description?.trim(),
      ),
    },
    {
      id: 'studies',
      label: 'Études',
      detail: [study?.title, study?.school].filter(Boolean).join(', '),
      complete: !!study && isCompleteCurrentEducation(study),
    },
    {
      id: 'verification',
      label: 'Justificatif',
      detail: submitted ? 'Envoyé' : '',
      complete: submitted,
    },
    {
      id: 'services',
      label: 'Compétences',
      detail: selection ? formatServices(selection) : '',
      complete: !!selection && hasSavedSelection(selection),
    },
    {
      id: 'pricing',
      label: 'Tarifs et disponibilités',
      detail: [formatPrices(prices ?? []), formatWeeks(weeks ?? 0)].filter(Boolean).join(', '),
      complete: hasSavedPrices(prices ?? []) && hasAvailability,
    },
  ]
  return {
    rows,
    needsEducationChoice: studies.length > 1 && !studies.some((study) => study.id === educationId),
    hasAnswers: !!profile.description?.trim() || rows.some((row) => row.detail !== ''),
  }
}
