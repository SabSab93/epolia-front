<template>
  <StudentVerificationForm
    v-if="showForm"
    :education-id="educationId"
    :steps="[]"
    :submit-label="education?.changing ? 'Continuer' : 'Envoyer le justificatif'"
    :replacement="education?.changing ? education : undefined"
    @back="closeForm"
    @submitted="afterSubmission"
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
  <div v-else class="epolia-browse-layout">
    <main class="epolia-screen-padding bg-epolia-page text-epolia-text [--epolia-screen-block:0px]">
      <StudentProfileHeader :back-label="origin.label" @back="back" />
      <div
        v-if="(verification || education?.changing) && !replacing"
        ref="content"
        class="mx-auto flex max-w-md flex-col gap-epolia-lg py-epolia-md"
      >
        <StudentVerificationPending
          v-if="verification?.status === 'PENDING'"
          :change-title="education?.changing ? education.title : undefined"
        />
        <StudentVerificationDecision
          v-else
          :verification="verification"
          :education="education"
          :valid-until="validUntil"
          :future-start="futureStart"
          :renewal-label="renewalLabel"
          :allows-public-profile="allowsPublicProfile"
          @open="openSection"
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
        <BaseButton
          v-else-if="education?.canRenew"
          label="Renouveler mon justificatif"
          @click="replacing = true"
        />
        <p v-else>Aucun justificatif déposé.</p>
      </div>
    </main>
    <StudentNavigation />
  </div>
  <StudentDraftExit v-model:open="confirmExit" @leave="answerExit(true)" />
</template>

<script setup lang="ts">
import StudentNavigation from '@/domains/profile/components/StudentNavigation.vue'

import StudentDraftExit from '@/domains/onboarding/components/StudentDraftExit.vue'
import StudentProfileHeader from '@/domains/profile/components/StudentProfileHeader.vue'
import StudentVerificationDecision from '@/domains/verification/components/StudentVerificationDecision.vue'
import StudentVerificationForm from '@/domains/verification/components/StudentVerificationForm.vue'
import StudentVerificationPending from '@/domains/verification/components/StudentVerificationPending.vue'
import StudentVerificationPreviousRequests from '@/domains/verification/components/StudentVerificationPreviousRequests.vue'
import { useStudentVerificationStatus } from '@/domains/verification/composables/useStudentVerificationStatus'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseSelect from '@/shared/components/BaseSelect.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const {
  verification,
  education,
  openSection,
  previousRequests,
  futureStart,
  renewalLabel,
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
  afterSubmission,
  back,
  goToStudies,
} = useStudentVerificationStatus()
</script>
