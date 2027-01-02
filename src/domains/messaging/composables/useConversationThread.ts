import { computed, ref, shallowRef, watch, onMounted, useTemplateRef } from 'vue'
import { useRoute } from 'vue-router'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthLayout } from '@/domains/auth/composables/useAuthLayout'
import { useContactReturn } from '@/domains/auth/composables/useContactReturn'
import { newCreationKey } from '@/shared/lib/newCreationKey'
import {
  loadConversation,
  loadPreviousMessages,
  sendMessage,
  withdrawMessage,
} from '@/domains/messaging/api/conversationsApi'
import { ApiError } from '@/shared/api/apiClient'

const notices = {
  ACCOUNT_SUSPENDED: 'Compte suspendu. Vous pouvez relire vos messages.',
  EXCHANGES_SUSPENDED: 'Échanges suspendus. Vous pouvez relire vos messages.',
  UNAVAILABLE: 'Compte indisponible. Vous pouvez relire vos messages.',
  OPEN: '',
}
const day = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' })
const time = new Intl.DateTimeFormat('fr-FR', { timeStyle: 'short' })

export function useConversationThread(
  conversationId: () => string,
  role: AccountRoleEnum,
  invalidateInbox: () => void,
) {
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
  const notice = computed(() => (thread.value ? notices[thread.value.conversation.status] : ''))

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

  const draft = ref('')
  const actionError = ref('')
  const historyError = ref('')
  const busy = ref<'send' | 'withdraw' | 'history'>()
  const announcement = ref('')
  let pending: { content: string; key: string } | undefined
  let currentSignal: AbortSignal

  function denied(cause: unknown) {
    if (!(cause instanceof ApiError && [401, 403, 404].includes(cause.status))) return false
    thread.value = undefined
    draft.value = ''
    pending = undefined
    retryable.value = false
    error.value = 'Cette conversation n’est plus disponible.'
    return true
  }

  async function loadEarlier() {
    const current = thread.value
    if (!current?.nextCursor || busy.value) return
    const signal = currentSignal
    busy.value = 'history'
    historyError.value = ''
    try {
      const page = await loadPreviousMessages(
        current.conversation.id,
        role,
        current.nextCursor,
        signal,
      )
      if (signal.aborted) return
      const ids = new Set(current.messages.map((message) => message.id))
      if (
        page.messages.some((message) => ids.has(message.id)) ||
        (page.messages.length &&
          Date.parse(page.messages.at(-1)!.createdAt) > Date.parse(current.messages[0]!.createdAt))
      )
        throw new Error('Unexpected history page')
      thread.value = {
        ...current,
        nextCursor: page.nextCursor,
        messages: [...page.messages, ...current.messages],
      }
    } catch (cause) {
      if (!signal.aborted && !denied(cause))
        historyError.value = 'Impossible de charger les messages précédents. Réessayez.'
    } finally {
      if (!signal.aborted) busy.value = undefined
    }
  }

  watch(draft, () => {
    actionError.value = ''
  })

  async function send() {
    const current = thread.value
    const content = draft.value.trim()
    if (!current || notice.value || busy.value || !content) return
    const signal = currentSignal
    busy.value = 'send'
    actionError.value = ''
    announcement.value = ''
    // Even a lost response may have changed the server's preview and sort order.
    invalidateInbox()
    try {
      if (pending?.content !== content) pending = { key: newCreationKey(), content }
      const saved = await sendMessage(current.conversation.id, role, pending.key, content, signal)
      if (signal.aborted) return
      const updated = current.messages.filter((item) => item.id !== saved.id)
      updated.push(saved)
      thread.value = { ...current, messages: updated }
      pending = undefined
      draft.value = ''
      announcement.value = saved.content === null ? 'Message retiré.' : 'Message envoyé.'
    } catch (cause) {
      if (signal.aborted) return
      if (cause instanceof ApiError) {
        if (cause.code === 'FIRST_MESSAGE_REQUIRED') {
          actionError.value = 'Attendez un premier message avant de répondre.'
          return
        }
        if (cause.code === 'STUDENT_PROFILE_NOT_FOUND' || cause.code === 'MESSAGING_UNAVAILABLE') {
          actionError.value = 'L’envoi est indisponible. Réessayez plus tard.'
          return
        }
        if (denied(cause)) return
        if (cause.status === 429) {
          actionError.value = 'Votre brouillon est conservé. Réessayez dans un instant.'
          return
        }
        if (cause.code === 'MESSAGE_CONFLICT') {
          pending = undefined
          actionError.value = 'Vérifiez la conversation avant de renvoyer votre message.'
          return
        }
        if (cause.status === 400) {
          actionError.value = 'Vérifiez votre texte puis réessayez.'
          return
        }
      }
      actionError.value = 'Envoi non confirmé. Réessayez avec le même message.'
    } finally {
      if (!signal.aborted) busy.value = undefined
    }
  }

  async function withdraw(id: string) {
    const current = thread.value
    const message = current?.messages.find((item) => item.id === id)
    if (!current || busy.value || !message?.mine || !message.withdrawUntil) return
    const signal = currentSignal
    busy.value = 'withdraw'
    actionError.value = ''
    announcement.value = ''
    invalidateInbox()
    try {
      await withdrawMessage(current.conversation.id, role, id, signal)
      if (signal.aborted) return
      const removed = { id, createdAt: message.createdAt, mine: true, content: null }
      thread.value = {
        ...current,
        messages: current.messages.map((item) => (item.id === id ? removed : item)),
      }
      announcement.value = 'Message retiré.'
    } catch (cause) {
      if (signal.aborted || denied(cause)) return
      if (cause instanceof ApiError && cause.code === 'WITHDRAWAL_EXPIRED') {
        actionError.value = 'Le délai pour retirer ce message est passé.'
        thread.value = {
          ...current,
          messages: current.messages.map((item) =>
            item.id === id ? { ...item, withdrawUntil: undefined } : item,
          ),
        }
      } else {
        actionError.value = 'Retrait non confirmé. Réessayez.'
      }
    } finally {
      if (!signal.aborted) busy.value = undefined
    }
  }

  watch(
    [conversationId, attempt],
    async ([id], _, onCleanup) => {
      const controller = new AbortController()
      currentSignal = controller.signal
      const { signal } = controller
      onCleanup(() => controller.abort())
      thread.value = undefined
      pending = undefined
      draft.value = ''
      busy.value = undefined
      actionError.value = ''
      historyError.value = ''
      announcement.value = ''
      loading.value = true
      error.value = ''
      try {
        const result = await loadConversation(id, role, signal)
        if (!signal.aborted) thread.value = result
      } catch (cause) {
        if (signal.aborted || denied(cause)) return
        retryable.value = true
        error.value = 'Impossible de charger la conversation. Réessayez.'
      } finally {
        if (!signal.aborted) loading.value = false
      }
    },
    { immediate: true, flush: 'sync' },
  )
  return {
    messages,
    readAt,
    goBack,
    backTo,
    backLabel,
    thread,
    notice,
    loading,
    error,
    retryable,
    retry: () => attempt.value++,
    loadEarlier,
    draft,
    actionError,
    historyError,
    busy,
    announcement,
    send,
    withdraw,
  }
}
