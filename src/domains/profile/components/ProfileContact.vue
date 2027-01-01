<template>
  <template v-if="canContact">
    <p v-if="auth.user?.emailVerified && !customer" class="text-epolia-text-secondary">
      Dans le menu de votre compte, choisissez « M’inscrire comme particulier ».
    </p>
    <BaseButton
      v-else
      label="Contacter"
      class="w-full"
      :aria-haspopup="auth.user?.emailVerified ? 'dialog' : undefined"
      @click="contact"
    />
    <BaseModal
      v-if="customer"
      v-model:open="visible"
      :title="firstName ? 'Contacter ' + firstName + ' ?' : 'Contacter cet étudiant ?'"
      description="Votre prénom sera visible dès l’ouverture. Restez courtois et gardez vos coordonnées privées."
      :cancel-label="pending || error ? 'Fermer' : 'Annuler'"
    >
      <div
        ref="feedback"
        tabindex="-1"
        class="empty:sr-only focus-visible:outline-2 focus-visible:outline-epolia-focus"
      >
        <BaseLoader v-if="pending" label="Ouverture de la conversation…" show-label />
        <BaseAlert v-else-if="error" :message="error" variant="error" announcement="assertive" />
      </div>
      <template #actions>
        <BaseButton
          v-if="unavailable"
          label="Voir les étudiants"
          @click="$router.push({ name: 'home' })"
        />
        <BaseButton v-else :label="confirmLabel" :loading="pending" @click="confirm" />
      </template>
    </BaseModal>
  </template>
</template>

<script setup lang="ts">
import { useProfileContact } from '@/domains/profile/composables/useProfileContact'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseModal from '@/shared/components/BaseModal.vue'

const props = defineProps<{ userId: string; firstName?: string }>()
const emit = defineEmits<{ refresh: [] }>()
const {
  auth,
  canContact,
  customer,
  visible,
  pending,
  error,
  unavailable,
  contact,
  confirm,
  confirmLabel,
} = useProfileContact(
  () => props.userId,
  () => emit('refresh'),
)
</script>
