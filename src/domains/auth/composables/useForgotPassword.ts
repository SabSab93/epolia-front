import { waitBeforeRetry } from '@/domains/auth/authMessages'
import { computed, onScopeDispose, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { useContactReturn } from '@/domains/auth/composables/useContactReturn'
import { useEmailCountdown } from '@/domains/auth/composables/useVerificationCooldown'
import { isValidEmail } from '@/domains/auth/email'
import { requestPasswordReset } from '@/domains/auth/api/passwordRecoveryApi'
import { ApiError } from '@/shared/api/apiClient'

export function useForgotPassword() {
  const auth = useAuthStore()
  const email = ref(auth.recoveryEmail)
  auth.recoveryEmail = ''
  const router = useRouter()
  const { contactQuery } = useContactReturn()
  const login = computed(() => ({ name: 'login', query: contactQuery.value }))
  const sent = ref(false)
  const sending = ref(false)
  const emailError = ref('')
  const error = ref(
    auth.invalidResetLink ? 'Ce lien n’est plus valide. Demandez un nouveau lien.' : '',
  )
  auth.invalidResetLink = false
  const retryAt = ref(0)
  let lastAddress = ''
  const { secondsLeft, countdown } = useEmailCountdown(() => retryAt.value)
  const request = new AbortController()
  onScopeDispose(() => request.abort())

  function clearErrors() {
    emailError.value = ''
    error.value = ''
  }

  function back() {
    if (!sent.value) return router.replace(login.value)
    sent.value = false
    error.value = ''
  }

  async function send() {
    if (sending.value) return
    email.value = email.value.trim()
    error.value = ''
    emailError.value = isValidEmail(email.value) ? '' : 'Vérifiez votre adresse e-mail.'
    if (emailError.value) return
    if (secondsLeft.value && email.value.toLowerCase() === lastAddress) {
      sent.value = true
      return
    }
    sending.value = true
    try {
      await requestPasswordReset({ email: email.value }, request.signal)
      if (request.signal.aborted) return
      lastAddress = email.value.toLowerCase()
      retryAt.value = Date.now() + 60_000
      sent.value = true
    } catch (reason) {
      if (request.signal.aborted) return
      error.value =
        reason instanceof ApiError && reason.status === 429
          ? waitBeforeRetry
          : reason instanceof TypeError
            ? 'Vérifiez votre connexion Internet, puis réessayez.'
            : 'Un problème est survenu de notre côté. Réessayez dans quelques instants.'
    } finally {
      sending.value = false
    }
  }
  return {
    login,
    email,
    emailError,
    error,
    sent,
    sending,
    countdown,
    secondsLeft,
    back,
    send,
    clearErrors,
  }
}
