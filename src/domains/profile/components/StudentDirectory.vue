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
    <ul
      v-if="students.length"
      class="grid grid-cols-1 items-start gap-epolia-md md:grid-cols-2"
      role="list"
    >
      <li v-for="student in students" :key="student.userId" class="@container min-w-0">
        <StudentResultCard :student="student" class="@max-[14rem]:px-epolia-2xs" />
      </li>
    </ul>
    <BaseLoader v-if="loading" label="Chargement…" />
    <template v-else-if="failed">
      <BaseAlert
        message="Impossible de charger la liste."
        variant="error"
        announcement="assertive"
      />
      <BaseButton
        label="Réessayer"
        variant="secondary"
        class="justify-self-start"
        @click="reload"
      />
    </template>
    <p v-else-if="!students.length && !nextCursor" role="status">Aucun étudiant pour le moment.</p>
  </section>
</template>

<script setup lang="ts">
import StudentResultCard from '@/domains/profile/components/StudentResultCard.vue'
import { useStudentDirectory } from '@/domains/profile/composables/useStudentDirectory'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const { students, nextCursor, loading, failed, reload } = useStudentDirectory()
</script>
