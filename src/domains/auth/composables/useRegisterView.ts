import { computed, nextTick, onScopeDispose, reactive, ref, useTemplateRef, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { parseAccountRole, sessionDestination } from '@/domains/auth/accountRole'
import { waitBeforeRetry } from '@/domains/auth/authMessages'
import { useContactReturn } from '@/domains/auth/composables/useContactReturn'
import { useRegistrationEmail } from '@/domains/auth/composables/useRegistrationEmail'
import terms from '@/domains/auth/content/cgu-test-v1.json'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { ApiError } from '@/shared/api/apiClient'
import type BaseAlert from '@/shared/components/BaseAlert.vue'

export function useRegisterView() {
  const { getRegistrationToken, editAddress, ...verification } = useRegistrationEmail()
  const { email, step, pending } = verification
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()
  const { contactQuery, returnProfile } = useContactReturn()
  const role = computed(() => parseAccountRole(route.query.role))
  // The student variant follows the Figma screen « Proposez vos services ».
  const isStudent = computed(() => role.value === AccountRoleEnum.Student)
  const birthDateHelp = computed(() =>
    isStudent.value
      ? '18 ans minimum. Votre date de naissance est contrôlée par Epolia et n’est jamais affichée.'
      : 'Vous devez avoir au moins 18 ans pour vous inscrire.',
  )
  const demoTermsVersion = terms.version
  const termsAvailable =
    import.meta.env.DEV || import.meta.env.VITE_REGISTRATION_TERMS_VERSION === demoTermsVersion
  const firstName = ref('')
  const lastName = ref('')
  const birthDate = ref('')
  const password = ref('')
  const showTerms = ref(false)
  const termsAccepted = ref(false)
  const termsVersionRejected = ref(false)
  const submitting = ref(false)
  const initialErrors = {
    firstName: '',
    lastName: '',
    birthDate: '',
    password: '',
    termsAccepted: '',
  }
  const errors = reactive({ ...initialErrors })
  const errorMessage = ref('')
  const termsActions = useTemplateRef<HTMLElement>('termsActions')
  const form = useTemplateRef<HTMLFormElement>('form')
  const feedback = useTemplateRef<InstanceType<typeof BaseAlert>>('feedback')
  let returnToCheckbox = false

  onBeforeRouteUpdate((to, from) => {
    if ((submitting.value || pending.value) && to.query.role !== from.query.role) return false
  })

  let expiry: ReturnType<typeof setTimeout> | undefined
  let expiresAt = 0
  const expired = 'Confirmez de nouveau votre adresse e-mail pour continuer.'
  watch(step, (next) => {
    if (next !== 'details') return
    const lifetime = 30 * 60_000
    expiresAt = Date.now() + lifetime
    expiry = setTimeout(() => {
      if (!submitting.value) changeAddress(expired)
    }, lifetime)
    void focusField('firstName')
  })
  onScopeDispose(() => {
    clearTimeout(expiry)
    password.value = ''
  })

  onBeforeRouteLeave((to) => {
    if (submitting.value) return false
    if (to.name === 'forgot-password' && step.value === 'login') auth.recoveryEmail = email.value
  })

  function changeAddress(message = '') {
    if (submitting.value) return
    clearTimeout(expiry)
    firstName.value = ''
    lastName.value = ''
    birthDate.value = ''
    password.value = ''
    termsAccepted.value = false
    Object.assign(errors, initialErrors)
    showTerms.value = false
    errorMessage.value = ''
    return editAddress(message)
  }

  watch(firstName, () => {
    errors.firstName = ''
  })
  watch(lastName, () => {
    errors.lastName = ''
  })
  watch(birthDate, () => {
    errors.birthDate = ''
  })
  watch(password, () => {
    errors.password = ''
  })

  function openTerms(fromCheckbox = false) {
    returnToCheckbox = fromCheckbox
    showTerms.value = true
  }

  function changeTermsAcceptance(checked: boolean) {
    if (checked) openTerms(true)
    else termsAccepted.value = false
  }

  function declineTerms() {
    termsAccepted.value = false
    return closeTerms()
  }

  async function closeTerms(accepted = false) {
    if (accepted) {
      termsAccepted.value = true
      errors.termsAccepted = ''
      errorMessage.value = ''
    }
    showTerms.value = false
    await nextTick()
    termsActions.value?.querySelector(returnToCheckbox ? 'input' : 'button')?.focus()
  }

  function validateBirthDate() {
    const value = birthDate.value
    const date = new Date(`${value}T00:00:00.000Z`)
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      value.startsWith('0000-') ||
      !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    ) {
      return 'Vérifiez votre date de naissance.'
    }
    const today = new Date().toISOString().slice(0, 10)
    const adultBirthDateLimit = String(Number(today.slice(0, 4)) - 18) + today.slice(4)
    if (value > today) return 'Choisissez une date qui n’est pas dans le futur.'
    if (value > adultBirthDateLimit) return 'Vous devez avoir au moins 18 ans.'
    return ''
  }

  async function submit() {
    if (
      submitting.value ||
      !role.value ||
      !termsAvailable ||
      termsVersionRejected.value ||
      !getRegistrationToken()
    )
      return

    if (Date.now() >= expiresAt) return changeAddress(expired)
    errorMessage.value = ''
    errors.firstName = firstName.value.trim() ? '' : 'Indiquez votre prénom.'
    errors.lastName = lastName.value.trim() ? '' : 'Indiquez votre nom.'
    errors.birthDate = validateBirthDate()
    errors.password =
      password.value.length < 8 ? 'Choisissez un mot de passe d’au moins 8 caractères.' : ''
    errors.termsAccepted = termsAccepted.value ? '' : 'Acceptez les conditions pour continuer.'
    const firstInvalid = Object.entries(errors).find(([, message]) => message)
    if (firstInvalid) {
      await focusField(firstInvalid[0])
      return
    }

    submitting.value = true
    let invalidField = ''
    try {
      await auth.register({
        role: role.value,
        firstName: firstName.value.trim(),
        lastName: lastName.value.trim(),
        email: email.value,
        registrationToken: getRegistrationToken(),
        birthDate: birthDate.value,
        password: password.value,
        termsAccepted: true,
        termsVersion: demoTermsVersion,
      })
      password.value = ''
      clearTimeout(expiry)
      submitting.value = false
      await router.replace(returnProfile.value ?? sessionDestination(auth.activeProfile))
    } catch (error) {
      const code = error instanceof ApiError ? error.code : undefined
      // The proof may have expired while we were waiting for the server.
      if (code === 'REGISTRATION_VERIFICATION_REQUIRED' || Date.now() >= expiresAt) {
        submitting.value = false
        const uncertain = !(error instanceof ApiError) || error.status >= 500
        return changeAddress(uncertain ? 'Création du compte non confirmée. ' + expired : expired)
      }
      switch (code) {
        case 'RATE_LIMITED':
          errorMessage.value = waitBeforeRetry
          break
        case 'ADULT_REQUIRED':
        case 'BIRTH_DATE_REQUIRED':
          errors.birthDate = 'Vous devez avoir au moins 18 ans.'
          invalidField = 'birthDate'
          break
        case 'TERMS_VERSION_INVALID':
          termsAccepted.value = false
          termsVersionRejected.value = true
          errorMessage.value = 'Les conditions ont changé. Réessayez plus tard.'
          break
        case 'TERMS_ACCEPTANCE_REQUIRED':
          termsAccepted.value = false
          errors.termsAccepted = 'Acceptez les conditions pour continuer.'
          invalidField = 'termsAccepted'
          break
        case 'REGISTRATION_TERMS_UNAVAILABLE':
          errorMessage.value = 'L’inscription est indisponible. Réessayez un peu plus tard.'
          break
        case 'EMAIL_ALREADY_USED':
        case 'VALIDATION_ERROR':
          errorMessage.value = 'Vérifiez les informations saisies, puis réessayez.'
          break
        default:
          errorMessage.value =
            'Création du compte non confirmée. Vérifiez votre connexion, puis réessayez.'
      }
    } finally {
      submitting.value = false
    }
    if (invalidField) await focusField(invalidField)
    else if (errorMessage.value) {
      await nextTick()
      feedback.value?.$el.focus()
    }
  }

  async function focusField(name: string) {
    await nextTick()
    const fields = Array.from(form.value?.querySelectorAll('input') ?? [])
    fields.find((field) => field.name === name)?.focus()
  }

  return {
    ...verification,
    role,
    isStudent,
    contactQuery,
    returnProfile,
    birthDateHelp,
    termsAvailable,
    firstName,
    lastName,
    birthDate,
    password,
    showTerms,
    termsAccepted,
    termsVersionRejected,
    submitting,
    errors,
    errorMessage,
    changeAddress,
    openTerms,
    changeTermsAcceptance,
    declineTerms,
    closeTerms,
    submit,
  }
}
