<template>
  <StudentVerificationForm
    v-if="replacing && educationId"
    :education-id="educationId"
    :steps="[]"
    @back="replacing = false"
    @submitted="finishReplacement"
  />
  <main v-else class="min-h-dvh bg-epolia-page text-epolia-text">
    <header class="grid min-h-16 place-items-center px-epolia-md">
      <p class="text-epolia-body font-semibold">Votre profil</p>
    </header>
    <div
      v-if="verification && !replacing"
      ref="content"
      class="epolia-screen-padding mx-auto flex max-w-md flex-col gap-epolia-lg [--epolia-screen-block:var(--spacing-epolia-md)]"
    >
      <StudentVerificationPending v-if="verification.status === 'PENDING'" @back="goToDashboard" />
      <StudentVerificationDecision
        v-else
        :verification="verification"
        :valid-until="validUntil"
        :allows-public-profile="allowsPublicProfile"
        @back="goToDashboard"
        @replace="replacing = true"
      />
    </div>
    <div v-else class="epolia-screen-padding mx-auto grid max-w-md gap-epolia-lg">
      <BaseLoader v-if="loading" label="Chargement du justificatif…" />
      <template v-else-if="error">
        <BaseAlert :message="error" variant="error" announcement="assertive" />
        <BaseButton label="Réessayer" variant="secondary" @click="reload" />
      </template>
      <template v-else-if="replacing">
        <BaseTitle level="h1">Votre justificatif d’étudiant</BaseTitle>
        <BaseAlert
          message="Ce justificatif n’est plus associé à une formation. Consultez vos études avant de déposer un nouveau document."
          variant="info"
        />
        <BaseButton label="Revenir à l’étape Études" variant="secondary" @click="goToStudies" />
      </template>
      <p v-else>Aucun justificatif déposé.</p>
      <BaseButton label="Retour au tableau de bord" variant="tertiary" @click="goToDashboard" />
    </div>
  </main>
</template>

<script setup lang="ts">
import StudentVerificationDecision from '@/domains/verification/components/StudentVerificationDecision.vue'
import StudentVerificationForm from '@/domains/verification/components/StudentVerificationForm.vue'
import StudentVerificationPending from '@/domains/verification/components/StudentVerificationPending.vue'
import { useStudentVerificationStatus } from '@/domains/verification/composables/useStudentVerificationStatus'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const {
  verification,
  validUntil,
  allowsPublicProfile,
  loading,
  error,
  reload,
  replacing,
  educationId,
  finishReplacement,
  goToDashboard,
  goToStudies,
} = useStudentVerificationStatus()
</script>
