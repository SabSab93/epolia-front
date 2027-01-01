import { waitBeforeRetry } from '@/domains/auth/authMessages'
import { computed, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRouter, type RouteLocationNormalizedLoaded } from 'vue-router'
import { useContactReturn } from '@/domains/auth/composables/useContactReturn'
import { sessionDestination } from '@/domains/auth/accountRole'
import { isValidEmail } from '@/domains/auth/email'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { firstStudentStepDestination, isStudentReplay } from '@/domains/onboarding/studentSteps'
import { ApiError } from '@/shared/api/apiClient'

export function useLoginForm() {
  const auth = useAuthStore()
  const { contactQuery, returnProfile } = useContactReturn()
  const router = useRouter()
  const email = ref('')
  const resetConfirmed = ref(auth.passwordReset)
  auth.passwordReset = false
  const password = ref('')
  const emailError = ref('')
  const passwordError = ref('')
  const formError = ref('')
  const submitting = ref(false)
  let departures = 0

  onBeforeRouteLeave((to) => {
    departures += 1
    if (to.name === 'forgot-password') auth.recoveryEmail = email.value.trim()
  })

  watch(email, () => {
    resetConfirmed.value = false
    emailError.value = ''
    formError.value = ''
  })
  watch(password, () => {
    resetConfirmed.value = false
    passwordError.value = ''
    formError.value = ''
  })
  const sessionMessage = computed(() => {
    if (resetConfirmed.value) return ''
    switch (auth.status) {
      case 'expired':
        return 'Votre session a expiré. Connectez-vous de nouveau.'
      case 'forbidden':
        return 'Connectez-vous de nouveau pour continuer.'
      case 'unavailable':
        return 'Impossible de vérifier la session. Réessayez.'
      default:
        return ''
    }
  })

  async function submit() {
    if (submitting.value || auth.isRestoring || auth.removalFailed) return
    resetConfirmed.value = false

    const address = email.value.trim()
    formError.value = ''
    emailError.value = isValidEmail(address) ? '' : 'Vérifiez votre adresse e-mail.'
    passwordError.value = password.value ? '' : 'Indiquez votre mot de passe.'
    if (emailError.value) return 'email'
    if (passwordError.value) return 'password'

    const origin = router.currentRoute.value
    const departure = departures
    submitting.value = true
    try {
      await auth.login({ email: address, password: password.value })
      password.value = ''
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        formError.value = 'Connexion impossible. Vérifiez vos identifiants, puis réessayez.'
      } else if (error instanceof ApiError && error.status === 429) {
        formError.value = waitBeforeRetry
      } else if (error instanceof TypeError) {
        formError.value = 'Vérifiez votre connexion Internet, puis réessayez.'
      } else {
        formError.value = 'Connexion impossible pour le moment. Réessayez.'
      }
      return
    } finally {
      submitting.value = false
    }

    await continueToSession(origin, departure)
  }

  async function retrySession() {
    const origin = router.currentRoute.value
    const departure = departures
    formError.value = ''
    await auth.restore()
    await continueToSession(origin, departure)
  }

  async function continueToSession(origin: RouteLocationNormalizedLoaded, departure: number) {
    if (departures !== departure || router.currentRoute.value !== origin || !auth.isAuthenticated)
      return

    const student = auth.user?.roles.includes(AccountRoleEnum.Student)
    const destination = origin.redirectedFrom
    if (student && destination?.meta.studentStep) {
      await router.replace(
        isStudentReplay(destination.query)
          ? { ...firstStudentStepDestination(), query: { recommencer: '1' } }
          : { name: 'student-resume' },
      )
      return
    }
    if (destination?.matched.some(({ meta }) => meta.requiresAuth)) {
      await router.replace(destination.fullPath)
      return
    }

    if (!auth.user?.emailVerified) {
      await router.replace({ name: 'email-verification', query: contactQuery.value })
      return
    }
    await router.replace(returnProfile.value ?? sessionDestination(auth.activeProfile))
  }

  return {
    contactQuery,
    resetConfirmed,
    returnProfile,
    auth,
    email,
    password,
    emailError,
    passwordError,
    formError,
    submitting,
    sessionMessage,
    submit,
    retrySession,
  }
}
