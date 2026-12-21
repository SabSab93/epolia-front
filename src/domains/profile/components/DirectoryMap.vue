<template>
  <section
    class="map relative isolate min-h-0 overflow-hidden bg-epolia-secondary-hover"
    aria-label="Carte des communes"
  >
    <div
      ref="target"
      class="absolute inset-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-epolia-primary"
      :inert="failed"
      tabindex="0"
      aria-label="Carte interactive"
    ></div>
    <template v-if="!failed">
      <slot :project="project" :zoom-to="zoomTo" />
      <div
        class="absolute right-epolia-sm top-epolia-sm z-10 grid rounded-2xl bg-epolia-page shadow-md"
      >
        <button type="button" aria-label="Zoom avant" @click="zoom(1)">
          <BaseIcon :icon="PlusIcon" />
        </button>
        <button
          type="button"
          class="border-t border-epolia-border"
          aria-label="Zoom arrière"
          @click="zoom(-1)"
        >
          <BaseIcon :icon="MinusIcon" />
        </button>
      </div>
      <div
        class="credits absolute inset-x-1 bottom-1 z-10 flex flex-wrap items-end justify-between gap-1"
      >
        <span class="flex items-center gap-1"
          ><img src="@/assets/svg/home/location.svg" alt="" class="size-3" />Centre des
          communes</span
        >
        <span
          ><a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer"
            >© OpenMapTiles</a
          >
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
            >© OpenStreetMap</a
          ></span
        >
      </div>
    </template>
    <div
      v-else
      ref="fallback"
      class="absolute inset-0 grid place-content-center justify-items-center gap-epolia-sm overflow-auto bg-epolia-secondary-hover"
    >
      <p role="status">Carte indisponible</p>
      <BaseButton label="Réessayer" variant="secondary" class="rounded-full" @click="retry" />
    </div>
  </section>
</template>
<script setup lang="ts">
import 'ol/ol.css'
import { useTemplateRef, watch, nextTick } from 'vue'
import PlusIcon from '~icons/material-symbols/add'
import MinusIcon from '~icons/material-symbols/remove'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import { useDirectoryMap } from '@/domains/profile/composables/useDirectoryMap'
import type {
  MapPointTypes,
  IDirectoryViewport,
} from '@/domains/profile/models/types/directoryMap.types'

const props = defineProps<{ points: MapPointTypes[]; viewport?: IDirectoryViewport }>()
const emit = defineEmits<{ move: [view: IDirectoryViewport]; background: [] }>()
const target = useTemplateRef('target')
const { failed, project, zoom, zoomTo, retry } = useDirectoryMap(
  target,
  () => props.points,
  () => props.viewport,
  (value) => emit('move', value),
  () => emit('background'),
)
const fallback = useTemplateRef('fallback')
watch(failed, async (unavailable) => {
  if (
    unavailable &&
    !target.value?.parentElement?.contains(target.value.ownerDocument.activeElement)
  )
    return
  await nextTick()
  if (unavailable) fallback.value?.querySelector('button')?.focus()
  else target.value?.focus({ preventScroll: true })
})
</script>
<style scoped>
.map button {
  display: grid;
  place-items: center;
  min-height: 3rem;
  min-width: 3rem;
  border-radius: 1rem;
}
.map button:hover {
  background: var(--color-epolia-secondary-hover);
}
.credits {
  font-size: 0.625rem;
  line-height: 1.35;
  pointer-events: none;
}
.credits span {
  padding: 0.125rem 0.25rem;
  background: var(--color-epolia-surface);
  border-radius: 0.375rem;
}
.credits a {
  pointer-events: auto;
}
</style>
