import type { InjectionKey, Ref } from 'vue'
import type { LocationQuery } from 'vue-router'
import { hasSavedSelection, loadServiceSelection } from '@/domains/services/api/serviceSelectionApi'
import { hasSavedEducation } from '@/domains/studies/api/studiesApi'

export const studentSteps = [
  {
    id: 'studies',
    title: 'Vos études',
    component: () => import('@/domains/studies/views/StudentStudies.vue'),
    hasSavedData: hasSavedEducation,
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
    title: 'Vos tarifs',
    component: () => import('@/domains/services/views/StudentPricing.vue'),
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
