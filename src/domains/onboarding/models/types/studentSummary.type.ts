import type { studentSteps } from '@/domains/onboarding/studentSteps'

export type SummaryStepTypes = Exclude<(typeof studentSteps)[number]['id'], 'summary'>

export interface IStudentSummaryRow {
  id: SummaryStepTypes
  label: string
  detail: string
  complete: boolean
}
