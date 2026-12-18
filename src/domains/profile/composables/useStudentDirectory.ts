import { ApiError } from '@/shared/api/apiClient'
import { nextTick, onScopeDispose, ref, watch } from 'vue'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { loadStudentPage } from '@/domains/profile/api/studentDirectoryApi'
import type { IStudentResultDto } from '@/domains/profile/models/dtos/studentDirectory.dto'

export function useStudentDirectory() {
  const auth = useAuthStore()
  const students = ref<IStudentResultDto[]>([])
  const nextCursor = ref<string | null>(null)
  const loading = ref(false)
  const failed = ref(false)
  const searchText = ref('')
  const activeQuery = ref('')
  const searchError = ref('')
  let request: AbortController | undefined

  function submitSearch() {
    const text = searchText.value.trim().replace(/\s+/g, ' ')
    if (text && text.normalize('NFD').replace(/\p{M}/gu, '').length < 3) {
      searchError.value = 'Saisissez au moins 3 caractères.'
      return
    }
    if (loading.value && text === activeQuery.value) return
    activeQuery.value = text
    return reload()
  }

  watch(
    searchText,
    (value) => {
      searchError.value = ''
      if (!value.trim() && activeQuery.value) submitSearch()
    },
    { flush: 'sync' },
  )

  function reload() {
    request?.abort()
    request = new AbortController()
    students.value = []
    nextCursor.value = null
    return load(request.signal)
  }

  async function load(signal: AbortSignal) {
    failed.value = false
    loading.value = true
    try {
      const cursor = nextCursor.value
      const page = await loadStudentPage(signal, cursor, activeQuery.value)
      if (signal.aborted) return
      if (!cursor) students.value = []
      const seen = new Set(students.value.map((student) => student.userId))
      students.value.push(...page.items.filter((student) => !seen.has(student.userId)))
      nextCursor.value = page.nextCursor
      return true
    } catch (error) {
      if (signal.aborted) return
      if (error instanceof ApiError && error.status === 400) nextCursor.value = null
      failed.value = true
    } finally {
      if (!signal.aborted) loading.value = false
    }
  }

  function loadMore() {
    if (!request || loading.value || (!nextCursor.value && !failed.value)) return
    return load(request.signal)
  }

  void reload()
  watch(
    () => auth.user?.id,
    (id, previous) => {
      // The public page can already be in use when startup authentication finishes.
      if (!previous && id && auth.isRestoring) return
      activeQuery.value = ''
      searchText.value = ''
      reload()
    },
    { flush: 'sync' },
  )
  onScopeDispose(() => request?.abort())
  const rows = ref<HTMLUListElement | null>(null)
  const empty = ref<HTMLElement | null>(null)
  const continuing = ref(false)

  async function continueReading(event: MouseEvent) {
    if (loading.value || continuing.value) return
    const control = event.currentTarget
    const previous = nextCursor.value ? students.value.length : 0
    continuing.value = true
    const completed = await loadMore()
    await nextTick()
    if (completed && document.activeElement === control && !loading.value) {
      const list = rows.value
      const row =
        list?.children.item(previous) ?? (!nextCursor.value ? list?.lastElementChild : null)
      const target = row?.querySelector('a') ?? empty.value
      target?.focus()
    }
    continuing.value = false
  }
  return {
    students,
    nextCursor,
    loading,
    failed,
    reload,
    rows,
    empty,
    continuing,
    continueReading,
    searchText,
    activeQuery,
    searchError,
    submitSearch,
  }
}
