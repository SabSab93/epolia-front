<template>
  <StudentVerificationForm
    v-if="showForm"
    :education-id="educationId"
    :steps="[]"
    submit-label="Envoyer le justificatif"
    @back="closeForm"
    @submitted="finish"
    @already-pending="refreshAfterConflict"
  >
    <template
      v-if="educationOptions.length && (!firstDeposit || educationOptions.length > 1)"
      #education
    >
      <BaseSelect
        v-model="selectedEducationId"
        label="Formation concernée"
        placeholder="Choisissez la formation concernée"
        :options="educationOptions"
        required
      />
    </template>
  </StudentVerificationForm>
  <main
    v-else
    class="epolia-screen-padding min-h-dvh bg-epolia-page text-epolia-text [--epolia-screen-block:0px]"
  >
    <header class="mx-auto grid min-h-16 max-w-md grid-cols-[1fr_auto_1fr] items-center">
      <BaseButton
        :label="origin.label"
        variant="tertiary"
        class="size-12 p-0 [&>span]:sr-only"
        @click="back"
      >
        <template #icon-left><BaseIcon :icon="IconBack" /></template>
      </BaseButton>
      <p class="text-epolia-body font-semibold">Votre profil</p>
    </header>
    <div
      v-if="verification && !replacing"
      ref="content"
      class="mx-auto flex max-w-md flex-col gap-epolia-lg py-epolia-md"
    >
      <StudentVerificationPending v-if="verification.status === 'PENDING'" />
      <StudentVerificationDecision
        v-else
        :verification="verification"
        :valid-until="validUntil"
        :allows-public-profile="allowsPublicProfile"
        @replace="replacing = true"
      />
      <StudentVerificationPreviousRequests
        v-if="previousRequests.length > 0"
        :requests="previousRequests"
      />
    </div>
    <div v-else ref="content" class="mx-auto grid max-w-md gap-epolia-lg py-epolia-lg">
      <BaseLoader v-if="loading" label="Chargement du justificatif…" />
      <template v-else-if="error">
        <BaseAlert :message="error" variant="error" announcement="assertive" />
        <BaseButton label="Réessayer" variant="secondary" @click="reload" />
      </template>
      <template v-else-if="depositing">
        <BaseTitle level="h1" data-verification-heading tabindex="-1" class="outline-none">
          Votre justificatif d’étudiant
        </BaseTitle>
        <BaseLoader v-if="educationState === 'loading'" label="Chargement de vos formations…" />
        <template v-else-if="educationState === 'error'">
          <BaseAlert
            message="Impossible de charger vos formations. Réessayez."
            variant="error"
            announcement="assertive"
          />
          <BaseButton label="Réessayer" variant="secondary" @click="retryEducations" />
        </template>
        <template v-else>
          <BaseAlert
            message="Ajoutez une formation dans vos études pour déposer un nouveau justificatif."
            variant="info"
          />
          <BaseButton label="Ajouter une formation" variant="secondary" @click="goToStudies" />
        </template>
        <BaseButton
          v-if="replacing"
          label="Retour au justificatif"
          variant="tertiary"
          @click="replacing = false"
        />
      </template>
      <p v-else>Aucun justificatif déposé.</p>
    </div>
  </main>
  <StudentDraftExit v-model:open="confirmExit" @leave="answerExit(true)" />
</template>

<script setup lang="ts">
import StudentDraftExit from '@/domains/onboarding/components/StudentDraftExit.vue'
import IconBack from '~icons/material-symbols/chevron-left'
import StudentVerificationDecision from '@/domains/verification/components/StudentVerificationDecision.vue'
import StudentVerificationForm from '@/domains/verification/components/StudentVerificationForm.vue'
import StudentVerificationPending from '@/domains/verification/components/StudentVerificationPending.vue'
import StudentVerificationPreviousRequests from '@/domains/verification/components/StudentVerificationPreviousRequests.vue'
import { useStudentVerificationStatus } from '@/domains/verification/composables/useStudentVerificationStatus'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseSelect from '@/shared/components/BaseSelect.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const {
  verification,
  previousRequests,
  validUntil,
  allowsPublicProfile,
  loading,
  error,
  reload,
  replacing,
  educationId,
  educationOptions,
  educationState,
  selectedEducationId,
  showForm,
  depositing,
  firstDeposit,
  origin,
  confirmExit,
  answerExit,
  retryEducations,
  refreshAfterConflict,
  closeForm,
  finish,
  back,
  goToStudies,
} = useStudentVerificationStatus()
</script>
