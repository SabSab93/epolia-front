import { ref, watch, computed, useTemplateRef, onMounted } from 'vue'
import { loadPublicStudent } from '@/domains/profile/api/studentDirectoryApi'
import type { IPublicStudentDto } from '@/domains/profile/models/dtos/studentDirectory.dto'

export function usePublicStudentProfile(userId: () => string) {
  const profile = ref<IPublicStudentDto | null>(null)
  const loading = ref(true)
  const failed = ref(false)
  const attempt = ref(0)

  watch(
    [userId, attempt],
    async ([id], _, onCleanup) => {
      const request = new AbortController()
      onCleanup(() => request.abort())
      loading.value = true
      failed.value = false
      profile.value = null
      try {
        const result = await loadPublicStudent(id, request.signal)
        if (!request.signal.aborted) profile.value = result
      } catch {
        if (!request.signal.aborted) failed.value = true
      } finally {
        if (!request.signal.aborted) loading.value = false
      }
    },
    { immediate: true, flush: 'sync' },
  )

  const content = useTemplateRef<HTMLElement>('content')
  const identity = computed(() => profile.value?.publicIdentity)
  const initials = computed(() =>
    identity.value
      ? (Array.from(identity.value.firstName)[0] + identity.value.lastNameInitial).toUpperCase()
      : '',
  )
  function focusProfile() {
    content.value?.focus()
    content.value?.scrollIntoView?.({ block: 'start' })
  }
  onMounted(focusProfile)
  watch(loading, (busy) => {
    if (busy) focusProfile()
  })
  return { profile, content, identity, initials, loading, failed, retry: () => attempt.value++ }
}
