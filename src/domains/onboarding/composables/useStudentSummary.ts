import { formatServiceAmount } from '@/domains/services/formatServiceAmount'
import { computed, inject, onScopeDispose, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  savedStepRecordsKey,
  stepDestination,
  isStudentReplay,
} from '@/domains/onboarding/studentSteps'
import type {
  IStudentSummaryRow,
  SummaryStepTypes,
} from '@/domains/onboarding/models/types/studentSummary.type'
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
    .join(' · ')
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
  ].join(' · ')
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

async function readSummary(
  signal: AbortSignal,
  educationId?: string,
): Promise<IStudentSummaryRow[]> {
  const [profile, city, studies, verification, selection, prices] = await Promise.all([
    loadStudentPresentation(signal),
    loadProfileCity(signal),
    listEducations(signal),
    draftData(loadStudentVerificationHistory(signal)),
    draftData(loadServiceSelection(signal)),
    draftData(loadServicePrices(signal)),
  ])
  const study =
    studies.find((item) => item.id === educationId) ??
    studies.find(isCompleteCurrentEducation) ??
    studies[0]
  const radius = profile.travelRadiusKm
  const submitted = !!verification?.currentStatus
  return [
    {
      id: 'identity',
      label: 'Identité',
      detail: [city, radius && 'se déplace jusqu’à ' + radius + ' km'].filter(Boolean).join(' · '),
      complete: Boolean(city?.trim() && radius && profile.description?.trim()),
    },
    {
      id: 'studies',
      label: 'Études',
      detail: [study?.title, study?.school].filter(Boolean).join(' · '),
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
      detail: formatPrices(prices ?? []),
      complete: hasSavedPrices(prices ?? []),
    },
  ]
}

export function useStudentSummary(onProgress: (rows: IStudentSummaryRow[]) => void) {
  const router = useRouter()
  const route = useRoute()
  const records = inject(savedStepRecordsKey)
  const rows = ref<IStudentSummaryRow[]>([])
  const state = ref<'loading' | 'ready' | 'error'>('loading')
  const complete = computed(
    () => state.value === 'ready' && rows.value.every((row) => row.complete),
  )
  const request = new AbortController()
  onScopeDispose(() => request.abort())

  async function load() {
    state.value = 'loading'
    try {
      const result = await readSummary(request.signal, records?.value.studies)
      if (request.signal.aborted) return
      rows.value = result
      onProgress(result)
      state.value = 'ready'
    } catch {
      if (!request.signal.aborted) state.value = 'error'
    }
  }

  function editDestination(id: SummaryStepTypes) {
    return {
      ...stepDestination(id),
      query: { returnTo: 'summary', ...(isStudentReplay(route.query) ? { recommencer: '1' } : {}) },
    }
  }

  function leave() {
    return router.replace({ name: 'student-dashboard' })
  }

  void load()
  return { rows, state, complete, load, editDestination, leave }
}
