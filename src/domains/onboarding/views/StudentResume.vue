<template>
  <main class="epolia-screen-padding min-h-dvh bg-epolia-page text-epolia-text">
    <div class="mx-auto flex w-full max-w-md flex-col gap-epolia-md">
      <BaseCard v-if="step" class="border-transparent bg-epolia-secondary-hover">
        <BaseTitle
          ref="heading"
          level="h1"
          tabindex="-1"
          class="font-epolia-body! text-epolia-body! font-semibold!"
          >Reprendre votre inscription</BaseTitle
        >
        <p class="text-epolia-text-secondary">
          Vous en étiez à l’étape {{ stepIndex + 1 }} sur {{ studentSteps.length }} ·
          {{ step.label }}. Vos réponses précédentes sont conservées.
        </p>
        <BaseButton label="Reprendre" @click="resume" />
      </BaseCard>
      <template v-else-if="failed">
        <BaseAlert
          variant="error"
          announcement="assertive"
          message="Un problème est survenu de notre côté. Réessayez dans quelques instants."
        />
        <BaseButton label="Réessayer" variant="secondary" @click="load" />
        <RouterLink
          :to="{ name: 'student-dashboard' }"
          class="flex min-h-12 items-center justify-center rounded-epolia font-semibold text-epolia-primary focus-visible:outline-2 focus-visible:outline-epolia-primary"
          >Tableau de bord</RouterLink
        >
      </template>
      <BaseLoader v-else loading :show-label="false" />
    </div>
  </main>
</template>
<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { useTemplateRef, watch } from 'vue'
import { useStudentResume } from '@/domains/onboarding/composables/useStudentResume'
import { studentSteps } from '@/domains/onboarding/studentSteps'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const { stepIndex, step, failed, load, resume } = useStudentResume()
const heading = useTemplateRef<InstanceType<typeof BaseTitle>>('heading')
watch(heading, (title) => title?.$el.focus(), { flush: 'post' })
</script>
