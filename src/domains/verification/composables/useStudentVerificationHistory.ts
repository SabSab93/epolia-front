import { computed, ref, watch } from 'vue'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { loadStudentVerificationHistory } from '@/domains/verification/api/studentVerificationApi'
import type { IStudentVerificationHistoryDto } from '@/domains/verification/models/dtos/studentVerification.dto'
import { ApiError } from '@/shared/api/apiClient'

const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' })

export function useStudentVerificationHistory() {
  const auth = useAuthStore()
  const result = ref<IStudentVerificationHistoryDto | null>(null)
  const loading = ref(false)
  const error = ref('')
  const attempt = ref(0)

  watch(
    [() => auth.user?.id, attempt],
    async ([studentId], _, onCleanup) => {
      result.value = null
      error.value = ''
      loading.value = Boolean(studentId)
      if (!studentId) return

      const request = new AbortController()
      onCleanup(() => request.abort())
      try {
        const history = await loadStudentVerificationHistory(request.signal)
        if (!request.signal.aborted) result.value = history
      } catch (cause) {
        if (request.signal.aborted) return
        if (cause instanceof ApiError && cause.code === 'STUDENT_PROFILE_NOT_FOUND') return
        error.value = 'Impossible de charger le statut de votre justificatif. Réessayez.'
      } finally {
        if (!request.signal.aborted) loading.value = false
      }
    },
    { immediate: true, flush: 'sync' },
  )

  // The API sends the newest request first: it is the current one, the others are older.
  const verification = computed(() => result.value?.history[0] ?? null)
  const previousRequests = computed(() => result.value?.history.slice(1) ?? [])
  const validUntil = computed(() => {
    const value = verification.value?.validUntil
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
    const date = new Date(`${value}T00:00:00.000Z`)
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null
    return dateFormat.format(date)
  })

  return {
    verification,
    previousRequests,
    validUntil,
    allowsPublicProfile: computed(() => result.value?.coverage.allowsPublicProfile ?? false),
    loading,
    error,
    reload: () => {
      attempt.value += 1
    },
  }
}
