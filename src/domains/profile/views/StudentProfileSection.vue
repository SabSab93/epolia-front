<template>
  <AuthLayout
    :key="$route.path"
    :title="String($route.meta.title)"
    :back-to="origin.to"
    :back-label="origin.label"
  >
    <div class="flex min-w-0 flex-col gap-epolia-md">
      <RouterView @saved="finish" />
    </div>
    <StudentDraftExit v-model:open="confirmExit" @leave="answerExit(true)" />
  </AuthLayout>
</template>

<script setup lang="ts">
import { RouterView } from 'vue-router'
import AuthLayout from '@/domains/auth/components/AuthLayout.vue'
import StudentDraftExit from '@/domains/onboarding/components/StudentDraftExit.vue'
import { useStudentSection } from '@/domains/profile/composables/useStudentSection'

const { origin, finish, confirmExit, answerExit } = useStudentSection()
</script>
