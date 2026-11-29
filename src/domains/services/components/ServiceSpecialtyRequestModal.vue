<template>
  <BaseModal
    v-model:open="open"
    title="Demander l’ajout d’une spécialité"
    :description="`Votre demande concerne le domaine « ${domainLabel} ».`"
    cancel-label="Annuler"
  >
    <div class="grid gap-epolia-md">
      <BaseInput v-model="name" label="Nom de la spécialité" />
      <BaseInput v-model="description" label="Description de la spécialité" type="textarea" />
    </div>
    <template #actions>
      <BaseButton label="Envoyer la demande" disabled />
    </template>
  </BaseModal>
</template>

<script setup lang="ts">
import { useServiceSpecialtyRequestModal } from '@/domains/services/composables/useServiceSpecialtyRequestModal'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseInput from '@/shared/components/BaseInput.vue'
import BaseModal from '@/shared/components/BaseModal.vue'

defineProps<{ domainLabel: string }>()
const open = defineModel<boolean>('open', { required: true })
const { name, description } = useServiceSpecialtyRequestModal(open)
</script>
