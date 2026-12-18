<template>
  <section
    class="@container grid w-full min-w-0 max-w-4xl grid-cols-1 gap-epolia-md"
    aria-labelledby="student-directory-title"
  >
    <form
      ref="searchForm"
      role="search"
      aria-label="Rechercher une prestation"
      class="mb-epolia-sm grid grid-cols-1 gap-3.5 rounded-3xl bg-epolia-secondary-hover p-epolia-md @max-[14rem]:p-epolia-xs"
      @submit.prevent="submitSearch"
    >
      <div class="service-field relative" aria-live="polite">
        <BaseInput
          v-model="searchText"
          name="q"
          label="Service recherché"
          placeholder="Ex : montage de meuble, cours de maths…"
          autocomplete="off"
          enterkeyhint="search"
          :maxlength="100"
          :error="searchError"
        />
        <span
          v-if="!searchText"
          aria-hidden="true"
          class="search-example pointer-events-none absolute start-[2.875rem] end-epolia-md top-[1.3125rem] hidden h-13 items-center text-[0.9375rem] leading-[1.2] text-epolia-text-secondary @min-[17rem]:flex"
        >
          Ex : montage de meuble, cours de maths…
        </span>
      </div>
      <BaseButton
        type="submit"
        label="Rechercher"
        class="min-h-13 gap-2.5 rounded-full font-bold @max-[14rem]:px-epolia-2xs @max-[14rem]:text-epolia-body-small @max-[14rem]:gap-epolia-2xs"
      >
        <template #icon-left>
          <img alt="" src="@/assets/svg/home/search-light.svg" class="@max-[14rem]:hidden" />
        </template>
      </BaseButton>
    </form>
    <fieldset class="mb-epolia-xs min-w-0">
      <legend
        class="mb-epolia-xs text-xs leading-[0.9375rem] font-bold tracking-[0.08em] text-epolia-primary uppercase"
      >
        Accès rapide par besoin
      </legend>
      <div
        ref="quickSearchRow"
        class="quick-search-row relative -mx-epolia-md flex gap-epolia-xs overflow-x-auto overscroll-x-contain scroll-px-epolia-md px-epolia-md py-epolia-2xs @max-[14rem]:flex-wrap"
      >
        <BaseButton
          v-for="need in quickNeeds"
          :key="need"
          :label="need"
          variant="secondary"
          :aria-pressed="activeQuery === need"
          class="shrink-0 rounded-full border-[1.5px] px-[1.125rem] text-epolia-body-small @min-[14rem]:first:min-w-[10.9375rem] @max-[14rem]:w-full @max-[14rem]:px-epolia-xs"
          @click="toggleQuickSearch(need)"
        />
      </div>
    </fieldset>
    <div v-if="activeQuery" class="flex flex-wrap items-center gap-epolia-xs">
      <BaseButton
        variant="secondary"
        label="Tout voir"
        class="rounded-full text-epolia-body-small"
        @click="clearSearch"
      />
      <BaseTag
        :label="activeQuery"
        class="min-h-0 rounded-full bg-epolia-primary text-epolia-body-small font-semibold text-epolia-primary-text"
      />
    </div>
    <BaseTitle
      id="student-directory-title"
      level="h2"
      class="leading-[1.1]! font-extrabold! [font-stretch:100%]!"
    >
      {{ activeQuery ? 'Résultat de la recherche' : 'Liste des étudiants' }}
    </BaseTitle>
    <p
      v-if="students.length"
      role="status"
      class="-mt-epolia-xs text-epolia-body-small text-epolia-text-secondary"
    >
      {{ resultCount }}
    </p>
    <ul v-if="students.length" ref="rows" class="grid grid-cols-1 items-start gap-3.5" role="list">
      <li v-for="student in visibleStudents" :key="student.userId" class="@container min-w-0">
        <RouterLink
          :to="{ name: 'public-student', params: { userId: student.userId } }"
          :data-student-id="student.userId"
          class="block rounded-3xl hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-epolia-primary"
        >
          <StudentResultCard
            :student="student"
            :query="activeQuery"
            class="@max-[14rem]:px-epolia-2xs"
          />
        </RouterLink>
      </li>
    </ul>
    <BaseLoader v-if="loading" label="Chargement…" />
    <BaseAlert
      v-if="failed"
      message="Impossible de charger la liste."
      variant="error"
      announcement="assertive"
    />
    <BaseButton
      v-if="failed || hasMore || continuing"
      :label="failed ? 'Réessayer' : 'Voir plus'"
      variant="secondary"
      class="min-h-13 w-full rounded-full border-2 text-[0.9375rem] font-bold"
      :aria-disabled="loading"
      @click="continueReading"
    >
      <template v-if="!failed" #icon-right>
        <img src="@/assets/svg/home/arrow.svg" alt="" />
      </template>
    </BaseButton>
    <p
      v-if="!loading && !failed && !students.length && !hasMore"
      ref="empty"
      tabindex="-1"
      role="status"
    >
      {{ activeQuery ? 'Aucune prestation trouvée.' : 'Aucun étudiant pour le moment.' }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import BaseTag from '@/shared/components/BaseTag.vue'
import StudentResultCard from '@/domains/profile/components/StudentResultCard.vue'
import { useStudentDirectory } from '@/domains/profile/composables/useStudentDirectory'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseInput from '@/shared/components/BaseInput.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const quickNeeds = [
  'Photographie',
  'Montage vidéo',
  'Podcast',
  'Dessin numérique',
  'Décoration intérieure',
]

const {
  students,
  visibleStudents,
  loading,
  failed,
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
  clearSearch,
  resultCount,
  hasMore,
  rememberPosition,
} = useStudentDirectory()

const route = useRoute()
onBeforeUnmount(() => {
  if (route.name === 'public-student') rememberPosition(String(route.params.userId))
  if (route.name === 'customer-account') rememberPosition()
})
</script>

<style scoped>
.quick-search-row {
  scrollbar-width: none;
}
.quick-search-row::-webkit-scrollbar {
  display: none;
}
.service-field :deep(label) {
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  line-height: 0.9375rem;
  color: var(--color-epolia-primary);
  text-transform: uppercase;
}
.service-field :deep(label + div) {
  margin-top: -0.125rem;
  border-radius: 1rem;
  align-items: center;
  background-image: url('@/assets/svg/home/search.svg');
  background-position: left 0.9375rem center;
  background-repeat: no-repeat;
  padding-inline-start: 2.8125rem;
}
.service-field :deep(label + div:not(:has([aria-invalid='true']))) {
  border-color: transparent;
}
.service-field :deep(input) {
  min-height: 3.125rem;
  padding-inline: 0;
  font-size: 0.9375rem;
}
.service-field:focus-within .search-example {
  display: none;
}
@container (width >= 17rem) {
  .service-field :deep(input::placeholder) {
    color: transparent;
  }
}
@container (width < 17rem) {
  .service-field :deep(label + div) {
    background-image: none;
    padding-inline-start: var(--spacing-epolia-xs);
  }
  .service-field :deep(input::placeholder) {
    color: transparent;
  }
}
</style>
