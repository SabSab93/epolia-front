import { ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { useAuthLayout } from '@/domains/auth/composables/useAuthLayout'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { ApiError } from '@/shared/api/apiClient'

const minPasswordLength = 8
const differentPassword = 'Choisissez un mot de passe différent de l’actuel.'
const tooLong = 'Le mot de passe doit contenir au maximum 128 caractères.'

export function useChangePassword() {
  const auth = useAuthStore()
  const { goBack } = useAuthLayout()
  const returnToAccount = () => goBack({ name: 'customer-account' })
  const currentPassword = ref('')
  const newPassword = ref('')
  const currentError = ref('')
  const newError = ref('')
  const formError = ref('')
  const submitting = ref(false)

  onBeforeRouteLeave(() => !submitting.value || !auth.isAuthenticated)

  function validate() {
    currentError.value = ''
    newError.value = ''
    formError.value = ''
    if (!currentPassword.value) currentError.value = 'Indiquez votre mot de passe actuel.'
    else if (Array.from(currentPassword.value).length > 128) currentError.value = tooLong

    const length = Array.from(newPassword.value).length
    if (length < minPasswordLength)
      newError.value = `Choisissez un mot de passe d’au moins ${minPasswordLength} caractères.`
    else if (length > 128) newError.value = tooLong
    else if (newPassword.value === currentPassword.value) newError.value = differentPassword
    return !currentError.value && !newError.value
  }

  async function submit() {
    if (submitting.value || !validate()) return
    submitting.value = true
    try {
      await auth.changePassword({
        currentPassword: currentPassword.value,
        newPassword: newPassword.value,
      })
      currentPassword.value = ''
      newPassword.value = ''
    } catch (error) {
      if (error instanceof ApiError && error.code === 'CURRENT_PASSWORD_INCORRECT') {
        currentPassword.value = ''
        currentError.value = 'Mot de passe actuel incorrect.'
      } else if (error instanceof ApiError && error.code === 'PASSWORD_UNCHANGED') {
        newError.value = differentPassword
      } else if (error instanceof ApiError && error.status === 429) {
        formError.value = 'Trop de tentatives. Réessayez plus tard.'
      } else {
        formError.value = 'Impossible de confirmer la modification.'
      }
      return
    } finally {
      submitting.value = false
    }

    returnToAccount()
  }

  return {
    auth,
    currentPassword,
    newPassword,
    passwordHelp: `${minPasswordLength} caractères minimum.`,
    currentError,
    newError,
    formError,
    submitting,
    returnToAccount,
    submit,
  }
}
