import { computed, nextTick, ref, toRef, watch } from 'vue'
import type { useStudentDirectory } from '@/domains/profile/composables/useStudentDirectory'
import type {
  IDirectoryMarker,
  IDirectoryViewport,
  MapPanelTypes,
} from '@/domains/profile/models/types/directoryMap.types'

export function useDirectoryExplorer(directory: ReturnType<typeof useStudentDirectory>) {
  const {
    mapVisit,
    viewport,
    markers,
    loading,
    visibleStudents,
    hasMore,
    placedCount,
    failed,
    activeQuery,
    changeArea,
  } = directory
  const visit = mapVisit.value!
  const panel = toRef(visit, 'panel')
  const selectedId = toRef(visit, 'selectedId')
  const highlightedId = ref<string>()
  const selection = computed(() =>
    markers.value.find((marker) =>
      marker.students.some((student) => student.userId === selectedId.value),
    ),
  )
  const list = ref<HTMLElement | null>(null)
  const back = ref<HTMLButtonElement | null>(null)
  const handle = ref<HTMLButtonElement | null>(null)
  let trigger: HTMLElement | null = null

  const resultLabel = computed(() => {
    const count = visibleStudents.value.length
    if (loading.value && !count) return 'Chargement…'
    if (failed.value && !count) return 'Impossible de charger la liste.'
    if (!count && !hasMore.value && !viewport.value) return 'Liste des étudiants'
    if (!count && !hasMore.value) return 'Aucun étudiant dans cette zone'
    const singular = count === 1 && !hasMore.value
    const amount =
      String(count) + (hasMore.value ? '+' : '') + (singular ? ' étudiant' : ' étudiants')
    return amount + (viewport.value ? ' dans cette zone' : singular ? ' trouvé' : ' trouvés')
  })
  const coverage = computed(() => {
    const count = visibleStudents.value.length
    if (count === placedCount.value) return ''
    if (!placedCount.value) return '0 étudiant sur la carte'
    return (
      placedCount.value +
      ' sur ' +
      count +
      (placedCount.value === 1 ? ' apparaît' : ' apparaissent') +
      ' sur la carte'
    )
  })

  function select(marker: IDirectoryMarker, event: MouseEvent) {
    trigger = event.currentTarget as HTMLElement
    highlightedId.value = undefined
    selectedId.value = marker.students[0]?.userId
  }
  async function dismiss() {
    selectedId.value = undefined
    await nextTick()
    const target = trigger?.isConnected ? trigger : back.value
    target?.focus({ preventScroll: true })
  }
  function showMap() {
    changePanel('map')
    handle.value?.focus({ preventScroll: true })
  }
  function changePanel(next: MapPanelTypes) {
    panel.value = next
    selectedId.value = undefined
  }
  function move(next?: IDirectoryViewport) {
    // Opening the preview resizes the map without changing the chosen area.
    const current = viewport.value
    if (
      selectedId.value &&
      current &&
      next &&
      Math.abs(next.zoom - current.zoom) < 1e-6 &&
      next.center.every((v, i) => Math.abs(v - current.center[i]!) < 1e-6)
    )
      return
    selectedId.value = undefined
    changeArea(next)
  }
  function background() {
    if (selection.value) return dismiss()
    if (panel.value === 'half') changePanel('map')
  }

  let startY = 0
  let dragged = false
  function toggleList(event: MouseEvent) {
    if (dragged && event.detail) return
    changePanel(panel.value === 'list' ? 'half' : 'list')
  }
  function startDrag(event: PointerEvent) {
    dragged = false
    startY = event.clientY
    const handle = event.currentTarget as HTMLElement
    handle.setPointerCapture(event.pointerId)
  }
  function finishDrag(event: PointerEvent) {
    const delta = event.clientY - startY
    if (Math.abs(delta) < 28) return
    dragged = true
    if (delta < 0) changePanel(panel.value === 'map' ? 'half' : 'list')
    else changePanel(panel.value === 'list' ? 'half' : 'map')
    event.preventDefault()
  }

  watch([activeQuery, viewport], () => {
    highlightedId.value = undefined
    selectedId.value = undefined
    visit.scrollTop = 0
    visit.viewport = viewport.value
    if (list.value) list.value.scrollTop = 0
  })
  watch(
    [loading, list],
    ([pending, element]) => {
      if (!pending && element && !failed.value) {
        if (!selection.value) selectedId.value = undefined
        element.scrollTop = visit.scrollTop
      }
    },
    { flush: 'post', immediate: true },
  )
  function saveScroll() {
    if (list.value && !loading.value) visit.scrollTop = list.value.scrollTop
  }
  return {
    panel,
    selectedId,
    selection,
    highlightedId,
    list,
    back,
    resultLabel,
    coverage,
    select,
    dismiss,
    move,
    background,
    showMap,
    handle,
    startDrag,
    finishDrag,
    toggleList,
    saveScroll,
  }
}
