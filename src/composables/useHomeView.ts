import { computed, nextTick, onMounted, ref, useTemplateRef } from 'vue'
import { useRouter } from 'vue-router'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthStore } from '@/domains/auth/stores/authStore'

export function useHomeView() {
  const router = useRouter()
  const auth = useAuthStore()
  const content = useTemplateRef<HTMLElement>('content')
  const signingOut = ref(false)
  const signedOut = ref(false)
  const checkingSession = computed(() => auth.isRestoring && auth.status !== 'unavailable')
  const showCustomerNavigation = computed(
    () => auth.user?.emailVerified && auth.user.roles.includes(AccountRoleEnum.Customer),
  )

  onMounted(() => content.value?.focus())

  async function retrySession() {
    await auth.restore()
    if (auth.status !== 'unavailable') {
      await nextTick()
      content.value?.focus()
    }
  }

  async function signOut() {
    signingOut.value = true
    signedOut.value = false
    await auth.logout()
    signingOut.value = false
    signedOut.value = !auth.removalFailed
    await nextTick()
    content.value?.focus()
  }

  function openRegistration() {
    return router.push({ name: 'choose-role' })
  }

  function openLogin() {
    return router.push({ name: 'login' })
  }

  return {
    auth,
    checkingSession,
    showCustomerNavigation,
    signingOut,
    signedOut,
    retrySession,
    signOut,
    openRegistration,
    openLogin,
  }
}
