<template>
  <AuthLayout
    :title="
      showTerms
        ? 'Conditions d’utilisation'
        : step === 'code'
          ? 'Vérification'
          : isStudent
            ? 'Devenir prestataire'
            : 'Créer un compte'
    "
    :back-to="returnProfile ?? { name: 'choose-role', query: { ...contactQuery, role } }"
    :back-label="
      showTerms
        ? 'Revenir au formulaire'
        : step === 'address'
          ? returnProfile
            ? 'Retour à la fiche'
            : 'Retour au choix du compte'
          : 'Modifier l’adresse e-mail'
    "
    :back-action="showTerms ? closeTerms : step === 'address' ? undefined : changeAddress"
  >
    <form
      v-if="step === 'address'"
      ref="addressForm"
      novalidate
      class="flex flex-col gap-epolia-md"
      :aria-busy="!!pending"
      @submit.prevent="termsAvailable && !termsVersionRejected && start()"
    >
      <div class="flex flex-col gap-epolia-xs">
        <BaseTitle>{{ isStudent ? 'Proposez vos services' : 'Créez votre compte' }}</BaseTitle>
        <p class="text-epolia-text-secondary">
          {{
            isStudent
              ? 'Créez votre compte, puis complétez votre profil étape par étape. Vous pourrez reprendre à tout moment.'
              : 'Gratuit et sans engagement.'
          }}
        </p>
      </div>
      <BaseAlert
        v-if="isStudent"
        title="Réservé aux étudiants majeurs"
        message="Vous devez avoir 18 ans ou plus et fournir un certificat de scolarité ou une carte étudiante de l’année en cours. Ils sont vérifiés par notre équipe et jamais visibles par les clients."
      />
      <p class="text-epolia-body-small text-epolia-text-secondary">
        Tous les champs marqués d’un * sont obligatoires.
      </p>

      <BaseInput
        v-model="email"
        name="email"
        label="Adresse e-mail"
        placeholder="marie.dupont@email.fr"
        type="email"
        autocomplete="email"
        required
        :disabled="!!pending"
        :error="emailError"
      />
      <p class="text-epolia-body-small text-epolia-text-secondary">
        Nous utilisons votre adresse pour vous envoyer un code de vérification. Nous supprimons les
        données temporaires 24 h après la dernière demande de code. Aucun démarchage ni relance
        automatique.
      </p>
      <BaseAlert
        class="empty:sr-only"
        :message="
          termsAvailable && !termsVersionRejected
            ? error
            : 'L’inscription est indisponible pour le moment.'
        "
        variant="error"
        announcement="assertive"
      />
      <BaseButton
        :label="secondsLeft ? 'Recevoir un code dans ' + countdown : 'Recevoir un code'"
        type="submit"
        :loading="pending === 'send'"
        :disabled="!!secondsLeft || !termsAvailable || termsVersionRejected"
      />
      <BaseButton
        label="J’ai déjà un code"
        variant="secondary"
        :disabled="!!pending || !termsAvailable || termsVersionRejected"
        @click="start(true)"
      />
      <AuthLink :to="{ name: 'login', query: contactQuery }" class="justify-center"
        >Se connecter</AuthLink
      >
      <hr class="border-epolia-border" />
      <RouterLink
        :to="{
          name: 'register',
          query: {
            ...contactQuery,
            role: isStudent ? AccountRoleEnum.Customer : AccountRoleEnum.Student,
          },
        }"
        class="register-role-link border border-epolia-border"
      >
        <span class="register-role-icon">
          <BaseIcon :icon="isStudent ? IconGroup : IconSchool" :size="20" />
        </span>
        <span class="flex min-w-0 flex-1 flex-col text-epolia-body-small font-semibold">
          <span class="text-epolia-text">{{
            isStudent ? 'Vous cherchez de l’aide ?' : 'Vous êtes étudiant ?'
          }}</span>
          <span class="text-epolia-primary">{{
            isStudent ? 'Créer un compte particulier' : 'Proposer mes services sur Epolia'
          }}</span>
        </span>
        <BaseIcon :icon="IconArrowForward" :size="20" class="text-epolia-primary" />
      </RouterLink>
    </form>

    <form
      v-else-if="step === 'code'"
      novalidate
      class="flex flex-col gap-epolia-md"
      :aria-busy="!!pending"
      @submit.prevent="verifyCode"
    >
      <div class="flex flex-col gap-epolia-xs">
        <BaseTitle>Vérifiez votre boîte mail</BaseTitle>
        <p class="text-epolia-text-secondary">
          Saisissez le dernier code à 6 chiffres reçu à
          <strong class="wrap-anywhere text-epolia-text">{{ email }}</strong
          >.
        </p>
      </div>
      <BaseCodeInput
        ref="codeInput"
        v-model="code"
        name="code"
        label="Code de vérification"
        help="Le code est valable 10 minutes."
        :error="codeError"
        :disabled="!!pending"
      />
      <BaseAlert class="empty:sr-only" :message="error" variant="error" announcement="assertive" />
      <BaseAlert class="empty:sr-only" :message="notice" variant="success" announcement="polite" />
      <BaseButton
        label="Vérifier"
        type="submit"
        :disabled="!canVerify"
        :loading="pending === 'verify'"
      />
      <div class="flex flex-col gap-epolia-xs text-center">
        <p class="text-epolia-body-small text-epolia-text-secondary">
          Vous n’avez rien reçu ? Pensez à vérifier vos courriers indésirables.
        </p>
        <BaseButton
          ref="resendButton"
          :label="secondsLeft ? 'Renvoyer le code dans ' + countdown : 'Renvoyer le code'"
          variant="tertiary"
          :disabled="!!secondsLeft || !!pending"
          :loading="pending === 'send'"
          @click="sendCode"
        />
        <span role="status" class="sr-only">
          <template v-if="!secondsLeft">Renvoyer le code</template>
          <template v-else-if="needsNewCode"
            >Vous pourrez demander un nouveau code à la fin du décompte.</template
          >
        </span>
      </div>
    </form>

    <section
      v-else-if="step === 'login'"
      ref="existingAccount"
      tabindex="-1"
      aria-labelledby="registration-login"
      class="flex flex-col gap-epolia-md"
    >
      <BaseTitle id="registration-login">Retrouvez votre compte</BaseTitle>
      <p>
        Un compte existe déjà pour cette adresse. Connectez-vous ou réinitialisez votre mot de passe
        pour continuer.
      </p>
      <AuthLink :to="{ name: 'login', query: contactQuery }" class="justify-center"
        >Se connecter</AuthLink
      >
      <AuthLink :to="{ name: 'forgot-password', query: contactQuery }" class="justify-center"
        >Mot de passe oublié ?</AuthLink
      >
    </section>

    <RegistrationTerms v-else-if="showTerms" @accept="closeTerms(true)" @decline="declineTerms" />

    <form
      v-else
      ref="form"
      novalidate
      class="flex flex-col gap-epolia-md"
      :aria-busy="submitting"
      @submit.prevent="submit"
    >
      <BaseTitle>Complétez votre inscription</BaseTitle>
      <p class="wrap-anywhere">
        Adresse confirmée <strong>{{ email }}</strong>
      </p>
      <p class="text-epolia-body-small text-epolia-text-secondary">
        Vous avez 30 minutes pour terminer votre inscription. Tous les champs marqués d’un * sont
        obligatoires.
      </p>
      <div class="register-names">
        <BaseInput
          v-model="firstName"
          name="firstName"
          label="Prénom"
          placeholder="Marie"
          autocomplete="given-name"
          :error="errors.firstName"
          required
          :disabled="submitting"
        />
        <BaseInput
          v-model="lastName"
          name="lastName"
          label="Nom"
          placeholder="Dupont"
          autocomplete="family-name"
          :error="errors.lastName"
          required
          :disabled="submitting"
        />
      </div>
      <BaseInput
        v-model="birthDate"
        name="birthDate"
        label="Date de naissance"
        type="date"
        autocomplete="bday"
        :help="errors.birthDate ? undefined : birthDateHelp"
        :clearable="false"
        required
        :disabled="submitting"
        :error="errors.birthDate"
      />
      <BaseInput
        v-model="password"
        name="password"
        label="Mot de passe"
        type="password"
        autocomplete="new-password"
        :clearable="false"
        :help="errors.password ? undefined : '8 caractères minimum.'"
        :error="errors.password"
        required
        :disabled="submitting"
      />
      <div
        v-if="termsAvailable && !termsVersionRejected"
        ref="termsActions"
        class="flex flex-col items-start gap-epolia-xs"
      >
        <BaseCheckbox
          :model-value="termsAccepted"
          name="termsAccepted"
          label="J’accepte les conditions générales d’utilisation"
          :error="errors.termsAccepted"
          :disabled="submitting"
          required
          @update:model-value="changeTermsAcceptance"
        />
        <BaseButton
          label="Lire les conditions générales d’utilisation"
          variant="tertiary"
          class="border-0 px-0 text-start text-epolia-body-small underline underline-offset-4"
          :disabled="submitting"
          @click="openTerms()"
        />
        <p role="status" class="text-epolia-body-small text-epolia-text-secondary">
          {{
            termsAccepted
              ? 'Conditions d’utilisation acceptées.'
              : errors.termsAccepted
                ? ''
                : 'À accepter pour créer votre compte.'
          }}
        </p>
      </div>
      <BaseAlert
        ref="feedback"
        tabindex="-1"
        class="empty:sr-only"
        :message="errorMessage"
        variant="error"
        announcement="assertive"
      />
      <BaseButton
        :label="isStudent ? 'Créer mon compte et continuer' : 'Créer mon compte'"
        type="submit"
        :loading="submitting"
        :disabled="!termsAvailable || termsVersionRejected"
      />
      <p
        class="flex flex-wrap items-center justify-center gap-x-epolia-2xs text-epolia-body-small text-epolia-text-secondary"
      >
        <span>Vous avez déjà un compte ?</span>
        <AuthLink :to="{ name: 'login', query: contactQuery }">Se connecter</AuthLink>
      </p>

      <AuthLink
        v-if="errorMessage"
        :to="{ name: 'forgot-password', query: contactQuery }"
        class="justify-center"
        >Mot de passe oublié ?</AuthLink
      >
      <p class="flex items-start gap-epolia-xs text-epolia-body-small text-epolia-text-secondary">
        <BaseIcon :icon="IconLock" :size="20" class="shrink-0" />
        <span>{{
          isStudent
            ? 'Votre nom complet reste privé.'
            : 'Votre nom de famille et votre adresse e-mail ne sont jamais affichés publiquement.'
        }}</span>
      </p>
    </form>
  </AuthLayout>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'
import IconArrowForward from '~icons/material-symbols/arrow-forward'
import IconGroup from '~icons/material-symbols/group'
import IconLock from '~icons/material-symbols/lock'
import IconSchool from '~icons/material-symbols/school'
import AuthLayout from '@/domains/auth/components/AuthLayout.vue'
import AuthLink from '@/domains/auth/components/AuthLink.vue'
import RegistrationTerms from '@/domains/auth/components/RegistrationTerms.vue'
import { useRegisterView } from '@/domains/auth/composables/useRegisterView'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseCheckbox from '@/shared/components/BaseCheckbox.vue'
import BaseCodeInput from '@/shared/components/BaseCodeInput.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseInput from '@/shared/components/BaseInput.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const {
  step,
  email,
  emailError,
  code,
  codeError,
  needsNewCode,
  error,
  notice,
  pending,
  canVerify,
  secondsLeft,
  countdown,
  start,
  sendCode,
  verifyCode,
  role,
  isStudent,
  contactQuery,
  returnProfile,
  birthDateHelp,
  termsAvailable,
  firstName,
  lastName,
  birthDate,
  password,
  showTerms,
  termsAccepted,
  termsVersionRejected,
  submitting,
  errors,
  errorMessage,
  changeAddress,
  openTerms,
  changeTermsAcceptance,
  declineTerms,
  closeTerms,
  submit,
} = useRegisterView()
</script>

<style scoped>
@layer components {
  .register-names {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
    gap: var(--spacing-epolia-sm);
  }

  .register-role-link {
    display: flex;
    align-items: center;
    gap: var(--spacing-epolia-sm);
    min-height: 3rem;
    padding: var(--spacing-epolia-sm);
    border-radius: var(--radius-xl);
    background-color: var(--color-epolia-surface);
  }

  .register-role-link:focus-visible {
    outline: 2px solid var(--color-epolia-focus);
    outline-offset: 2px;
  }

  .register-role-icon {
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    width: 2.5rem;
    height: 2.5rem;
    border-radius: 9999px;
    background-color: var(--color-epolia-secondary-hover);
    color: var(--color-epolia-primary);
  }
}
</style>
