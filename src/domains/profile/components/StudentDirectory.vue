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
      ref="rows"
      class="grid grid-cols-1 items-start gap-epolia-md md:grid-cols-2"
      role="list"
    >
      <li
        v-for="student in students"
        :key="student.userId"
        tabindex="-1"
        class="@container min-w-0 rounded-epolia focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-epolia-primary"
      >
        <RouterLink
          :to="{ name: 'public-student', params: { userId: student.userId } }"
          class="block rounded-epolia hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-epolia-primary"
        >
          <StudentResultCard :student="student" class="@max-[14rem]:px-epolia-2xs" />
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
      Aucun étudiant pour le moment.
    </p>
  </section>
</template>

<script setup lang="ts">
import StudentResultCard from '@/domains/profile/components/StudentResultCard.vue'
import { useStudentDirectory } from '@/domains/profile/composables/useStudentDirectory'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const { students, nextCursor, loading, failed, rows, empty, continuing, continueReading } =
  useStudentDirectory()
</script>
