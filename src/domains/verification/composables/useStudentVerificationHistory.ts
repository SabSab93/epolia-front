import { computed, ref, watch } from 'vue'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { loadStudentVerificationHistory } from '@/domains/verification/api/studentVerificationApi'
import type { IStudentVerificationHistoryDto } from '@/domains/verification/models/dtos/studentVerification.dto'
import { ApiError } from '@/shared/api/apiClient'

const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' })

const todayInParis = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' })
function formatDate(value?: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(`${value}T00:00:00.000Z`)
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null
  return dateFormat.format(date)
}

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

  const education = computed(() => result.value?.education)
  // After retention expires a previous approval may outlive the refusal of the new course.
  const verification = computed(() => {
    const latest = result.value?.history[0]
    if (education.value?.changing && latest?.educationId !== education.value.id) return null
    return latest ?? null
  })
  const hasSubmitted = computed(() => !!verification.value || !!education.value?.changing)
  const previousRequests = computed(
    () => result.value?.history.slice(verification.value ? 1 : 0) ?? [],
  )
  const validUntil = computed(() => formatDate(verification.value?.validUntil))
  const futureStart = computed(() => {
    const value = verification.value?.validFrom
    // A previous certificate can still cover the account until the new one starts.
    return value &&
      (result.value?.coverage.validityStatus === 'NOT_YET_VALID' ||
        value > todayInParis.format(new Date()))
      ? formatDate(value)
      : null
  })
  const renewalLabel = computed(() => {
    // Coverage can still refer to the previous certificate during a renewal.
    if (verification.value?.status !== 'APPROVED' || futureStart.value) return ''
    const coverage = result.value?.coverage
    if (coverage?.validityStatus === 'GRACE_PERIOD') {
      const deadline = formatDate(coverage.renewalDeadline)
      return deadline ? 'À renouveler avant le ' + deadline : 'À renouveler'
    }
    if (coverage?.validityStatus === 'EXPIRED') {
      return validUntil.value ? 'Expiré le ' + validUntil.value : 'Expiré'
    }
    return ''
  })

  return {
    verification,
    previousRequests,
    education,
    hasSubmitted,
    futureStart,
    renewalLabel,
    validUntil,
    allowsPublicProfile: computed(() => result.value?.coverage.allowsPublicProfile ?? false),
    loading,
    error,
    reload: () => {
      attempt.value += 1
    },
  }
}
