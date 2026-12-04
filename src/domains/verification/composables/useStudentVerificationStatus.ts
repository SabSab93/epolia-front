import { computed, ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useStudentVerificationHistory } from '@/domains/verification/composables/useStudentVerificationHistory'

export function useStudentVerificationStatus() {
  const router = useRouter()
  const { verification, validUntil, allowsPublicProfile, loading, error, reload } =
    useStudentVerificationHistory()
  const replacing = ref(false)
  const content = useTemplateRef<HTMLElement>('content')
  const educationId = computed(() =>
    verification.value?.status === 'REJECTED' ? verification.value.educationId : null,
  )

  watch(
    content,
    (element) => element?.querySelector<HTMLElement>('[data-verification-heading]')?.focus(),
    { flush: 'post' },
  )

  return {
    verification,
    validUntil,
    allowsPublicProfile,
    loading,
    error,
    reload,
    replacing,
    educationId,
    finishReplacement: () => router.replace({ name: 'student-dashboard' }),
    goToDashboard: () => router.push({ name: 'student-dashboard' }),
    goToStudies: () => router.push({ name: 'student-studies' }),
  }
}
