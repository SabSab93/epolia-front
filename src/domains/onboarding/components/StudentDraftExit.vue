<template>
  <BaseModal
    v-model:open="open"
    :title="
      partialSavePossible
        ? 'Certaines modifications risquent d’être perdues.'
        : 'Ces informations ne sont pas encore enregistrées.'
    "
    confirmation
    cancel-label="Rester"
  >
    <template #actions>
      <BaseButton
        :label="partialSavePossible ? 'Quitter quand même' : 'Quitter sans enregistrer'"
        variant="danger"
        @click="$emit('leave')"
      />
    </template>
  </BaseModal>
</template>

<script setup lang="ts">
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseModal from '@/shared/components/BaseModal.vue'

defineProps<{ partialSavePossible?: boolean }>()
const open = defineModel<boolean>('open', { required: true })
defineEmits<{ leave: [] }>()
</script>
