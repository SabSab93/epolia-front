<template>
  <BaseModal
    v-model:open="open"
    title="Demander l’ajout d’une spécialité"
    :description="`Votre demande concerne le domaine « ${domainLabel} ».`"
    :cancel-label="sent ? 'Terminé' : sending ? 'Fermer la fenêtre' : 'Annuler'"
  >
    <form v-if="!sent" :id="formId" class="grid gap-epolia-md" @submit.prevent="submit">
      <p class="text-epolia-body-small text-epolia-text-secondary">
        Les champs marqués d’un * sont obligatoires.
      </p>
      <BaseInput
        v-model="name"
        label="Nom de la spécialité"
        :maxlength="specialtySuggestionLimits.name"
        :disabled="sending"
        required
      />
      <BaseInput
        v-model="description"
        label="Description de la spécialité"
        type="textarea"
        :maxlength="specialtySuggestionLimits.description"
        :disabled="sending"
        required
      />
    </form>
    <BaseAlert
      :message="error"
      :class="{ 'mt-epolia-md': error }"
      variant="error"
      announcement="assertive"
    />
    <BaseAlert
      ref="confirmation"
      :message="sent ? 'Votre demande est enregistrée et en attente de traitement.' : ''"
      :tabindex="sent ? -1 : undefined"
      variant="success"
      announcement="polite"
    />
    <template #actions>
      <BaseButton
        v-if="!sent"
        type="submit"
        :form="formId"
        label="Envoyer la demande"
        :loading="sending"
        :disabled="!canSend"
      />
    </template>
  </BaseModal>
</template>

<script setup lang="ts">
import { useServiceSpecialtyRequestModal } from '@/domains/services/composables/useServiceSpecialtyRequestModal'
import { specialtySuggestionLimits } from '@/domains/services/models/dtos/serviceSpecialtySuggestion.dto'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseInput from '@/shared/components/BaseInput.vue'
import BaseModal from '@/shared/components/BaseModal.vue'

const props = defineProps<{ domainId?: string; domainLabel: string }>()
const open = defineModel<boolean>('open', { required: true })
const { formId, name, description, sending, sent, error, canSend, submit } =
  useServiceSpecialtyRequestModal(open, props)
</script>
