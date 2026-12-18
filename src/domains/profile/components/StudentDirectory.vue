<template>
  <section
    class="@container grid w-full min-w-0 max-w-4xl grid-cols-1 gap-epolia-md"
    aria-labelledby="student-directory-title"
  >
    <BaseTitle
      id="student-directory-title"
      level="h1"
      class="text-epolia-primary @max-[20rem]:text-epolia-title-md!"
    >
      Liste des étudiants
    </BaseTitle>
    <form
      role="search"
      aria-label="Rechercher une prestation"
      class="grid grid-cols-1 items-start gap-epolia-xs @min-[17rem]:grid-cols-[1fr_auto]"
      @submit.prevent="submitSearch"
    >
      <div
        class="min-w-0 @min-[17rem]:[&_label]:sr-only @max-[17rem]:[&_input]:placeholder:text-transparent"
        aria-live="polite"
      >
        <BaseInput
          v-model="searchText"
          name="q"
          label="Rechercher une prestation"
          placeholder="Rechercher une prestation"
          autocomplete="off"
          enterkeyhint="search"
          :maxlength="100"
          :error="searchError"
        />
      </div>
      <BaseButton
        type="submit"
        label="Rechercher"
        class="gap-0 px-epolia-xs py-epolia-sm @min-[17rem]:[&>span]:sr-only"
      >
        <template #icon-left>
          <BaseIcon :icon="SearchIcon" :size="20" class="@max-[17rem]:hidden" />
        </template>
      </BaseButton>
    </form>
    <ul
      v-if="students.length"
      ref="rows"
      class="grid grid-cols-1 items-start gap-epolia-sm md:grid-cols-2"
      role="list"
    >
      <li v-for="student in students" :key="student.userId" class="@container min-w-0">
        <RouterLink
          :to="{ name: 'public-student', params: { userId: student.userId } }"
          :data-student-id="student.userId"
          class="block rounded-xl hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-epolia-primary"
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
      v-if="failed || nextCursor || continuing"
      :label="failed ? 'Réessayer' : 'Voir plus'"
      variant="secondary"
      class="justify-self-center"
      :aria-disabled="loading"
      @click="continueReading"
    />
    <p
      v-if="!loading && !failed && !students.length && !nextCursor"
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
import SearchIcon from '~icons/material-symbols/search'
import StudentResultCard from '@/domains/profile/components/StudentResultCard.vue'
import { useStudentDirectory } from '@/domains/profile/composables/useStudentDirectory'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseInput from '@/shared/components/BaseInput.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const {
  students,
  nextCursor,
  loading,
  failed,
  rows,
  empty,
  continuing,
  continueReading,
  searchText,
  activeQuery,
  searchError,
  submitSearch,
  rememberPosition,
} = useStudentDirectory()

const route = useRoute()
onBeforeUnmount(() => {
  if (route.name === 'public-student') rememberPosition(String(route.params.userId))
  if (route.name === 'customer-account') rememberPosition()
})
</script>
