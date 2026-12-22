<template>
  <div class="flex flex-col gap-epolia-lg">
    <AvailabilityWeekStrip
      :selected="selected"
      :today="today"
      :days-with-slots="daysWithSlots"
      @select="select"
    />
    <BaseAlert
      v-for="row in otherErrors"
      :key="row.key"
      ref="saveAlerts"
      tabindex="-1"
      variant="error"
      announcement="assertive"
      :title="`${dayLabel(row.day)}, de ${row.start} à ${row.end}`"
      :message="row.error"
    />
    <BaseLoader
      v-if="status === 'loading'"
      loading
      show-label
      label="Chargement de vos disponibilités…"
    />
    <div v-else-if="status === 'no-profile'" class="flex flex-col gap-epolia-md">
      <BaseAlert
        variant="info"
        message="Commencez votre profil étudiant pour ajouter vos disponibilités."
      />
      <RouterLink
        :to="{ name: 'student-onboarding' }"
        class="inline-flex min-h-12 items-center justify-center rounded-epolia px-epolia-md font-semibold text-epolia-primary underline focus-visible:outline-2"
        >Commencer mon profil</RouterLink
      >
    </div>
    <div v-else-if="status === 'error'" class="flex flex-col gap-epolia-md">
      <BaseAlert
        variant="error"
        announcement="assertive"
        message="Impossible de charger vos disponibilités."
      />
      <BaseButton label="Réessayer" variant="secondary" @click="load" />
    </div>
    <AvailabilityDayEditor
      v-else
      ref="editor"
      :key="`${dayKey(selected)}-${loads}`"
      :day="selected"
      :today="today"
      :slots="selectedSlots"
      :drafts="selectedDrafts"
      :on-saved="keep"
      :on-removed="forget"
      :track-save="trackSave"
      @discard="discardDraft"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { RouterLink } from 'vue-router'
import AvailabilityDayEditor from '@/domains/availability/components/AvailabilityDayEditor.vue'
import AvailabilityWeekStrip from '@/domains/availability/components/AvailabilityWeekStrip.vue'
import { loadAvailabilities } from '@/domains/availability/api/studentAvailabilitiesApi'
import { addDays, dayKey, dayLabel, startOfWeek } from '@/domains/availability/availabilityDates'
import { useAvailabilitySaves } from '@/domains/availability/composables/useAvailabilitySaves'
import type { IStudentAvailabilityDto } from '@/domains/availability/models/dtos/studentAvailability.dto'
import { ApiError } from '@/shared/api/apiClient'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'

const emit = defineEmits<{ changed: [] }>()
// Read again when a day is chosen: the app can stay open past midnight.
const today = ref(new Date())
const selected = ref(today.value)
const monday = computed(() => startOfWeek(selected.value))
const slots = ref<IStudentAvailabilityDto[]>([])
const status = ref<'loading' | 'ready' | 'no-profile' | 'error'>('loading')
// Counts the loads: a new load opens the day editor again with fresh slots.
const loads = ref(0)
let request: globalThis.AbortController | undefined

// A slot belongs to the day it starts, even when it ends after midnight.
function startDay(slot: IStudentAvailabilityDto) {
  return dayKey(new Date(slot.startsAt))
}

const daysWithSlots = computed(() => new Set(slots.value.map(startDay)))
const selectedSlots = computed(() =>
  slots.value.filter((slot) => startDay(slot) === dayKey(selected.value)),
)

// Keep the dated alert until the editor can show the error on its own row.
const visibleDay = computed(() => (status.value === 'ready' ? dayKey(selected.value) : null))
const { selectedDrafts, otherErrors, trackSave, waitForSaves, discardDraft } =
  useAvailabilitySaves(visibleDay)
const editor = useTemplateRef<InstanceType<typeof AvailabilityDayEditor>>('editor')
const saveAlerts = useTemplateRef<InstanceType<typeof BaseAlert>[]>('saveAlerts')

async function confirmSaves() {
  await waitForSaves()
  await nextTick()
  if (editor.value?.focusSaveError()) return false
  if (!otherErrors.value.length) return true
  saveAlerts.value?.[0]?.$el.focus()
  return false
}

defineExpose({ confirmSaves })

async function load() {
  request?.abort()
  const controller = new globalThis.AbortController()
  request = controller
  status.value = 'loading'
  // A week read before a save ends would show the old times.
  await waitForSaves()
  if (controller.signal.aborted) return
  try {
    const week = await loadAvailabilities(monday.value, addDays(monday.value, 7), controller.signal)
    if (controller.signal.aborted) return
    slots.value = week
    loads.value++
    status.value = 'ready'
  } catch (error) {
    if (controller.signal.aborted) return
    const missingProfile = error instanceof ApiError && error.code === 'STUDENT_PROFILE_NOT_FOUND'
    status.value = missingProfile ? 'no-profile' : 'error'
  }
}

function inLoadedWeek(slot: IStudentAvailabilityDto) {
  const start = new Date(slot.startsAt)
  return start >= monday.value && start < addDays(monday.value, 7)
}

function keep(slot: IStudentAvailabilityDto) {
  const others = slots.value.filter((other) => other.id !== slot.id)
  slots.value = inLoadedWeek(slot)
    ? [...others, slot].sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    : others
  emit('changed')
}

function forget(id: string) {
  slots.value = slots.value.filter((slot) => slot.id !== id)
  emit('changed')
}

function select(day: Date) {
  today.value = new Date()
  selected.value = day
}

watch(() => dayKey(monday.value), load, { immediate: true })
onBeforeUnmount(() => request?.abort())
</script>
