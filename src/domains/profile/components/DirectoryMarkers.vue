<template>
  <button
    v-for="pin in pins"
    :key="pin.marker.city"
    type="button"
    :aria-label="pin.marker.city + ', ' + pin.marker.label"
    :aria-pressed="pin.selected"
    :class="{ highlight: pin.highlighted }"
    class="location absolute grid min-h-12 min-w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-epolia-primary"
    :style="{ left: pin.position[0] + 'px', top: pin.position[1] + 'px' }"
    @click="emit('select', pin.marker, $event)"
  >
    <span
      class="rounded-full bg-epolia-page px-3 py-2 text-sm leading-tight font-bold whitespace-nowrap text-epolia-text shadow-md"
      >{{ pin.marker.label }}</span
    >
  </button>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import type {
  IDirectoryMarker,
  MapPointTypes,
} from '@/domains/profile/models/types/directoryMap.types'

const props = defineProps<{
  markers: IDirectoryMarker[]
  project: (point: MapPointTypes) => number[] | null
  selectedId?: string
  highlightedId?: string
}>()
const emit = defineEmits<{ select: [marker: IDirectoryMarker, event: globalThis.MouseEvent] }>()
const pins = computed(() =>
  props.markers.flatMap((marker) => {
    const position = props.project(marker.point)
    if (!position) return []
    const selected = marker.students.some((student) => student.userId === props.selectedId)
    const highlighted = marker.students.some((student) => student.userId === props.highlightedId)
    return [{ marker, position, selected, highlighted }]
  }),
)
</script>
<style scoped>
.location:is(:hover, :focus-visible, .highlight, [aria-pressed='true']) {
  z-index: 1;
}
.location:is(:hover, :focus-visible, .highlight, [aria-pressed='true']) span {
  color: var(--color-epolia-page);
  background: var(--color-epolia-text);
  outline: 2px solid var(--color-epolia-page);
}
</style>
