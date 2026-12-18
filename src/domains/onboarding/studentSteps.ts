import type { InjectionKey, Ref } from 'vue'
import type { LocationQuery } from 'vue-router'
import { loadStudentPresentation } from '@/domains/profile/api/studentPresentationApi'
import { loadProfileCity } from '@/domains/profile/api/profileCityApi'
import { hasSavedPrices, loadServicePrices } from '@/domains/services/api/servicePricingApi'
import { hasSavedSelection, loadServiceSelection } from '@/domains/services/api/serviceSelectionApi'
import { hasSavedEducation } from '@/domains/studies/api/studiesApi'
import { loadStudentVerificationHistory } from '@/domains/verification/api/studentVerificationApi'

export const studentSteps = [
  {
    id: 'identity',
    title: 'Présentez-vous',
    component: () => import('@/domains/profile/views/StudentIdentity.vue'),
    async hasSavedData(signal: AbortSignal) {
      const [profile, city] = await Promise.all([
        loadStudentPresentation(signal),
        loadProfileCity(signal),
      ])
      return Boolean(profile.description?.trim() && city?.trim() && profile.travelRadiusKm)
    },
  },
  {
    id: 'studies',
    title: 'Vos études',
    component: () => import('@/domains/studies/views/StudentStudies.vue'),
    hasSavedData: hasSavedEducation,
  },
  {
    id: 'verification',
    title: "Votre justificatif d'étudiant",
    component: () => import('@/domains/verification/views/StudentVerificationStep.vue'),
    hasSavedData: async (signal: AbortSignal) =>
      (await loadStudentVerificationHistory(signal)).currentStatus !== null,
  },
  {
    id: 'services',
    title: 'Que proposez-vous ?',
    component: () => import('@/domains/services/views/StudentServices.vue'),
    hasSavedData: async (signal: AbortSignal) =>
      hasSavedSelection(await loadServiceSelection(signal)),
  },
  {
    id: 'pricing',
    title: 'Tarif et disponibilités',
    component: () => import('@/domains/services/views/StudentPricing.vue'),
    hasSavedData: async (signal: AbortSignal) => hasSavedPrices(await loadServicePrices(signal)),
  },
  {
    id: 'summary',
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

export const savedStepRecordsKey: InjectionKey<Readonly<Ref<Record<string, string | undefined>>>> =
  Symbol('savedStepRecords')
