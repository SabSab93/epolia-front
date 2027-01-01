import { computed, nextTick, onScopeDispose, ref, useTemplateRef, watch } from 'vue'
import { requestRegistrationCode, verifyRegistrationCode } from '@/domains/auth/api/authApi'
import { waitBeforeRetry } from '@/domains/auth/authMessages'
import { useEmailCountdown } from '@/domains/auth/composables/useVerificationCooldown'
import { isValidEmail } from '@/domains/auth/email'
import { ApiError } from '@/shared/api/apiClient'
import type BaseButton from '@/shared/components/BaseButton.vue'
import BaseCodeInput, { codeLength } from '@/shared/components/BaseCodeInput.vue'

export function useRegistrationEmail() {
  const step = ref<'address' | 'code' | 'details' | 'login'>('address')
  const email = ref('')
  const emailError = ref('')
  const code = ref('')
  const codeError = ref('')
  const needsNewCode = ref(false)
  const error = ref('')
  const notice = ref('')
  const pending = ref<'send' | 'verify'>()
  const addressForm = useTemplateRef<HTMLFormElement>('addressForm')
  const codeInput = useTemplateRef<InstanceType<typeof BaseCodeInput>>('codeInput')
  const resendButton = useTemplateRef<InstanceType<typeof BaseButton>>('resendButton')
  const existingAccount = useTemplateRef<HTMLElement>('existingAccount')
  const retryAt = ref(0)
  const lastAddress = ref('')
  const { secondsLeft, countdown } = useEmailCountdown(() =>
    lastAddress.value === email.value.trim().toLowerCase() ? retryAt.value : 0,
  )
  const canVerify = computed(() => code.value.length === codeLength && !pending.value)
  let request: AbortController | undefined
  let registrationToken = ''

  onScopeDispose(() => {
    request?.abort()
    registrationToken = ''
    code.value = ''
  })

  watch(
    email,
    () => {
      emailError.value = ''
      error.value = ''
    },
    { flush: 'sync' },
  )
  watch(
    code,
    () => {
      codeError.value = ''
      needsNewCode.value = false
      error.value = ''
      notice.value = ''
    },
    { flush: 'sync' },
  )

  async function focusAddress() {
    await nextTick()
    addressForm.value?.querySelector('input')?.focus()
  }

  function editAddress(message = '') {
    request?.abort()
    pending.value = undefined
    registrationToken = ''
    code.value = ''
    codeError.value = ''
    needsNewCode.value = false
    notice.value = ''
    error.value = message
    step.value = 'address'
    return focusAddress()
  }

  async function enterCode(resend = false) {
    step.value = 'code'
    code.value = ''
    codeError.value = ''
    needsNewCode.value = false
    error.value = ''
    notice.value = resend ? 'Demande prise en compte. Utilisez le dernier code reçu.' : ''
    await nextTick()
    codeInput.value?.focus()
  }

  function start(resume = false) {
    if (pending.value || step.value !== 'address') return
    email.value = email.value.trim().toLowerCase()
    error.value = ''
    if (!isValidEmail(email.value)) {
      emailError.value = 'Vérifiez votre adresse e-mail.'
      return focusAddress()
    }
    // A code from another device must remain usable without a new request.
    if (resume) return enterCode()
    return sendCode()
  }

  async function sendCode() {
    if (pending.value || secondsLeft.value) return
    const resend = step.value === 'code'
    pending.value = 'send'
    error.value = ''
    notice.value = ''
    request = new AbortController()
    const { signal } = request
    try {
      await requestRegistrationCode({ email: email.value }, signal)
      if (signal.aborted) return
      lastAddress.value = email.value
      retryAt.value = Date.now() + 60_000
      pending.value = undefined
      await enterCode(resend)
    } catch (reason) {
      if (signal.aborted) return
      pending.value = undefined
      if (reason instanceof ApiError && reason.status === 429) {
        error.value =
          reason.code === 'EMAIL_VERIFICATION_RATE_LIMITED'
            ? 'Veuillez patienter avant de demander un nouveau code.'
            : waitBeforeRetry
      } else if (reason instanceof ApiError && reason.status === 400) {
        error.value = 'Vérifiez les informations saisies, puis réessayez.'
      } else if (reason instanceof ApiError && reason.status === 503) {
        error.value = 'L’envoi de l’e-mail est indisponible pour le moment. Réessayez plus tard.'
      } else {
        error.value = 'Envoi non confirmé. Vérifiez votre connexion, puis réessayez.'
      }
      await nextTick()
      if (resend) codeInput.value?.focus()
      else await focusAddress()
    }
  }

  async function verifyCode() {
    if (!canVerify.value || step.value !== 'code') return
    pending.value = 'verify'
    error.value = ''
    notice.value = ''
    request = new AbortController()
    const { signal } = request
    try {
      const result = await verifyRegistrationCode({ email: email.value, code: code.value }, signal)
      if (signal.aborted) return
      code.value = ''
      if (result.next === 'REGISTER') {
        registrationToken = result.registrationToken
        step.value = 'details'
      } else {
        step.value = 'login'
      }
    } catch (reason) {
      if (signal.aborted) return
      if (reason instanceof ApiError && reason.status === 429) {
        error.value = waitBeforeRetry
      } else if (reason instanceof ApiError && reason.status === 410) {
        code.value = ''
        needsNewCode.value = true
        error.value = 'Demandez un nouveau code pour continuer.'
      } else if (reason instanceof ApiError && reason.status === 400) {
        code.value = ''
        codeError.value = 'Vérifiez le code saisi ou demandez un nouveau code.'
      } else {
        error.value = 'Vérification non confirmée. Vérifiez votre connexion, puis réessayez.'
      }
    } finally {
      if (!signal.aborted) pending.value = undefined
    }
    await nextTick()
    if (step.value === 'login') existingAccount.value?.focus()
    else if (needsNewCode.value && !secondsLeft.value) resendButton.value?.$el.focus()
    else codeInput.value?.focus()
  }

  return {
    step,
    email,
    emailError,
    code,
    codeError,
    needsNewCode,
    error,
    notice,
    pending,
    canVerify,
    secondsLeft,
    countdown,
    start,
    sendCode,
    verifyCode,
    editAddress,
    getRegistrationToken: () => registrationToken,
  }
}
