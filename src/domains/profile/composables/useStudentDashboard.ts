import { computed, onScopeDispose, ref } from 'vue'
import CalendarIcon from '~icons/material-symbols/calendar-month-outline-rounded'
import PersonIcon from '~icons/material-symbols/person-outline-rounded'
import DocumentIcon from '~icons/material-symbols/description-outline-rounded'
import SchoolIcon from '~icons/material-symbols/school-rounded'
import SkillsIcon from '~icons/material-symbols/build-rounded'
import PriceIcon from '~icons/material-symbols/euro-symbol-rounded'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { studentSectionLink } from '@/domains/profile/studentSections'
import { loadAccountIdentity } from '@/domains/profile/api/accountIdentityApi'
import { hasSavedPrices, loadServicePrices } from '@/domains/services/api/servicePricingApi'
import {
  hasSavedSelection,
  loadServiceSelection,
  savedServiceChoices,
} from '@/domains/services/api/serviceSelectionApi'
import { formatServiceAmount } from '@/domains/services/formatServiceAmount'
import { listEducations } from '@/domains/studies/api/studiesApi'
import { isCompleteCurrentEducation } from '@/domains/studies/currentEducation'
import { useStudentVerificationHistory } from '@/domains/verification/composables/useStudentVerificationHistory'
import { ApiError } from '@/shared/api/apiClient'

async function readDetails(id: string, signal: AbortSignal) {
  const [identity, studies, selection, prices] = await Promise.all([
    loadAccountIdentity(id, signal),
    listEducations(signal),
    loadServiceSelection(signal).catch(beforeDraft),
    loadServicePrices(signal).catch(beforeDraft),
  ])
  return { identity, studies, selection, prices }
}

function beforeDraft(error: unknown) {
  if (
    error instanceof ApiError &&
    error.status === 404 &&
    error.code === 'STUDENT_PROFILE_NOT_FOUND'
  )
    return null
  throw error
}

export function useStudentDashboard(summary: () => boolean) {
  const auth = useAuthStore()
  const history = useStudentVerificationHistory()
  const eligibleForPublication = ref(false)
  // Coverage can remain valid during renewal, even with a pending request.
  const showActivity = computed(
    () => !summary() && eligibleForPublication.value && history.allowsPublicProfile.value,
  )
  const details = ref<Awaited<ReturnType<typeof readDetails>>>()
  const pending = ref(false)
  const failed = ref(false)
  let request: AbortController | undefined
  onScopeDispose(() => request?.abort())

  async function load() {
    const id = auth.user?.id
    if (!id) return
    request?.abort()
    request = new AbortController()
    const { signal } = request
    details.value = undefined
    pending.value = true
    failed.value = false
    try {
      const data = await readDetails(id, signal)
      if (!signal.aborted) details.value = data
    } catch {
      if (!signal.aborted) failed.value = true
    } finally {
      if (!signal.aborted) pending.value = false
    }
  }
  void load()

  const firstName = computed(() => details.value?.identity?.firstName)
  const lastInitial = computed(() => Array.from(details.value?.identity?.lastName ?? '')[0])
  const initials = computed(() =>
    ((Array.from(firstName.value ?? '')[0] ?? '') + (lastInitial.value ?? '')).toUpperCase(),
  )
  const shortName = computed(() =>
    lastInitial.value ? firstName.value + ' ' + lastInitial.value + '.' : firstName.value,
  )
  const linkedEducation = computed(() =>
    details.value?.studies.find((item) => item.id === history.verification.value?.educationId),
  )
  const verifiedEducation = computed(
    () =>
      !!linkedEducation.value &&
      history.verification.value?.status === 'APPROVED' &&
      history.allowsPublicProfile.value,
  )
  const verificationLabel = computed(() => {
    const status = history.verification.value?.status
    if (status === 'PENDING') return 'En cours de vérification'
    if (status === 'REJECTED') return 'Refusé'
    if (status !== 'APPROVED') return ''
    if (history.renewalLabel.value) return history.renewalLabel.value
    if (history.futureStart.value) return 'Valide à partir du ' + history.futureStart.value
    return verifiedEducation.value && history.validUntil.value
      ? 'Valide jusqu’au ' + history.validUntil.value
      : 'Accepté'
  })
  const displayedEducation = computed(() => {
    const studies = details.value?.studies ?? []
    const current = studies.filter(isCompleteCurrentEducation)
    return linkedEducation.value ?? (current.length === 1 ? current[0] : undefined)
  })
  const education = computed(() => {
    const study = displayedEducation.value
    return [study?.title, study?.school].filter(Boolean).join(', ')
  })
  const services = computed(() => {
    const selection = details.value?.selection
    return selection
      ? savedServiceChoices(selection)
          .map((item) => item.label)
          .join(', ')
      : ''
  })
  const rates = computed(() =>
    [
      ...new Set(
        (details.value?.prices ?? []).flatMap((price) => {
          if (!price.eligible || !price.priceCents || !price.pricingType) return []
          return [
            formatServiceAmount(price.priceCents, price.pricingType) +
              (price.pricingType === 'FIXED' ? ' forfait' : ''),
          ]
        }),
      ),
    ].join(', '),
  )

  const link = (name: string) => studentSectionLink(name, summary())
  const links = computed(() => [
    {
      label: 'Informations personnelles',
      to: link('student-edit-identity'),
      icon: PersonIcon,
      detail: details.value?.identity?.city || shortName.value,
    },
    {
      label: 'Études',
      to: {
        ...link('student-edit-studies'),
        params: { educationId: displayedEducation.value?.id },
      },
      icon: SchoolIcon,
      detail: education.value,
    },
    {
      label: 'Justificatif étudiant',
      to: link(history.hasSubmitted.value ? 'student-verification-status' : 'student-deposit'),
      icon: DocumentIcon,
      verification: true,
      detail:
        !history.loading.value && !history.error.value && !history.verification.value
          ? history.education.value?.changing
            ? 'À compléter'
            : 'Déposer mon justificatif'
          : '',
    },
    {
      label: 'Compétences et services',
      to: link('student-edit-services'),
      icon: SkillsIcon,
      detail: services.value,
    },
    {
      label: 'Tarifs',
      to: link('student-edit-pricing'),
      icon: PriceIcon,
      detail: rates.value,
    },
    {
      label: 'Mes disponibilités',
      to: link('student-availabilities'),
      icon: CalendarIcon,
      detail: '',
    },
  ])
  // A submitted document completes onboarding even while its decision is pending.
  // The publication endpoint alone cannot tell whether every service has a price.
  const needsResume = computed(() => {
    if (!history.loading.value && !history.error.value && !history.hasSubmitted.value) return true
    const data = details.value
    return (
      !!data &&
      (!data.studies.some(isCompleteCurrentEducation) ||
        !data.selection ||
        !hasSavedSelection(data.selection) ||
        !hasSavedPrices(data.prices ?? []))
    )
  })
  return {
    ...history,
    firstName,
    shortName,
    initials,
    education,
    verifiedEducation,
    verificationLabel,
    links,
    needsResume,
    eligibleForPublication,
    showActivity,
    pending,
    failed,
    load,
  }
}
