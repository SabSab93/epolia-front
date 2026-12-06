import { computed, ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { listEducations } from '@/domains/studies/api/studiesApi'
import { useStudentVerificationHistory } from '@/domains/verification/composables/useStudentVerificationHistory'
import type { SelectOption } from '@/shared/models/types/selectOption.type'

export function useStudentVerificationStatus() {
  const router = useRouter()
  const {
    verification,
    previousRequests,
    validUntil,
    allowsPublicProfile,
    loading,
    error,
    reload,
  } = useStudentVerificationHistory()
  const replacing = ref(false)
  const content = useTemplateRef<HTMLElement>('content')
  const educationOptions = ref<SelectOption[]>([])
  const educationState = ref<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const selectedEducationId = ref('')
  const educationAttempt = ref(0)
  const rejected = computed(() =>
    verification.value?.status === 'REJECTED' ? verification.value : null,
  )
  const educationId = computed(() => {
    if (rejected.value?.educationId) return rejected.value.educationId
    return educationOptions.value.some(({ value }) => value === selectedEducationId.value)
      ? selectedEducationId.value
      : ''
  })
  const showReplacementForm = computed(
    () =>
      replacing.value &&
      !!rejected.value &&
      (!!rejected.value.educationId || educationOptions.value.length > 0),
  )

  watch([replacing, rejected, educationAttempt], async ([isReplacing, refusal], _, onCleanup) => {
    educationOptions.value = []
    selectedEducationId.value = ''
    educationState.value = 'idle'
    if (!isReplacing || !refusal || refusal.educationId) return

    const request = new AbortController()
    onCleanup(() => request.abort())
    educationState.value = 'loading'
    try {
      const educations = await listEducations(request.signal)
      if (request.signal.aborted) return
      educationOptions.value = educations.map(({ id, title, school, startDate }) => ({
        value: id,
        label: [title, school, startDate?.slice(0, 4)].filter(Boolean).join(' — '),
      }))
      educationState.value = 'ready'
    } catch {
      if (!request.signal.aborted) educationState.value = 'error'
    }
  })

  watch(
    [content, educationState],
    ([element]) => element?.querySelector<HTMLElement>('[data-verification-heading]')?.focus(),
    { flush: 'post' },
  )

  return {
    verification,
    previousRequests,
    validUntil,
    allowsPublicProfile,
    loading,
    error,
    reload,
    replacing,
    educationId,
    educationOptions,
    educationState,
    selectedEducationId,
    showReplacementForm,
    retryEducations: () => {
      educationAttempt.value += 1
    },
    finishReplacement: () => router.replace({ name: 'student-dashboard' }),
    goToDashboard: () => router.push({ name: 'student-dashboard' }),
    goToStudies: () => router.push({ name: 'student-studies', query: { retour: 'justificatif' } }),
  }
}
