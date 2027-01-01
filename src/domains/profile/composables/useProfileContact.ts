import { computed, onScopeDispose, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { openConversation } from '@/domains/messaging/api/conversationsApi'
import { ApiError } from '@/shared/api/apiClient'

function contactError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 404)
      return 'Ce profil n’est plus disponible. Choisissez un autre étudiant.'
    if (error.status === 403) return 'Vérifiez que vous utilisez votre compte particulier.'
    if (error.status === 429) {
      const body = error.body
      const seconds =
        body && typeof body === 'object' && 'retryAfterSeconds' in body
          ? body.retryAfterSeconds
          : null
      if (typeof seconds === 'number' && Number.isSafeInteger(seconds) && seconds > 0) {
        const minutes = Math.ceil(seconds / 60)
        return `Réessayez dans ${minutes} minute${minutes > 1 ? 's' : ''}.`
      }
      return 'Veuillez patienter avant de réessayer.'
    }
  }
  return 'Impossible d’ouvrir la conversation. Réessayez dans un instant.'
}

export function useProfileContact(userId: () => string, refreshProfile: () => void) {
  const auth = useAuthStore()
  const router = useRouter()
  const visible = ref(false)
  const request = shallowRef<AbortController>()
  const pending = computed(() => !!request.value)
  const feedback = useTemplateRef<HTMLElement>('feedback')
  const error = ref('')
  const refusal = ref<number>()
  const unavailable = computed(() => refusal.value === 403 || refusal.value === 404)
  const customer = computed(() => auth.user?.roles.includes(AccountRoleEnum.Customer))
  const canContact = computed(
    () => !auth.isRestoring && auth.user?.id.toLowerCase() !== userId().toLowerCase(),
  )
  const confirmLabel = computed(() => {
    if (error.value) return 'Réessayer'
    return auth.hasBothProfiles ? 'Ouvrir en tant que particulier' : 'Ouvrir la conversation'
  })

  function contact() {
    const query = { contact: userId() }
    if (!auth.user) {
      return router.push({ name: 'register', query: { ...query, role: AccountRoleEnum.Customer } })
    }
    if (!auth.user.emailVerified) return router.push({ name: 'email-verification', query })
    if (customer.value) visible.value = true
  }

  onScopeDispose(() => request.value?.abort())
  watch(
    visible,
    (open) => {
      if (open) return
      request.value?.abort()
      request.value = undefined
      if (refusal.value === 404) refreshProfile()
      error.value = ''
      refusal.value = undefined
    },
    { flush: 'sync' },
  )
  watch([userId, () => auth.user?.id, () => auth.activeProfile, customer], () => {
    if (pending.value && (auth.status === 'expired' || auth.status === 'forbidden')) {
      void router.push({ name: 'login', query: { contact: userId() } })
    }
    visible.value = false
  })

  async function confirm() {
    if (
      !visible.value ||
      pending.value ||
      unavailable.value ||
      !customer.value ||
      !auth.user?.emailVerified ||
      !canContact.value
    )
      return
    const controller = new AbortController()
    request.value = controller
    error.value = ''
    feedback.value?.focus()
    try {
      const conversation = await openConversation(userId(), controller.signal)
      if (controller.signal.aborted) return
      visible.value = false
      await router.push({
        name: 'customer-conversation',
        params: { conversationId: conversation.id },
        query: { contact: userId() },
      })
    } catch (cause) {
      if (controller.signal.aborted) return
      refusal.value = cause instanceof ApiError ? cause.status : undefined
      error.value = contactError(cause)
    } finally {
      if (request.value === controller) request.value = undefined
    }
  }

  return {
    auth,
    canContact,
    customer,
    visible,
    pending,
    error,
    unavailable,
    contact,
    confirm,
    confirmLabel,
  }
}
