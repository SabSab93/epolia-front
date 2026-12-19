<template>
  <BaseModal
    v-model:open="open"
    title="Ces informations ne sont pas encore enregistrées."
    confirmation
    cancel-label="Rester"
  >
    <template #actions>
      <BaseButton label="Quitter sans enregistrer" variant="danger" @click="$emit('leave')" />
    </template>
  </BaseModal>
</template>

<script setup lang="ts">
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseModal from '@/shared/components/BaseModal.vue'

const open = defineModel<boolean>('open', { required: true })
defineEmits<{ leave: [] }>()
</script>
