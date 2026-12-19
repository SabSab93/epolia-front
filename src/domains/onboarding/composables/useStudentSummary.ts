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
import { loadStudentProgress } from '@/domains/onboarding/studentProgress'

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
      const { rows: result } = await loadStudentProgress(request.signal, records?.value.studies)
      if (request.signal.aborted) return
      rows.value = result
      state.value = 'ready'
      onProgress(result)
    } catch {
      if (!request.signal.aborted) state.value = 'error'
    }
  }

  function editDestination(id: SummaryStepTypes) {
    return {
      ...stepDestination(id),
      state: { fromStudentSummary: true },
      query: { returnTo: 'summary', ...(isStudentReplay(route.query) ? { recommencer: '1' } : {}) },
    }
  }

  function leave() {
    return router.replace({ name: 'student-dashboard' })
  }

  void load()
  return { rows, state, complete, load, editDestination, leave }
}
