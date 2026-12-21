import { computed, onScopeDispose, ref } from 'vue'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { useRouter } from 'vue-router'
import { loadStudentProgress } from '@/domains/onboarding/studentProgress'
import {
  firstStudentStepDestination,
  readEducationId,
  stepDestination,
  studentSteps,
} from '@/domains/onboarding/studentSteps'

export function useStudentResume() {
  const router = useRouter()
  const auth = useAuthStore()
  const fromAccount = router.currentRoute.value.query.entry === 'account'
  const stepIndex = ref(-1)
  const step = computed(() => studentSteps[stepIndex.value])
  const failed = ref(false)
  const request = new AbortController()
  onScopeDispose(() => request.abort())

  async function load() {
    failed.value = false
    try {
      const { rows, hasAnswers, needsEducationChoice } = await loadStudentProgress(
        request.signal,
        readEducationId(auth.user?.id, false),
        fromAccount ? 'account' : 'onboarding',
      )
      if (request.signal.aborted) return
      if (!hasAnswers) {
        await router.replace(firstStudentStepDestination())
        return
      }
      const next = rows.find((row) => !row.complete)
      if (!next) {
        await router.replace(
          fromAccount ? { name: 'student-dashboard' } : stepDestination('summary'),
        )
        return
      }
      const destination = next.id === 'verification' && needsEducationChoice ? 'studies' : next.id
      stepIndex.value = studentSteps.findIndex((item) => item.id === destination)
    } catch {
      if (!request.signal.aborted) failed.value = true
    }
  }

  function resume() {
    if (step.value) return router.replace(stepDestination(step.value.id))
  }

  void load()
  return { stepIndex, step, failed, load, resume }
}
