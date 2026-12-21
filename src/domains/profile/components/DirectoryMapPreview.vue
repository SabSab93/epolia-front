<template>
  <section
    class="preview @container overflow-auto rounded-3xl bg-epolia-page shadow-lg"
    aria-label="Aperçu de la commune"
    @touchstart.passive="trackStart"
    @touchend.passive="trackEnd"
  >
    <div class="flex flex-wrap items-center border-b border-epolia-secondary-active ps-epolia-md">
      <BaseTitle
        level="h2"
        class="min-w-0 flex-1 text-epolia-title-xs! font-extrabold! [font-stretch:100%]!"
        >{{ marker.city }}</BaseTitle
      >
      <template v-if="marker.students.length > 1">
        <button
          type="button"
          aria-label="Étudiant précédent"
          :aria-disabled="index === 0"
          @click="step(-1)"
        >
          <BaseIcon :icon="PreviousIcon" />
        </button>
        <span class="text-epolia-body-small font-medium" aria-live="polite"
          >{{ index + 1 }} sur {{ marker.students.length }}</span
        >
        <button
          type="button"
          aria-label="Étudiant suivant"
          :aria-disabled="index === marker.students.length - 1"
          @click="step(1)"
        >
          <BaseIcon :icon="NextIcon" />
        </button>
      </template>
      <button ref="closeButton" type="button" aria-label="Fermer l’aperçu" @click="emit('close')">
        <BaseIcon :icon="CloseIcon" />
      </button>
    </div>
    <RouterLink
      v-if="student"
      :to="{ name: 'public-student', params: { userId: student.userId } }"
      class="block rounded-3xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-epolia-primary"
    >
      <StudentResultCard :student="student" :query="query" class="ring-0" />
    </RouterLink>
  </section>
</template>
<script setup lang="ts">
import { computed, onMounted, useTemplateRef } from 'vue'
import PreviousIcon from '~icons/material-symbols/chevron-left-rounded'
import NextIcon from '~icons/material-symbols/chevron-right-rounded'
import CloseIcon from '~icons/material-symbols/close-rounded'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'
import StudentResultCard from '@/domains/profile/components/StudentResultCard.vue'
import type { IDirectoryMarker } from '@/domains/profile/models/types/directoryMap.types'

const props = defineProps<{ marker: IDirectoryMarker; selectedId: string; query: string }>()
const emit = defineEmits<{ close: []; select: [userId: string] }>()
const closeButton = useTemplateRef('closeButton')
const index = computed(() =>
  props.marker.students.findIndex((item) => item.userId === props.selectedId),
)
const student = computed(() => props.marker.students[index.value])
function step(delta: number) {
  const next = props.marker.students[index.value + delta]
  if (next) emit('select', next.userId)
}
let start: globalThis.Touch | undefined
function trackStart(event: globalThis.TouchEvent) {
  start = event.touches.length === 1 ? event.touches[0] : undefined
}
function trackEnd(event: globalThis.TouchEvent) {
  const end = event.changedTouches[0]
  if (!start || !end) return
  const dx = end.clientX - start.clientX
  if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(end.clientY - start.clientY))
    step(dx < 0 ? 1 : -1)
  start = undefined
}
onMounted(() => closeButton.value?.focus({ preventScroll: true }))
</script>
<style scoped>
.preview button {
  display: grid;
  place-items: center;
  min-height: 3rem;
  min-width: 3rem;
  border-radius: 50%;
}
.preview button[aria-disabled='true'] {
  opacity: 0.4;
}
</style>
