<template>
  <BaseLoader v-if="checking" loading show-label label="Chargement du justificatif…" />
  <div v-else-if="stepError" class="flex flex-col gap-epolia-sm">
    <BaseAlert :message="stepError" variant="error" announcement="assertive" />
    <BaseButton label="Réessayer" variant="secondary" @click="retry" />
  </div>
  <div v-else-if="verification" class="flex flex-col gap-epolia-sm">
    <BaseAlert message="Vous avez déjà déposé un justificatif." variant="info" />
    <BaseButton label="Voir le statut" variant="secondary" @click="viewStatus" />
    <BaseButton label="Continuer" @click="$emit('saved')" />
  </div>
  <StudentVerificationForm
    v-else-if="educationId"
    :education-id="educationId"
    :steps="[]"
    embedded
    @submitted="$emit('saved')"
    @already-pending="refreshVerification"
  />
  <BaseAlert
    v-else
    message="Revenez à l’étape Études pour choisir la formation concernée."
    variant="info"
  />
</template>

<script setup lang="ts">
import StudentVerificationForm from '@/domains/verification/components/StudentVerificationForm.vue'
import { useStudentVerificationStep } from '@/domains/verification/composables/useStudentVerificationStep'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'

const emit = defineEmits<{ saved: []; restored: [saved: boolean] }>()
const { verification, educationId, checking, stepError, retry, refreshVerification, viewStatus } =
  useStudentVerificationStep((saved) => emit('restored', saved))
</script>
