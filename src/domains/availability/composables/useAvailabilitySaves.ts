import { computed, shallowReactive, type Ref } from 'vue'
import { dayKey } from '@/domains/availability/availabilityDates'
import type { ISlotRow } from '@/domains/availability/models/slotRow'

export function useAvailabilitySaves(visibleDay: Ref<string | null>) {
  const pending = new Set<Promise<void>>()
  // Keep the actual reactive rows so returning during a save observes its outcome.
  const drafts = shallowReactive(new Set<ISlotRow>())
  const onSelectedDay = (row: ISlotRow) => dayKey(row.day) === visibleDay.value
  const selectedDrafts = computed(() => [...drafts].filter(onSelectedDay))
  const otherErrors = computed(() =>
    [...drafts].filter((row) => row.status === 'error' && !onSelectedDay(row)),
  )

  function trackSave(row: ISlotRow, save: Promise<void>) {
    drafts.add(row)
    pending.add(save)
    void save.finally(() => {
      pending.delete(save)
      if (row.status !== 'error') drafts.delete(row)
    })
  }

  async function waitForSaves() {
    while (pending.size) await Promise.allSettled([...pending])
  }

  function discardDraft(row: ISlotRow) {
    drafts.delete(row)
  }

  return { selectedDrafts, otherErrors, trackSave, waitForSaves, discardDraft }
}
