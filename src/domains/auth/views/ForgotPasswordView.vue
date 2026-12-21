<template>
  <PasswordRecoveryLayout
    page-title="Mot de passe oublié"
    :title="sent ? 'Vérifiez votre boîte mail' : 'Réinitialisez votre mot de passe'"
    :icon="sent ? MailIcon : ResetIcon"
    :busy="sending"
    :back-label="sent ? 'Modifier l’adresse e-mail' : 'Retour à la connexion'"
    @back="back"
  >
    <template #description>
      <template v-if="sent"
        >Si un compte existe pour <strong class="font-semibold text-epolia-text">{{ email }}</strong
        >, vous allez recevoir un lien de réinitialisation dans quelques minutes.</template
      >
      <template v-else
        >Saisissez l’adresse e-mail de votre compte. Nous vous enverrons un lien pour choisir un
        nouveau mot de passe.</template
      >
    </template>
    <div class="flex flex-col gap-epolia-xs">
      <BaseAlert
        v-if="error"
        ref="feedback"
        tabindex="-1"
        :message="error"
        variant="error"
        announcement="assertive"
      />
      <form
        v-if="!sent"
        ref="form"
        novalidate
        class="flex flex-col gap-epolia-lg"
        :aria-busy="sending"
        @submit.prevent="submit"
      >
        <BaseInput
          v-model="email"
          label="Adresse e-mail"
          name="email"
          type="email"
          autocomplete="username"
          required
          :disabled="sending"
          :error="emailError"
          @update:model-value="clearErrors"
        />
        <BaseButton type="submit" label="Envoyer le lien" :loading="sending" />
      </form>
      <template v-else>
        <div
          class="flex items-start gap-epolia-xs rounded-epolia bg-epolia-secondary-hover p-epolia-sm text-epolia-body-small text-epolia-text-secondary"
        >
          <BaseIcon :icon="InfoIcon" :size="20" class="text-epolia-primary" />
          <p>Le lien est valable 30 minutes. Pensez à regarder dans vos courriers indésirables.</p>
        </div>
        <div
          class="mt-epolia-md flex flex-col items-center text-epolia-body-small text-epolia-text-secondary"
        >
          <p>Vous n’avez rien reçu ?</p>
          <BaseButton
            variant="tertiary"
            :label="secondsLeft ? 'Renvoyer le lien dans ' + countdown : 'Renvoyer le lien'"
            :disabled="secondsLeft > 0"
            :loading="sending"
            @click="submit"
          />
          <span role="status" class="sr-only">{{ secondsLeft ? '' : 'Renvoyer le lien' }}</span>
        </div>
      </template>
      <AuthLink :to="login" replace class="justify-center no-underline!"
        >Retour à la connexion</AuthLink
      >
    </div>
  </PasswordRecoveryLayout>
</template>
<script setup lang="ts">
import { nextTick, useTemplateRef } from 'vue'
import MailIcon from '~icons/material-symbols/mail-rounded'
import ResetIcon from '~icons/material-symbols/lock-reset-rounded'
import InfoIcon from '~icons/material-symbols/info-rounded'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseInput from '@/shared/components/BaseInput.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import AuthLink from '@/domains/auth/components/AuthLink.vue'
import PasswordRecoveryLayout from '@/domains/auth/components/PasswordRecoveryLayout.vue'
import { useForgotPassword } from '@/domains/auth/composables/useForgotPassword'

const {
  login,
  email,
  emailError,
  error,
  sent,
  sending,
  countdown,
  secondsLeft,
  back,
  send,
  clearErrors,
} = useForgotPassword()
const form = useTemplateRef('form')
const feedback = useTemplateRef<InstanceType<typeof BaseAlert>>('feedback')
async function submit() {
  await send()
  await nextTick()
  if (error.value) feedback.value?.$el.focus()
  if (emailError.value) {
    form.value?.querySelector('input')?.focus()
  }
}
</script>
