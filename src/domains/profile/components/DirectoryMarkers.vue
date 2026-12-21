<template>
  <button
    v-for="pin in pins"
    :key="pin.marker.city"
    type="button"
    :aria-label="
      pin.points.length > 1
        ? 'Zoomer sur ' + pin.count + ' étudiants'
        : pin.marker.city + ', ' + pin.marker.label
    "
    :aria-pressed="pin.points.length === 1 ? pin.selected : undefined"
    :class="{ highlight: pin.highlighted }"
    class="location absolute grid min-h-12 min-w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-epolia-primary"
    :style="{
      left: 'clamp(3.5rem,' + pin.x + 'px, 100% - 3.5rem)',
      top: 'clamp(1.5rem,' + pin.y + 'px, 100% - 2.75rem)',
    }"
    @click="pin.points.length > 1 ? emit('zoom', pin.points) : emit('select', pin.marker, $event)"
  >
    <span
      class="rounded-full bg-epolia-page px-3 py-2 text-sm leading-tight font-bold whitespace-nowrap text-epolia-text shadow-md"
      >{{ pin.points.length > 1 ? pin.count + ' étudiants' : pin.marker.label }}</span
    >
  </button>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { projectMarkers } from '@/domains/profile/composables/useDirectoryMarkers'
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
const emit = defineEmits<{
  select: [marker: IDirectoryMarker, event: globalThis.MouseEvent]
  zoom: [points: MapPointTypes[]]
}>()
const pins = computed(() =>
  projectMarkers(props.markers, props.project, props.selectedId, props.highlightedId),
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
