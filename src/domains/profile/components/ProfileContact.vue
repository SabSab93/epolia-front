<template>
  <template v-if="!auth.isRestoring && auth.user?.id !== userId">
    <BaseButton
      v-if="auth.user?.emailVerified"
      label="Contacter · Bientôt disponible"
      disabled
      class="w-full"
    />
    <BaseButton
      v-else
      label="Contacter"
      class="w-full"
      :aria-haspopup="auth.user ? undefined : 'dialog'"
      @click="contact"
    />
    <BaseModal
      v-if="!auth.user"
      v-model:open="invitation"
      title="Contacter"
      description="La messagerie sera bientôt disponible. Vous pouvez déjà vous inscrire ou vous connecter."
    >
      <template #actions>
        <BaseButton label="S’inscrire" @click="open('choose-role')" />
        <BaseButton label="Se connecter" variant="secondary" @click="open('login')" />
      </template>
    </BaseModal>
  </template>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseModal from '@/shared/components/BaseModal.vue'

const props = defineProps<{ userId: string }>()
const router = useRouter()
const auth = useAuthStore()
const invitation = ref(false)

function open(name: 'login' | 'choose-role' | 'email-verification') {
  invitation.value = false
  return router.push({ name, query: { contact: props.userId } })
}
function contact() {
  if (auth.user) return open('email-verification')
  invitation.value = true
}
</script>
