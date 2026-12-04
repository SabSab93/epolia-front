import { computed, inject, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { savedStepRecordsKey } from '@/domains/onboarding/studentSteps'
import { listEducations } from '@/domains/studies/api/studiesApi'
import { useStudentVerificationHistory } from '@/domains/verification/composables/useStudentVerificationHistory'

export function useStudentVerificationStep(onRestored: (saved: boolean) => void) {
  const router = useRouter()
  const savedSteps = inject(savedStepRecordsKey)
  const { verification, loading, error, reload } = useStudentVerificationHistory()
  const educationId = ref('')
  const educationState = ref<'loading' | 'ready' | 'error'>('loading')
  const educationAttempt = ref(0)

  watch(
    [verification, loading, error, () => savedSteps?.value.studies, educationAttempt],
    async ([current, checking, historyError, savedId], _, onCleanup) => {
      if (checking || historyError) return
      onRestored(Boolean(current))
      if (current) return

      educationId.value = ''
      educationState.value = 'loading'
      const request = new AbortController()
      onCleanup(() => request.abort())
      try {
        const educations = await listEducations(request.signal)
        if (request.signal.aborted) return
        const onlyEducation = educations.length === 1 ? educations[0] : undefined
        const selected = savedId ? educations.find(({ id }) => id === savedId) : onlyEducation
        educationId.value = selected?.id ?? ''
        educationState.value = 'ready'
      } catch {
        if (!request.signal.aborted) educationState.value = 'error'
      }
    },
    { immediate: true },
  )

  return {
    verification,
    educationId,
    checking: computed(
      () =>
        loading.value ||
        (!verification.value && !error.value && educationState.value === 'loading'),
    ),
    stepError: computed(
      () =>
        error.value ||
        (educationState.value === 'error'
          ? 'Impossible de charger vos formations. Réessayez.'
          : ''),
    ),
    retry: () => {
      if (error.value) reload()
      else educationAttempt.value += 1
    },
    refreshVerification: reload,
    viewStatus: () => router.push({ name: 'student-verification-status' }),
  }
}
