import type { InjectionKey, Ref } from 'vue'
import type { LocationQuery } from 'vue-router'
import { loadFilledWeeks } from '@/domains/availability/api/studentAvailabilitiesApi'
import { loadStudentPresentation } from '@/domains/profile/api/studentPresentationApi'
import { loadProfileCity } from '@/domains/profile/api/profileCityApi'
import { hasSavedPrices, loadServicePrices } from '@/domains/services/api/servicePricingApi'
import { hasSavedSelection, loadServiceSelection } from '@/domains/services/api/serviceSelectionApi'
import { hasSavedEducation } from '@/domains/studies/api/studiesApi'
import { loadStudentVerificationHistory } from '@/domains/verification/api/studentVerificationApi'

export const studentSteps = [
  {
    id: 'identity',
    label: 'Identité',
    title: 'Présentez-vous',
    component: () => import('@/domains/profile/views/StudentIdentity.vue'),
    async hasSavedData(signal: AbortSignal) {
      const [profile, city] = await Promise.all([
        loadStudentPresentation(signal),
        loadProfileCity(signal),
      ])
      return Boolean(
        !profile.requiresCitySelection &&
        profile.description?.trim() &&
        city?.trim() &&
        profile.travelRadiusKm,
      )
    },
  },
  {
    id: 'studies',
    label: 'Études',
    title: 'Vos études',
    component: () => import('@/domains/studies/views/StudentStudies.vue'),
    hasSavedData: hasSavedEducation,
  },
  {
    id: 'verification',
    label: 'Justificatif',
    title: "Votre justificatif d'étudiant",
    component: () => import('@/domains/verification/views/StudentVerificationStep.vue'),
    hasSavedData: async (signal: AbortSignal) => {
      const result = await loadStudentVerificationHistory(signal)
      return !!result.currentStatus || !!result.education?.changing
    },
  },
  {
    id: 'services',
    label: 'Compétences',
    title: 'Que proposez-vous ?',
    component: () => import('@/domains/services/views/StudentServices.vue'),
    hasSavedData: async (signal: AbortSignal) =>
      hasSavedSelection(await loadServiceSelection(signal)),
  },
  {
    id: 'pricing',
    label: 'Tarifs et disponibilités',
    title: 'Tarif et disponibilités',
    component: () => import('@/domains/services/views/StudentPricing.vue'),
    async hasSavedData(signal: AbortSignal) {
      const [prices, weeks] = await Promise.all([
        loadServicePrices(signal),
        loadFilledWeeks(signal),
      ])
      return hasSavedPrices(prices) && weeks > 0
    },
  },
  {
    id: 'summary',
    label: 'Récapitulatif',
    title: 'Vérifiez votre profil',
    component: () => import('@/domains/onboarding/views/StudentSummary.vue'),
  },
] as const

export function stepDestination(id: string) {
  return { name: 'student-' + id }
}

export function firstStudentStepDestination() {
  return stepDestination(studentSteps[0].id)
}

export function isStudentReplay(query: LocationQuery) {
  return import.meta.env.DEV && query.recommencer === '1'
}

export function educationKey(owner: string, replay: boolean) {
  return 'epolia:active-education:' + JSON.stringify([owner, replay])
}

export function readEducationId(owner: string | undefined, replay: boolean) {
  try {
    return owner ? (sessionStorage.getItem(educationKey(owner, replay)) ?? undefined) : undefined
  } catch {
    return undefined
  }
}

export const savedStepRecordsKey: InjectionKey<Readonly<Ref<Record<string, string | undefined>>>> =
  Symbol('savedStepRecords')
