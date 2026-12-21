import { ApiError } from '@/shared/api/apiClient'
import { computed, nextTick, onScopeDispose, ref, watch } from 'vue'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { loadStudentPage } from '@/domains/profile/api/studentDirectoryApi'
import type { IStudentResultDto } from '@/domains/profile/models/dtos/studentDirectory.dto'
import { useDirectoryMarkers } from '@/domains/profile/composables/useDirectoryMarkers'
import type {
  IDirectoryMapVisit,
  IDirectoryViewport,
} from '@/domains/profile/models/types/directoryMap.types'
import { useDirectoryVisitStore } from '@/domains/profile/stores/useDirectoryVisitStore'

export function useStudentDirectory() {
  const auth = useAuthStore()
  const visits = useDirectoryVisitStore()
  const saved = visits.take()
  const rows = ref<HTMLUListElement | null>(null)
  let pages = 0
  const students = ref<IStudentResultDto[]>([])
  const nextCursor = ref<string | null>(null)
  const loading = ref(false)
  const failed = ref(false)
  const searchText = ref(saved.query)
  const activeQuery = ref(saved.query)
  const searchError = ref('')
  let request: AbortController | undefined

  const searchForm = ref<HTMLFormElement | null>(null)
  const quickSearchRow = ref<HTMLDivElement | null>(null)
  const expanded = ref(saved.expanded)
  const mapVisit = ref(saved.map)
  const viewport = ref(saved.map?.viewport)
  const visibleStudents = computed(() =>
    expanded.value || activeQuery.value ? students.value : students.value.slice(0, 10),
  )
  const { markers, points, placedCount } = useDirectoryMarkers(visibleStudents, activeQuery)
  const hasHiddenRows = computed(() => visibleStudents.value.length < students.value.length)
  const hasMore = computed(() => hasHiddenRows.value || Boolean(nextCursor.value))
  const resultCount = computed(() => {
    const count = students.value.length
    if (count === 1 && !nextCursor.value) return '1 étudiant trouvé'
    return `${count}${nextCursor.value ? '+' : ''} étudiants trouvés`
  })

  function changeArea(view?: IDirectoryViewport) {
    if (view?.bounds === viewport.value?.bounds) return
    viewport.value = view
    expanded.value = Boolean(view)
    return reload()
  }

  function toggleQuickSearch(need: string) {
    searchText.value = activeQuery.value === need ? '' : need
    if (searchText.value) return submitSearch()
  }

  // Reveal the selected button without moving the page away from the restored result.
  watch(
    [quickSearchRow, activeQuery],
    ([row]) => {
      const selected = row?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
      if (!row || !selected) return
      const { offsetLeft, offsetWidth } = selected
      if (
        offsetLeft < row.scrollLeft ||
        offsetLeft + offsetWidth > row.scrollLeft + row.clientWidth
      )
        row.scrollLeft = offsetLeft - (row.clientWidth - offsetWidth) / 2
    },
    { flush: 'post' },
  )

  function clearSearch() {
    searchText.value = ''
    searchForm.value?.querySelector('input')?.focus()
  }

  function submitSearch() {
    const text = searchText.value.trim().replace(/\s+/g, ' ')
    if (text && text.normalize('NFD').replace(/\p{M}/gu, '').length < 3) {
      searchError.value = 'Saisissez au moins 3 caractères.'
      return
    }
    if (loading.value && text === activeQuery.value) return
    expanded.value = Boolean(viewport.value)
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

  function reload(restore = false) {
    request?.abort()
    request = new AbortController()
    students.value = []
    nextCursor.value = null
    return load(request.signal, restore)
  }

  async function load(signal: AbortSignal, restore = false) {
    failed.value = false
    loading.value = true
    try {
      if (!nextCursor.value) pages = 0
      const seen = new Set(students.value.map((student) => student.userId))
      do {
        const cursor = nextCursor.value
        const page = await loadStudentPage(
          signal,
          cursor,
          activeQuery.value,
          viewport.value?.bounds,
        )
        if (signal.aborted) return
        if (!cursor) {
          students.value = []
          seen.clear()
        }
        for (const student of page.items) {
          if (!seen.has(student.userId)) students.value.push(student)
          seen.add(student.userId)
        }
        pages++
        nextCursor.value = page.nextCursor
      } while (
        restore &&
        nextCursor.value &&
        pages < saved.pages &&
        (saved.map || !seen.has(saved.lastVisibleId))
      )
    } catch (error) {
      if (signal.aborted) return
      if (error instanceof ApiError && error.status === 400) nextCursor.value = null
      failed.value = true
      return
    } finally {
      if (!signal.aborted) loading.value = false
    }
    if (restore && !saved.map && saved.studentId) {
      await nextTick()
      if (!signal.aborted) restorePosition()
    }
    return true
  }

  function loadMore() {
    if (!request || loading.value || (!nextCursor.value && !failed.value)) return
    return load(request.signal)
  }

  function rememberPosition(profileId?: string, map?: IDirectoryMapVisit) {
    const links = Array.from(rows.value?.querySelectorAll('a') ?? [])
    const visible = links.filter((item) => {
      const { top, bottom } = item.getBoundingClientRect()
      return bottom > 0 && top < globalThis.innerHeight
    })
    const link = profileId ? links.find((item) => item.dataset.studentId === profileId) : visible[0]
    // The viewport may straddle two pages, even if the selected link is on the first.
    const studentId = link?.dataset.studentId ?? ''
    visits.visit = {
      map,
      query: activeQuery.value,
      expanded: expanded.value,
      studentId,
      lastVisibleId: visible.at(-1)?.dataset.studentId ?? studentId,
      top: link?.getBoundingClientRect().top ?? 0,
      pages: link || map ? pages : 1,
    }
  }

  function restorePosition() {
    const main = rows.value?.closest('main')
    if (!main || (document.activeElement !== main && document.activeElement !== document.body))
      return
    const link = rows.value?.querySelector<HTMLAnchorElement>(
      '[data-student-id="' + saved.studentId + '"]',
    )
    const scroller = main.scrollHeight > main.clientHeight ? main : document.scrollingElement
    if (!link) {
      if (scroller) scroller.scrollTop = 0
      return
    }
    if (scroller) scroller.scrollTop += link.getBoundingClientRect().top - saved.top
    link.focus({ preventScroll: true })
    // Rotation or a shorter card can put the old position outside the viewport.
    const { top, bottom } = link.getBoundingClientRect()
    const visibleBottom = Math.min(globalThis.innerHeight, main.getBoundingClientRect().bottom)
    if (bottom <= 0 || top >= visibleBottom) link.scrollIntoView({ block: 'nearest' })
  }

  void reload(true)
  watch(
    () => auth.user?.id,
    (id, previous) => {
      // The public page can already be in use when startup authentication finishes.
      if (!previous && id && auth.isRestoring) return
      mapVisit.value = undefined
      viewport.value = undefined
      expanded.value = false
      activeQuery.value = ''
      searchText.value = ''
      reload()
    },
    { flush: 'sync' },
  )
  onScopeDispose(() => request?.abort())
  const empty = ref<HTMLElement | null>(null)
  const continuing = ref(false)

  async function continueReading(event: MouseEvent) {
    if (loading.value || continuing.value) return
    const control = event.currentTarget
    const reveal = hasHiddenRows.value
    const previous = hasMore.value ? visibleStudents.value.length : 0
    continuing.value = true
    if (hasMore.value) expanded.value = true
    const completed = reveal || (await loadMore())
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
    markers,
    points,
    placedCount,
    mapVisit,
    viewport,
    changeArea,
    students,
    visibleStudents,
    nextCursor,
    hasMore,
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
    searchForm,
    quickSearchRow,
    toggleQuickSearch,
    submitSearch,
    resultCount,
    clearSearch,
    rememberPosition,
  }
}
