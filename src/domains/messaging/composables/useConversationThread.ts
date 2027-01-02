import { computed, ref, shallowRef, watch, onMounted, useTemplateRef } from 'vue'
import { useRoute } from 'vue-router'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthLayout } from '@/domains/auth/composables/useAuthLayout'
import { useContactReturn } from '@/domains/auth/composables/useContactReturn'
import { loadConversation } from '@/domains/messaging/api/conversationsApi'
import { ApiError } from '@/shared/api/apiClient'

const notices = {
  ACCOUNT_SUSPENDED: 'Compte suspendu. Vous pouvez relire vos messages.',
  EXCHANGES_SUSPENDED: 'Échanges suspendus. Vous pouvez relire vos messages.',
  UNAVAILABLE: 'Compte indisponible. Vous pouvez relire vos messages.',
  OPEN: '',
}
const day = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' })
const time = new Intl.DateTimeFormat('fr-FR', { timeStyle: 'short' })

export function useConversationThread(conversationId: () => string, role: AccountRoleEnum) {
  const { returnProfile } = useContactReturn()
  const { goBack } = useAuthLayout()
  const route = useRoute()
  const customer = role === AccountRoleEnum.Customer
  const backTo = computed(() => {
    if (customer && route.query.contact) return returnProfile.value ?? { name: 'home' }
    return { name: customer ? 'customer-messages' : 'student-messages' }
  })
  const backLabel = computed(() =>
    backTo.value.name === 'home'
      ? 'Liste des étudiants'
      : backTo.value.name === 'public-student'
        ? 'Retour à la fiche'
        : 'Retour aux messages',
  )
  const content = useTemplateRef<HTMLElement>('content')
  onMounted(() => content.value?.focus())
  const thread = shallowRef<Awaited<ReturnType<typeof loadConversation>>>()
  const loading = ref(false)
  const error = ref('')
  const retryable = ref(false)
  const attempt = ref(0)
  const title = computed(() => thread.value?.conversation.counterpart.firstName ?? 'Conversation')
  const notice = computed(() => (thread.value ? notices[thread.value.conversation.status] : ''))

  const showTimes = ref(false)
  const messages = computed(() => {
    let lastDay = ''
    return (
      thread.value?.messages.map((message) => {
        const sent = new Date(message.createdAt)
        const date = day.format(sent)
        const newDay = date !== lastDay
        lastDay = date
        return { ...message, newDay, date, time: time.format(sent) }
      }) ?? []
    )
  })
  const readAt = computed(() => {
    const last = messages.value.at(-1)
    if (!last?.mine || !last.content || !last.readAt) return
    const read = new Date(last.readAt)
    return `Lu le ${day.format(read)} à ${time.format(read)}`
  })

  let start: Touch | undefined
  function startSwipe(event: TouchEvent) {
    start = event.touches.length === 1 ? event.touches[0] : undefined
  }
  function endSwipe(event: TouchEvent) {
    const origin = start
    start = undefined
    const end = event.changedTouches[0]
    // Leave edge navigation, vertical scrolling and pinch gestures to the browser.
    if (!origin || !end || origin.clientX < 24 || origin.identifier !== end.identifier) return
    const distance = end.clientX - origin.clientX
    if (Math.abs(distance) >= 40 && Math.abs(distance) > Math.abs(end.clientY - origin.clientY)) {
      showTimes.value = distance > 0
    }
  }

  watch(
    [conversationId, attempt],
    async ([id], _, onCleanup) => {
      const request = new AbortController()
      onCleanup(() => request.abort())
      thread.value = undefined
      showTimes.value = false
      start = undefined
      loading.value = true
      error.value = ''
      try {
        const result = await loadConversation(id, role, request.signal)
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
    messages,
    readAt,
    showTimes,
    startSwipe,
    endSwipe,
    goBack,
    backTo,
    backLabel,
    thread,
    notice,
    loading,
    error,
    retryable,
    retry: () => attempt.value++,
  }
}
