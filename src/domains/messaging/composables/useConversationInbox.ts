import { computed, nextTick, onScopeDispose, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ApiError } from '@/shared/api/apiClient'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { loadInbox } from '@/domains/messaging/api/conversationsApi'
import type { IInboxConversationDto } from '@/domains/messaging/models/dtos/inboxConversation.dto'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'

export function useConversationInbox(role: () => AccountRoleEnum) {
  const auth = useAuthStore()
  const route = useRoute()
  const router = useRouter()
  const list = useTemplateRef<HTMLElement>('list')
  const heading = useTemplateRef<HTMLElement>('heading')
  const feedback = useTemplateRef<HTMLElement>('feedback')
  const active = computed(() => auth.activeProfile === role() && !!auth.user)
  const threadId = computed(() => route.params.conversationId)
  const items = shallowRef<IInboxConversationDto[]>([])
  const nextCursor = ref<string | null>(null)
  const loading = ref(false)
  const failed = ref(false)
  let request: AbortController | undefined
  let loaded = false

  function cancel() {
    request?.abort()
    request = undefined
    loading.value = false
  }
  onScopeDispose(cancel)

  function clearPages() {
    items.value = []
    nextCursor.value = null
    loaded = false
    failed.value = false
  }

  function reconcileThread(detail: IInboxConversationDto | null) {
    if (!active.value || !threadId.value) return
    // A failed detail read cannot confirm which names are still visible.
    if (!detail) {
      clearPages()
      return
    }
    if (detail.id !== threadId.value) return
    items.value = items.value.map((row) => (row.id === detail.id ? detail : row))
  }

  async function load() {
    if (!active.value || threadId.value || request || (loaded && !nextCursor.value)) return
    request = new AbortController()
    const { signal } = request
    const retry = failed.value
    loading.value = true
    failed.value = false
    const previous = items.value.length
    try {
      const page = await loadInbox(role(), nextCursor.value, signal)
      if (signal.aborted) return
      const rows = new Map(items.value.map((item) => [item.id, item]))
      for (const item of page.items) rows.set(item.id, item)
      items.value = Array.from(rows.values())
      nextCursor.value = page.nextCursor
      loaded = true
    } catch (error) {
      if (signal.aborted) return
      if (error instanceof ApiError && [401, 403].includes(error.status)) clearPages()
      failed.value = true
    } finally {
      if (!signal.aborted) {
        request = undefined
        loading.value = false
        await nextTick()
        if (!signal.aborted && !threadId.value && active.value) {
          if (failed.value) feedback.value?.focus()
          else if (previous || retry)
            (list.value?.querySelectorAll('a')[previous] ?? heading.value)?.focus()
        }
      }
    }
  }

  // The parent route retains the pages only while this account is in this space.
  watch(
    [role, active, threadId],
    async ([space, enabled, id], [oldSpace, , previousId]) => {
      cancel()
      if (!enabled || oldSpace !== space) clearPages()
      // A replacement session may default to the other space without a navigation.
      if (
        !enabled &&
        auth.hasBothProfiles &&
        (route.name === 'customer-messages' ||
          route.name === 'student-messages' ||
          route.name === 'customer-conversation' ||
          route.name === 'student-conversation')
      ) {
        const name =
          auth.activeProfile === AccountRoleEnum.Student ? 'student-messages' : 'customer-messages'
        void router.replace({ name })
      }
      if (!enabled || id) return
      if (!loaded) void load()
      await nextTick()
      // Arrow keys should keep working after switching inboxes.
      if (oldSpace !== space && heading.value?.contains(document.activeElement)) {
        heading.value.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus()
        return
      }
      const previous = items.value.findIndex((item) => item.id === previousId)
      const target = list.value?.querySelectorAll('a')[previous] ?? heading.value
      target?.focus()
    },
    { immediate: true },
  )

  return { active, threadId, items, nextCursor, loading, failed, load, reconcileThread }
}
