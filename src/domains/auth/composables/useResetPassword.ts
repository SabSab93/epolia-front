import { waitBeforeRetry } from '@/domains/auth/authMessages'
import { onScopeDispose, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { differentPassword, newPasswordError } from '@/domains/auth/passwordPolicy'
import { takePasswordResetToken } from '@/domains/auth/passwordResetLink'
import { inspectResetLink, confirmPasswordReset } from '@/domains/auth/api/passwordRecoveryApi'
import { ApiError } from '@/shared/api/apiClient'

export function useResetPassword() {
  const router = useRouter()
  const auth = useAuthStore()
  const email = ref('')
  const newPassword = ref('')
  const confirmation = ref('')
  const newError = ref('')
  const confirmError = ref('')
  const error = ref('')
  const checking = ref(false)
  const submitting = ref(false)
  const request = new AbortController()
  const token = takePasswordResetToken()
  watch(newPassword, () => {
    newError.value = ''
    if (newPassword.value === confirmation.value) confirmError.value = ''
  })
  watch(confirmation, () => {
    confirmError.value = ''
  })
  onScopeDispose(() => request.abort())
  onBeforeRouteLeave(() => !submitting.value)

  function back() {
    return router.replace({ name: 'login' })
  }
  function invalidLink() {
    auth.invalidResetLink = true
    return router.replace({ name: 'forgot-password' })
  }

  async function inspect() {
    if (!token) return invalidLink()
    if (checking.value) return
    error.value = ''
    checking.value = true
    try {
      const account = await inspectResetLink({ token }, request.signal)
      if (!request.signal.aborted) email.value = account.email
    } catch (reason) {
      if (request.signal.aborted) return
      if (reason instanceof ApiError && reason.code === 'INVALID_RESET_LINK') return invalidLink()
      error.value =
        reason instanceof ApiError && reason.status === 429
          ? waitBeforeRetry
          : 'Un problème est survenu de notre côté. Réessayez dans quelques instants.'
    } finally {
      checking.value = false
    }
  }

  async function submit() {
    if (submitting.value || auth.isRestoring || !email.value) return
    error.value = ''
    newError.value = newPasswordError(newPassword.value)
    confirmError.value =
      confirmation.value !== newPassword.value ? 'Les mots de passe ne correspondent pas.' : ''
    if (newError.value || confirmError.value) return
    submitting.value = true
    try {
      await confirmPasswordReset({ token, newPassword: newPassword.value }, request.signal)
    } catch (reason) {
      if (request.signal.aborted) return
      if (reason instanceof ApiError && reason.code === 'INVALID_RESET_LINK') {
        submitting.value = false
        return invalidLink()
      }
      if (reason instanceof ApiError && reason.code === 'PASSWORD_UNCHANGED')
        newError.value = differentPassword
      else if (reason instanceof ApiError && reason.status === 429) error.value = waitBeforeRetry
      else error.value = 'Impossible de confirmer la modification.'
      return
    } finally {
      submitting.value = false
    }
    if (request.signal.aborted) return
    newPassword.value = ''
    confirmation.value = ''
    if (auth.user?.email === email.value) await auth.logout()
    if (request.signal.aborted) return
    auth.passwordReset = true
    await back()
  }
  void inspect()
  return {
    email,
    newPassword,
    confirmation,
    newError,
    confirmError,
    error,
    checking,
    submitting,
    inspect,
    submit,
    back,
  }
}
