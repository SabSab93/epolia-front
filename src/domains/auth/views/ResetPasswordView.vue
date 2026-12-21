<template>
  <PasswordRecoveryLayout
    page-title="Nouveau mot de passe"
    title="Choisissez un nouveau mot de passe"
    :icon="LockIcon"
    back-label="Retour à la connexion"
    :busy="submitting"
    @back="back"
  >
    <template #description
      ><template v-if="email"
        >Pour le compte <strong class="font-semibold text-epolia-text">{{ email }}</strong
        >.</template
      ></template
    >
    <div class="flex flex-col gap-epolia-md">
      <BaseAlert
        v-if="error"
        ref="feedback"
        :message="error"
        tabindex="-1"
        variant="error"
        announcement="assertive"
      />
      <BaseLoader v-if="checking && !auth.isRestoring" loading label="Chargement…" />
      <BaseButton
        v-else-if="!email && error"
        variant="secondary"
        label="Réessayer"
        @click="inspect"
      />
      <form
        v-else-if="email && !auth.isRestoring"
        ref="form"
        novalidate
        class="flex flex-col gap-epolia-md"
        :aria-busy="submitting"
        @submit.prevent="submitForm"
      >
        <BaseInput
          v-model="newPassword"
          name="newPassword"
          label="Nouveau mot de passe"
          type="password"
          autocomplete="new-password"
          :clearable="false"
          :disabled="submitting"
          :error="newError"
          :help="!newError && !meetsLength ? passwordHelp : undefined"
          required
        />
        <div
          v-if="meetsLength && !newError"
          class="-mt-epolia-xs flex items-center gap-epolia-2xs text-epolia-body-small text-epolia-primary"
        >
          <BaseIcon :icon="CheckIcon" :size="20" />{{ passwordHelp }}
        </div>
        <BaseInput
          v-model="confirmation"
          name="confirmPassword"
          label="Confirmer le mot de passe"
          type="password"
          placeholder="Saisissez-le à nouveau"
          autocomplete="new-password"
          :clearable="false"
          required
          :disabled="submitting"
          :error="confirmError"
        />
        <BaseButton
          type="submit"
          class="mt-epolia-xs"
          label="Enregistrer le mot de passe"
          :loading="submitting"
        />
        <div
          class="mt-epolia-xs flex items-start gap-epolia-xs rounded-epolia bg-epolia-secondary-hover p-epolia-sm text-epolia-body-small text-epolia-text-secondary"
        >
          <BaseIcon :icon="InfoIcon" :size="20" class="text-epolia-primary" />
          <p>Vous serez déconnecté de tous vos appareils.</p>
        </div>
      </form>
    </div>
  </PasswordRecoveryLayout>
</template>
<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from 'vue'
import LockIcon from '~icons/material-symbols/lock-outline'
import CheckIcon from '~icons/material-symbols/check-circle-rounded'
import InfoIcon from '~icons/material-symbols/info-rounded'
import PasswordRecoveryLayout from '@/domains/auth/components/PasswordRecoveryLayout.vue'
import { useResetPassword } from '@/domains/auth/composables/useResetPassword'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { passwordHelp, newPasswordError } from '@/domains/auth/passwordPolicy'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseInput from '@/shared/components/BaseInput.vue'

const auth = useAuthStore()
const {
  email,
  newPassword,
  confirmation,
  newError,
  confirmError,
  error,
  checking,
  submitting,
  inspect,
  submit,
  back,
} = useResetPassword()
const meetsLength = computed(() => !newPasswordError(newPassword.value))
const form = useTemplateRef('form')
const feedback = useTemplateRef<InstanceType<typeof BaseAlert>>('feedback')
async function submitForm() {
  await submit()
  await nextTick()
  if (error.value) feedback.value?.$el.focus()
  else
    Array.from(form.value?.querySelectorAll('input') ?? [])
      .find((field) => field.getAttribute('aria-invalid') === 'true')
      ?.focus()
}
</script>
