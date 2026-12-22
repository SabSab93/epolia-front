<template>
  <ul v-if="students.length" ref="rows" class="grid grid-cols-1 items-start gap-3.5" role="list">
    <li v-for="student in visibleStudents" :key="student.userId" class="@container min-w-0">
      <RouterLink
        :to="{ name: 'public-student', params: { userId: student.userId } }"
        :data-student-id="student.userId"
        class="block rounded-3xl hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-epolia-primary"
        @mouseenter="emit('highlight', student.userId)"
        @mouseleave="emit('highlight')"
        @focus="emit('highlight', student.userId)"
        @blur="emit('highlight')"
      >
        <StudentResultCard
          :student="student"
          :query="activeQuery"
          class="@max-[14rem]:px-epolia-2xs"
        />
      </RouterLink>
    </li>
  </ul>
  <BaseLoader
    v-if="loading && showInlineFeedback"
    label="Chargement…"
    :class="{ 'min-h-60': !students.length && !mapVisit }"
  />
  <BaseAlert
    v-if="failed && showInlineFeedback"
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
    v-if="!viewport && !loading && !failed && !students.length && !hasMore"
    ref="empty"
    tabindex="-1"
    role="status"
  >
    {{ activeQuery ? 'Aucune prestation trouvée.' : 'Aucun étudiant pour le moment.' }}
  </p>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import StudentResultCard from '@/domains/profile/components/StudentResultCard.vue'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import type { useStudentDirectory } from '@/domains/profile/composables/useStudentDirectory'

const props = defineProps<{ directory: ReturnType<typeof useStudentDirectory> }>()
const {
  students,
  viewport,
  mapVisit,
  visibleStudents,
  loading,
  failed,
  rows,
  empty,
  continuing,
  continueReading,
  hasMore,
  activeQuery,
} = props.directory
const emit = defineEmits<{ highlight: [id?: string] }>()

// The map heading already announces loading and errors when there are no results.
const showInlineFeedback = computed(() => !mapVisit.value || visibleStudents.value.length > 0)
</script>
