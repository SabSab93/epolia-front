import { computed, ref, shallowRef, watch } from 'vue'
import { useContactReturn } from '@/domains/auth/composables/useContactReturn'
import { loadConversation } from '@/domains/messaging/api/conversationsApi'
import { ApiError } from '@/shared/api/apiClient'

const notices = {
  ACCOUNT_SUSPENDED: 'Compte suspendu. Vous pouvez relire vos messages.',
  EXCHANGES_SUSPENDED: 'Échanges suspendus. Vous pouvez relire vos messages.',
  UNAVAILABLE: 'Compte indisponible. Vous pouvez relire vos messages.',
  OPEN: '',
}
const date = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' })

export function useCustomerConversation(conversationId: () => string) {
  const { returnProfile } = useContactReturn()
  const thread = shallowRef<Awaited<ReturnType<typeof loadConversation>>>()
  const loading = ref(false)
  const error = ref('')
  const retryable = ref(false)
  const attempt = ref(0)
  const recipient = computed(() => thread.value?.conversation.counterpart.firstName)
  const title = computed(() =>
    recipient.value ? 'Conversation avec ' + recipient.value : 'Conversation',
  )
  const notice = computed(() => (thread.value ? notices[thread.value.conversation.status] : ''))

  watch(
    [conversationId, attempt],
    async ([id], _, onCleanup) => {
      const request = new AbortController()
      onCleanup(() => request.abort())
      thread.value = undefined
      loading.value = true
      error.value = ''
      try {
        const result = await loadConversation(id, request.signal)
        if (!request.signal.aborted) thread.value = result
      } catch (cause) {
        if (request.signal.aborted) return
        retryable.value = !(cause instanceof ApiError && [403, 404].includes(cause.status))
        error.value = retryable.value
          ? 'Impossible de charger la conversation. Réessayez.'
          : 'Cette conversation n’est plus disponible.'
      } finally {
        if (!request.signal.aborted) loading.value = false
      }
    },
    { immediate: true, flush: 'sync' },
  )
  return {
    title,
    recipient,
    returnProfile,
    thread,
    notice,
    loading,
    error,
    retryable,
    retry: () => attempt.value++,
    date,
  }
}
