<template>
  <DialogRoot open @update:open="emit('close')">
    <DialogPortal>
      <DialogContent
        :aria-describedby="undefined"
        class="explorer fixed inset-0 z-50 grid bg-epolia-page text-epolia-text"
        :class="[panel, { previewing: selection }]"
        @escape-key-down="escape"
        @close-auto-focus.prevent
      >
        <DialogTitle class="sr-only">Carte des étudiants</DialogTitle>
        <header class="flex items-start gap-2 border-b border-epolia-secondary-active px-3 py-2.5">
          <button
            ref="back"
            type="button"
            class="grid size-12 shrink-0 place-items-center rounded-full hover:bg-epolia-secondary-hover"
            aria-label="Retour à la liste"
            @click="emit('close')"
          >
            <BaseIcon :icon="BackIcon" />
          </button>
          <RouterLink
            :to="{ name: 'home' }"
            aria-label="Accueil Epolia"
            class="epolia-home-link hidden text-2xl leading-[3rem] md:block"
            @click.exact="emit('close')"
          >
            epolia.
          </RouterLink>
          <form
            class="map-search relative min-w-0 flex-1 md:mx-auto md:max-w-[29rem]"
            role="search"
            @submit.prevent="submitSearch"
          >
            <BaseInput
              v-model="searchText"
              aria-label="Rechercher une prestation"
              placeholder="Rechercher une prestation"
              enterkeyhint="search"
              :maxlength="100"
              :error="searchError"
              autocomplete="off"
            />
            <button
              type="submit"
              class="absolute end-0 top-0 grid size-[3.125rem] place-items-center rounded-full"
              aria-label="Rechercher"
            >
              <span class="grid size-10 place-items-center rounded-full bg-epolia-primary">
                <img alt="" src="@/assets/svg/home/search-light.svg" />
              </span>
            </button>
          </form>
        </header>
        <div class="canvas relative grid min-h-0 min-w-0 grid-cols-1" :inert="listOnly">
          <DirectoryMap
            v-if="!mapFailed"
            v-slot="{ project, zoomTo }"
            :points="points"
            :viewport="viewport"
            @move="!listOnly && move($event)"
            @background="background"
          >
            <DirectoryMarkers
              :markers="markers"
              :project="project"
              :selected-id="selectedId"
              :highlighted-id="highlightedId"
              @zoom="zoomTo"
              @select="select"
            />
          </DirectoryMap>
          <div v-else class="grid place-content-center justify-items-center gap-2">
            <p role="status">Carte indisponible</p>
            <BaseButton
              label="Réessayer"
              variant="secondary"
              class="rounded-full"
              @click="retryMap"
            />
          </div>
          <BaseButton
            v-if="viewport"
            variant="secondary"
            label="Tout voir"
            class="absolute start-3 top-3 min-h-12 rounded-full border-0 font-bold text-epolia-text shadow-md"
            @click="move()"
          >
            <template #icon-left><BaseIcon :icon="CloseIcon" /></template>
          </BaseButton>
        </div>
        <aside
          class="results relative flex min-h-0 min-w-0 flex-col rounded-t-3xl bg-epolia-page"
          :inert="!!selection && !wide"
        >
          <div
            class="relative min-h-16 w-full shrink-0 rounded-t-3xl px-10 pb-3 pt-5 text-center md:px-5 md:text-start"
          >
            <div role="status" aria-atomic="true">
              <BaseTitle
                level="h2"
                class="text-xl! leading-tight! font-extrabold! [font-stretch:100%]!"
                >{{ resultLabel }}</BaseTitle
              >
              <p
                v-if="coverage"
                class="mt-1 text-epolia-body-small font-medium text-epolia-text-secondary"
              >
                {{ coverage }}
              </p>
            </div>
            <button
              v-if="!wide"
              ref="handle"
              type="button"
              class="absolute inset-0 w-full touch-none select-none rounded-t-3xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-epolia-primary"
              :aria-expanded="panel === 'list'"
              :aria-label="panel === 'list' ? 'Revenir à la carte' : 'Afficher la liste'"
              @click="toggleList"
              @pointerdown="startDrag"
              @pointerup="finishDrag"
            >
              <span
                class="absolute start-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-epolia-border"
              ></span>
              <BaseIcon
                :icon="panel === 'list' ? DownIcon : UpIcon"
                class="absolute end-4 top-1/2 -translate-y-1/2 text-epolia-primary"
              />
            </button>
          </div>
          <div
            v-show="panel !== 'map' || wide"
            ref="list"
            class="grid grid-cols-1 content-start gap-3.5 overflow-y-auto overscroll-contain px-4 pb-20 md:pb-6"
            @scroll="saveScroll"
          >
            <StudentDirectoryResults :directory="directory" @highlight="highlightedId = $event" />
          </div>
          <BaseButton
            v-if="listOnly"
            label="Carte"
            class="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full border-0 bg-epolia-text shadow-md"
            @click="showMap"
          >
            <template #icon-right><BaseIcon :icon="MapIcon" /></template>
          </BaseButton>
        </aside>
        <DirectoryMapPreview
          v-if="selection && selectedId"
          :marker="selection"
          :selected-id="selectedId"
          :query="activeQuery"
          @select="selectedId = $event"
          @close="dismiss"
        />
        <StudentNavigation v-if="auth.activeProfile === AccountRoleEnum.Student" />
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
<script setup lang="ts">
import StudentNavigation from '@/domains/profile/components/StudentNavigation.vue'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'

import { computed, defineAsyncComponent, onBeforeUnmount, ref, shallowRef } from 'vue'
import { DialogContent, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui'
import BackIcon from '~icons/material-symbols/arrow-back-rounded'
import MapIcon from '~icons/material-symbols/map-outline-rounded'
import CloseIcon from '~icons/material-symbols/close-rounded'
import UpIcon from '~icons/material-symbols/keyboard-arrow-up-rounded'
import DownIcon from '~icons/material-symbols/keyboard-arrow-down-rounded'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'
import BaseInput from '@/shared/components/BaseInput.vue'
import DirectoryMapPreview from '@/domains/profile/components/DirectoryMapPreview.vue'
import DirectoryMarkers from '@/domains/profile/components/DirectoryMarkers.vue'
import StudentDirectoryResults from '@/domains/profile/components/StudentDirectoryResults.vue'
import { useDirectoryExplorer } from '@/domains/profile/composables/useDirectoryExplorer'
import type { useStudentDirectory } from '@/domains/profile/composables/useStudentDirectory'

const auth = useAuthStore()
const props = defineProps<{ directory: ReturnType<typeof useStudentDirectory> }>()
const emit = defineEmits<{ close: [] }>()
const { markers, points, viewport, submitSearch, searchText, searchError, activeQuery } =
  props.directory
const {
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
} = useDirectoryExplorer(props.directory)
const layout = globalThis.matchMedia?.('(min-width: 48rem)')
const wide = ref(layout?.matches ?? false)
function updateLayout() {
  wide.value = layout.matches
}
layout?.addEventListener('change', updateLayout)
onBeforeUnmount(() => layout?.removeEventListener('change', updateLayout))
const listOnly = computed(() => !wide.value && panel.value === 'list')
const mapFailed = ref(false)
function loadMap() {
  return defineAsyncComponent({
    loader: () =>
      import('@/domains/profile/components/DirectoryMap.vue').then((module) => module.default),
    onError(_error, _retry, fail) {
      mapFailed.value = true
      fail()
    },
  })
}
const DirectoryMap = shallowRef(loadMap())
function retryMap() {
  DirectoryMap.value = loadMap()
  mapFailed.value = false
}
function escape(event: globalThis.KeyboardEvent) {
  if (selection.value) {
    event.preventDefault()
    dismiss()
  }
}
</script>
<style scoped>
.explorer {
  height: 100dvh;
  padding: env(safe-area-inset-top) 0 env(safe-area-inset-bottom);
  grid-template-areas: 'header' 'map' 'results';
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr) 49%;
}
.explorer:has(> .profile-navigation) {
  padding-bottom: 0;
}
.explorer > :deep(.profile-navigation) {
  grid-column: 1 / -1;
  grid-row: 4;
}
header {
  grid-area: header;
}
.canvas {
  grid-area: map;
}
.results {
  grid-area: results;
}
.map-search :deep(div:has(> input)) {
  align-items: center;
  border-radius: 9999px;
  padding-inline-end: 3rem;
  border-color: var(--color-epolia-secondary-active);
  box-shadow: 0 1px 5px #0001;
}
@media (width < 48rem) {
  .results {
    box-shadow: 0 -3px 12px #0001;
  }
  .explorer.half:not(.previewing):has(> .profile-navigation) {
    grid-template-rows: auto repeat(2, minmax(0, 1fr));
  }
  .explorer.map {
    grid-template-rows: auto minmax(0, 1fr) auto;
  }
  .list .canvas {
    visibility: hidden;
  }
  .list .results {
    grid-row: 2 / -1;
  }
  .previewing {
    grid-template-rows: auto minmax(0, 1fr) auto;
  }
  .previewing .results {
    display: none;
  }
  .preview {
    grid-area: results;
    max-height: 48dvh;
    margin: 0.5rem 0.75rem;
  }
}
@media (width >= 48rem) {
  .explorer > :deep(.profile-navigation) {
    grid-row: 3;
  }
  .explorer {
    grid-template-areas: 'header header' 'results map';
    grid-template-columns: min(42%, 26rem) minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
  }
  .preview {
    grid-area: map;
    place-self: end center;
    width: min(24rem, 95%);
    max-height: 65%;
    margin-bottom: 2.5rem;
    z-index: 2;
  }
}
</style>
