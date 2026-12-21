<template>
  <StudentVerificationForm
    v-if="proposal"
    :education-id="proposal.id"
    :replacement="proposal"
    :steps="[]"
    submit-label="Continuer"
    @submitted="followRequest"
    @already-pending="followRequest"
    @back="edit"
  />
  <main
    v-else
    class="epolia-screen-padding min-h-dvh bg-epolia-page text-epolia-text [--epolia-screen-block:0px]"
  >
    <StudentProfileHeader back-label="Retour" @back="back" />
    <div class="mx-auto flex max-w-md flex-col gap-epolia-lg py-epolia-md">
      <BaseLoader v-if="loading" label="Chargement de vos formations…" />
      <template v-else-if="error">
        <BaseAlert :message="error" variant="error" />
        <BaseButton label="Réessayer" variant="secondary" @click="reload" />
      </template>
      <template v-else-if="education?.canChange">
        <div class="grid grid-cols-1 gap-epolia-xs wrap-anywhere">
          <BaseTitle
            level="h1"
            tabindex="-1"
            class="outline-none"
            @vue:mounted="onHeadingMounted"
            >{{ education.changing ? 'Corriger ma formation' : 'Changer de formation' }}</BaseTitle
          >
          <p v-if="!education.changing" class="text-epolia-text-secondary">
            Votre profil reste inchangé tant que vous n’avez pas envoyé votre demande.
          </p>
        </div>
        <StudentEducationForm
          :key="education.id"
          :replacement-for="education.activeId"
          :education="preparedStudy ?? (education.changing ? education : undefined)"
          @prepared="prepare"
          @conflict="reload"
        />
        <BaseButton label="Annuler" variant="tertiary" @click="back" />
      </template>
    </div>
  </main>
  <StudentDraftExit v-model:open="confirmExit" @leave="answerExit(true)" />
</template>
<script setup lang="ts">
import type { VNode } from 'vue'
import StudentDraftExit from '@/domains/onboarding/components/StudentDraftExit.vue'
import StudentProfileHeader from '@/domains/profile/components/StudentProfileHeader.vue'
import StudentEducationForm from '@/domains/studies/components/StudentEducationForm.vue'
import { useStudentEducationChange } from '@/domains/studies/composables/useStudentEducationChange'
import StudentVerificationForm from '@/domains/verification/components/StudentVerificationForm.vue'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'
const {
  education,
  loading,
  error,
  reload,
  proposal,
  preparedStudy,
  prepare,
  confirmExit,
  answerExit,
  back,
  edit,
  followRequest,
} = useStudentEducationChange()
function onHeadingMounted(node: VNode) {
  node.el?.focus()
}
</script>
