<template>
  <AuthLayout
    title="Vérification"
    :back-to="returnProfile ?? { name: 'home' }"
    :back-label="returnProfile ? 'Retour' : 'Retour à l’accueil'"
  >
    <form
      v-if="editing"
      ref="correctionForm"
      novalidate
      class="flex flex-col gap-epolia-lg"
      @submit.prevent="submitCorrection"
    >
      <BaseTitle>Modifier l’adresse e-mail</BaseTitle>
      <BaseInput
        v-model="correctedEmail"
        name="email"
        label="Adresse e-mail"
        placeholder="marie.dupont@email.fr"
        type="email"
        autocomplete="email"
        required
        :disabled="sending || locked"
        :error="emailError"
      />
      <BaseAlert
        ref="correctionAlert"
        class="empty:sr-only"
        tabindex="-1"
        :message="resendMessage"
        variant="error"
        announcement="assertive"
      />
      <BaseButton
        type="submit"
        :label="secondsLeft ? `Envoyer le code dans ${countdown}` : 'Envoyer le code'"
        :loading="sending"
        :disabled="secondsLeft > 0 || unchanged || locked"
      />
      <BaseButton
        v-if="email"
        label="Annuler"
        variant="tertiary"
        :disabled="sending"
        @click="cancelCorrection"
      />
    </form>
    <form v-else novalidate class="flex flex-col gap-epolia-lg" @submit.prevent="verify">
      <span class="email-verification-icon">
        <BaseIcon :icon="IconMail" />
      </span>

      <BaseTitle v-if="locked">Vérification</BaseTitle>
      <div v-else class="flex flex-col gap-epolia-xs">
        <BaseTitle>Vérifiez votre boîte mail</BaseTitle>
        <p v-if="auth.verificationEmailSent === false" class="text-epolia-text-secondary">
          Votre compte est créé, mais le code n’a pas pu être envoyé à
          <span class="text-epolia-text">{{ email }}</span
          >. Demandez un nouveau code.
        </p>
        <p v-else-if="auth.verificationEmailSent" class="text-epolia-text-secondary">
          Nous avons envoyé un code à 6 chiffres à <span class="text-epolia-text">{{ email }}</span
          >.
        </p>
        <p v-else class="text-epolia-text-secondary">
          Saisissez le code à 6 chiffres envoyé à <span class="text-epolia-text">{{ email }}</span
          >.
        </p>
        <BaseButton
          label="Modifier l’adresse e-mail"
          variant="tertiary"
          class="self-start px-0"
          :disabled="sending || verifying"
          @click="editAddress"
        />
      </div>

      <div v-if="!locked" class="flex flex-col gap-epolia-xs">
        <BaseCodeInput
          ref="codeInput"
          v-model="code"
          name="code"
          label="Code de vérification"
          :help="blockedMessage ? undefined : 'Le code est valable 10 minutes.'"
          :error="codeError"
          :disabled="Boolean(blockedMessage) || verifying || sending"
        />
        <BaseAlert
          ref="blockedAlert"
          class="empty:sr-only"
          tabindex="-1"
          :message="blockedMessage"
          variant="warning"
          announcement="polite"
        />
      </div>

      <div v-if="!locked" class="flex flex-col items-center gap-epolia-md">
        <BaseButton
          v-if="blockedMessage"
          class="w-full"
          :label="
            secondsLeft > 0
              ? `Recevoir un nouveau code dans ${countdown}`
              : 'Recevoir un nouveau code'
          "
          :loading="sending"
          :disabled="secondsLeft > 0"
          @click="requestNewCode"
        />
        <BaseButton
          v-else
          class="w-full"
          type="submit"
          label="Vérifier"
          :loading="verifying"
          :disabled="!canVerify"
        />
        <BaseAlert
          class="empty:sr-only"
          :message="formError"
          variant="error"
          announcement="assertive"
        />

        <p
          v-if="!blockedMessage"
          class="flex flex-wrap items-center justify-center gap-x-epolia-2xs text-center text-epolia-body-small text-epolia-text-secondary"
        >
          <span>Vous n’avez rien reçu ?</span>
          <span v-if="secondsLeft > 0">Renvoyer le code dans {{ countdown }}</span>
          <BaseButton
            v-else
            label="Renvoyer le code"
            variant="tertiary"
            class="px-0 text-epolia-body-small"
            :loading="sending"
            :disabled="verifying"
            @click="requestNewCode"
          />
        </p>
      </div>

      <BaseAlert
        ref="deliveryAlert"
        class="empty:sr-only"
        tabindex="-1"
        :message="resendMessage"
        :variant="resendFailed ? 'error' : 'success'"
        announcement="polite"
      />
      <BaseAlert v-if="!locked" message="Pensez à regarder dans vos courriers indésirables." />
      <BaseAlert
        v-if="auth.persistenceFailed"
        message="Votre session est active pour cette utilisation. Elle n’a pas pu être enregistrée sur cet appareil."
        variant="warning"
      />
    </form>
  </AuthLayout>
</template>

<script setup lang="ts">
import IconMail from '~icons/material-symbols/mail'
import AuthLayout from '@/domains/auth/components/AuthLayout.vue'
import { useEmailVerification } from '@/domains/auth/composables/useEmailVerification'
import BaseInput from '@/shared/components/BaseInput.vue'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseCodeInput from '@/shared/components/BaseCodeInput.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const {
  returnProfile,
  auth,
  email,
  editing,
  correctedEmail,
  emailError,
  unchanged,
  editAddress,
  cancelCorrection,
  submitCorrection,
  code,
  codeError,
  blockedMessage,
  formError,
  verifying,
  canVerify,
  sending,
  resendMessage,
  resendFailed,
  locked,
  secondsLeft,
  countdown,
  verify,
  requestNewCode,
} = useEmailVerification()
</script>

<style scoped>
@layer components {
  .email-verification-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 4rem;
    height: 4rem;
    border-radius: 9999px;
    background-color: var(--color-epolia-secondary-hover);
    color: var(--color-epolia-primary);
  }
}
</style>
