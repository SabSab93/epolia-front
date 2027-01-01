<template>
  <main
    v-if="$route.name === 'student-edit-studies'"
    class="epolia-screen-padding min-h-dvh bg-epolia-page text-epolia-text [--epolia-screen-block:0px]"
  >
    <StudentProfileHeader :back-label="origin.label" @back="goBack(origin.to)" />
    <div class="mx-auto flex max-w-md flex-col gap-epolia-lg py-epolia-md">
      <BaseTitle level="h1" tabindex="-1" class="outline-none" @vue:mounted="onHeadingMounted">{{
        $route.meta.title
      }}</BaseTitle>
      <RouterView :key="$route.path" @saved="finish" />
    </div>
  </main>
  <AuthLayout
    v-else
    :key="$route.path"
    :title="String($route.meta.title)"
    :back-to="origin.to"
    :back-label="origin.label"
  >
    <div class="flex min-w-0 flex-col gap-epolia-md">
      <RouterView @saved="finish" />
    </div>
  </AuthLayout>
  <StudentDraftExit
    v-model:open="confirmExit"
    :partial-save-possible="$route.name === 'student-edit-identity'"
    @leave="answerExit(true)"
  />
</template>

<script setup lang="ts">
import type { VNode } from 'vue'
import { useAuthLayout } from '@/domains/auth/composables/useAuthLayout'
import BaseTitle from '@/shared/components/BaseTitle.vue'
import StudentProfileHeader from '@/domains/profile/components/StudentProfileHeader.vue'
import { RouterView } from 'vue-router'
import AuthLayout from '@/domains/auth/components/AuthLayout.vue'
import StudentDraftExit from '@/domains/onboarding/components/StudentDraftExit.vue'
import { useStudentSection } from '@/domains/profile/composables/useStudentSection'

const { goBack } = useAuthLayout()
const { origin, finish, confirmExit, answerExit } = useStudentSection()
function onHeadingMounted(node: VNode) {
  node.el?.focus()
}
</script>
