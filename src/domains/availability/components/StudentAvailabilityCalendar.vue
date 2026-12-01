<template>
  <div class="flex flex-col gap-epolia-lg">
    <AvailabilityWeekStrip
      :selected="selected"
      :today="today"
      :days-with-slots="daysWithSlots"
      @select="select"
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
      :key="`${dayKey(selected)}-${loads}`"
      :day="selected"
      :today="today"
      :slots="selectedSlots"
      @saved="keep"
      @removed="forget"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import AvailabilityDayEditor from '@/domains/availability/components/AvailabilityDayEditor.vue'
import AvailabilityWeekStrip from '@/domains/availability/components/AvailabilityWeekStrip.vue'
import { loadAvailabilities } from '@/domains/availability/api/studentAvailabilitiesApi'
import { addDays, dayKey, startOfWeek } from '@/domains/availability/availabilityDates'
import type { IStudentAvailabilityDto } from '@/domains/availability/models/dtos/studentAvailability.dto'
import { ApiError } from '@/shared/api/apiClient'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'

const today = new Date()
const selected = ref(today)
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

async function load() {
  request?.abort()
  const controller = new globalThis.AbortController()
  request = controller
  status.value = 'loading'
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
}

function forget(id: string) {
  slots.value = slots.value.filter((slot) => slot.id !== id)
}

function select(day: Date) {
  selected.value = day
}

watch(() => dayKey(monday.value), load, { immediate: true })
onBeforeUnmount(() => request?.abort())
</script>
