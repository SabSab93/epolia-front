import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useContactReturn } from '@/domains/auth/composables/useContactReturn'
import { useVerificationCooldown } from '@/domains/auth/composables/useVerificationCooldown'
import { isValidEmail } from '@/domains/auth/email'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { ApiError } from '@/shared/api/apiClient'
import type BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseCodeInput, { codeLength } from '@/shared/components/BaseCodeInput.vue'

function remainingAttempts(error: ApiError) {
  const body = error.body
  if (typeof body !== 'object' || body === null || !('attemptsRemaining' in body)) return undefined
  const attempts = body.attemptsRemaining
  return typeof attempts === 'number' && Number.isInteger(attempts) && attempts >= 0
    ? attempts
    : undefined
}

function incorrectCodeMessage(error: ApiError) {
  const attempts = remainingAttempts(error)
  const base = 'Code incorrect. Vérifiez les chiffres saisis ou demandez un nouveau code.'
  if (attempts === undefined) return base
  return `${base} Il vous reste ${attempts} essai${attempts > 1 ? 's' : ''}.`
}

function resendErrorMessage(error: unknown) {
  switch (error instanceof ApiError ? error.code : undefined) {
    case 'EMAIL_VERIFICATION_RATE_LIMITED':
      return 'Trop de demandes d’envoi. Réessayez plus tard.'
    case 'EMAIL_SERVICE_UNAVAILABLE':
    case 'EMAIL_SEND_FAILED':
      return 'L’envoi de l’e-mail est indisponible pour le moment. Réessayez plus tard.'
    case 'EMAIL_VERIFICATION_LOCKED':
      return 'Trop de codes incorrects ont été saisis sur ce compte : nous ne pouvons plus vous envoyer de code. Contactez l’équipe Epolia pour débloquer votre compte.'
    case 'EMAIL_REQUIRED':
      return 'Aucune adresse e-mail n’est associée à ce compte.'
    default:
      return 'Envoi non confirmé. Vérifiez votre connexion, puis réessayez.'
  }
}

export function useEmailVerification() {
  const { returnProfile } = useContactReturn()
  const router = useRouter()
  const auth = useAuthStore()
  const verified = computed(() => auth.user?.emailVerified === true)
  const code = ref('')
  const codeError = ref('')
  // Set when the code can no longer be used: a new one must be requested.
  const blockedMessage = ref('')
  const formError = ref('')
  const verifying = ref(false)
  const sending = ref(false)
  const resendMessage = ref('')
  const resendFailed = ref(false)
  // No new code can be sent to this account any more: only the Epolia team can unlock it.
  const locked = ref(false)
  const { secondsLeft, countdown, applyRetryDelay } = useVerificationCooldown()
  const email = computed(() => auth.user?.email ?? '')
  const codeInput = useTemplateRef<InstanceType<typeof BaseCodeInput>>('codeInput')
  const deliveryAlert = useTemplateRef<InstanceType<typeof BaseAlert>>('deliveryAlert')
  const correctionAlert = useTemplateRef<InstanceType<typeof BaseAlert>>('correctionAlert')
  const blockedAlert = useTemplateRef<InstanceType<typeof BaseAlert>>('blockedAlert')
  const correctionForm = useTemplateRef<HTMLFormElement>('correctionForm')
  const editing = ref(!email.value)
  const correctedEmail = ref(email.value)
  const emailError = ref('')
  const normalizedEmail = computed(() => correctedEmail.value.trim().toLowerCase())
  const unchanged = computed(() => normalizedEmail.value === email.value)
  const canVerify = computed(
    () =>
      code.value.length === codeLength &&
      !verifying.value &&
      !sending.value &&
      !editing.value &&
      !blockedMessage.value &&
      !locked.value,
  )

  function focusEmail() {
    correctionForm.value?.querySelector<HTMLInputElement>('input[name="email"]')?.focus()
  }

  async function editAddress() {
    if (sending.value || verifying.value || locked.value) return
    correctedEmail.value = email.value
    emailError.value = ''
    resendMessage.value = ''
    editing.value = true
    await nextTick()
    focusEmail()
  }

  async function cancelCorrection() {
    if (sending.value) return
    editing.value = false
    if (!locked.value) resendMessage.value = ''
    await nextTick()
    if (locked.value) deliveryAlert.value?.$el.focus()
    else if (blockedMessage.value) blockedAlert.value?.$el.focus()
    else codeInput.value?.focus()
  }

  watch(correctedEmail, () => {
    emailError.value = ''
    resendMessage.value = ''
  })

  // Typing again clears the previous error.
  watch(code, () => {
    codeError.value = ''
    formError.value = ''
  })

  async function verify() {
    if (!canVerify.value) return
    verifying.value = true
    codeError.value = ''
    formError.value = ''
    try {
      await auth.verifyEmailCode(code.value)
    } catch (error) {
      // Without a session, the view sends the person back to the login page.
      if (!auth.isAuthenticated || (error instanceof DOMException && error.name === 'AbortError'))
        return
      const apiCode = error instanceof ApiError ? error.code : undefined
      if (error instanceof ApiError && apiCode === 'EMAIL_VERIFICATION_CODE_INVALID') {
        codeError.value = incorrectCodeMessage(error)
      } else if (apiCode === 'EMAIL_VERIFICATION_CODE_EXPIRED') {
        code.value = ''
        blockedMessage.value =
          'Ce code a expiré : les codes ne sont valables que 10 minutes. Demandez-en un nouveau pour continuer.'
      } else if (apiCode === 'EMAIL_VERIFICATION_TOO_MANY_ATTEMPTS') {
        code.value = ''
        blockedMessage.value = 'Trop d’essais avec ce code. Demandez-en un nouveau pour continuer.'
      } else if (apiCode === 'EMAIL_ALREADY_VERIFIED') {
        await auth.refreshUser().catch(() => {})
      } else {
        formError.value = 'Vérification non confirmée. Vérifiez votre connexion, puis réessayez.'
      }
    } finally {
      verifying.value = false
    }
  }

  function resetCode() {
    code.value = ''
    codeError.value = ''
    formError.value = ''
    blockedMessage.value = ''
  }

  async function sendCode(correction?: string) {
    if (sending.value || verifying.value || secondsLeft.value > 0 || locked.value) return
    sending.value = true
    resendMessage.value = ''
    resendFailed.value = false
    try {
      if (correction) await auth.correctEmail(correction)
      else await auth.resendVerificationCode()
      resetCode()
      editing.value = false
      if (!correction) {
        resendMessage.value = `Nouveau code envoyé à ${email.value}. Seul le dernier code reçu fonctionne.`
      }
    } catch (error) {
      if (!auth.isAuthenticated || (error instanceof DOMException && error.name === 'AbortError'))
        return
      const apiCode = error instanceof ApiError ? error.code : undefined
      if (correction && (apiCode === 'EMAIL_ALREADY_USED' || apiCode === 'VALIDATION_ERROR')) {
        emailError.value =
          apiCode === 'EMAIL_ALREADY_USED'
            ? 'Cet e-mail est déjà utilisé.'
            : 'Vérifiez votre adresse e-mail.'
        return
      }
      if (
        apiCode === 'EMAIL_ALREADY_VERIFIED' ||
        apiCode === 'EMAIL_CHANGED' ||
        (correction && (!(error instanceof ApiError) || error.status >= 500))
      ) {
        // A lost response can hide a saved correction. Read the actual address
        // before asking the user to retry.
        const previous = email.value
        await auth.refreshUser().catch(() => {})
        if (verified.value) return
        if (previous !== email.value) {
          resetCode()
          editing.value = false
          return
        }
      }
      locked.value = apiCode === 'EMAIL_VERIFICATION_LOCKED'
      if (error instanceof ApiError && apiCode === 'EMAIL_VERIFICATION_RATE_LIMITED') {
        applyRetryDelay(error.body)
      }
      resendFailed.value = true
      resendMessage.value = resendErrorMessage(error)
    } finally {
      sending.value = false
      await nextTick()
      if (locked.value) {
        const alert = editing.value ? correctionAlert : deliveryAlert
        alert.value?.$el.focus()
      } else if (editing.value) focusEmail()
      else if (!resendFailed.value) codeInput.value?.focus()
    }
  }

  function requestNewCode() {
    return sendCode()
  }

  function submitCorrection() {
    if (!editing.value || unchanged.value) return
    const address = normalizedEmail.value
    if (!isValidEmail(address)) {
      emailError.value = 'Vérifiez votre adresse e-mail.'
      focusEmail()
      return
    }
    return sendCode(address)
  }

  // An incorrect code: return to the field so the person can correct it.
  watch(codeError, async (message) => {
    if (!message) return
    await nextTick()
    codeInput.value?.focus()
  })

  // Confirmed by the server: nothing left to do on this page.
  watch(
    verified,
    (isVerified) => {
      if (isVerified) {
        const destination = router.currentRoute.value.redirectedFrom
        if (destination?.meta.requiresAuth && destination.name !== 'email-verification') {
          void router.replace(destination.fullPath)
          return
        }
        const student = auth.user?.roles.includes(AccountRoleEnum.Student)
        void router.replace(returnProfile.value ?? { name: student ? 'student-resume' : 'home' })
      }
    },
    { immediate: true },
  )

  return {
    returnProfile,
    auth,
    email,
    editing,
    correctedEmail,
    emailError,
    unchanged,
    editAddress,
    cancelCorrection,
    submitCorrection,
    code,
    codeError,
    blockedMessage,
    formError,
    verifying,
    canVerify,
    sending,
    resendMessage,
    resendFailed,
    locked,
    secondsLeft,
    countdown,
    verify,
    requestNewCode,
  }
}
