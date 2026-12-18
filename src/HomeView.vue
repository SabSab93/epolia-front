<template>
  <div class="flex min-h-dvh flex-col" :class="{ 'customer-home': showCustomerNavigation }">
    <main
      ref="content"
      tabindex="-1"
      class="epolia-screen-padding flex flex-1 flex-col items-center gap-epolia-md bg-epolia-secondary-hover text-epolia-text outline-none [--epolia-screen-block:var(--spacing-epolia-xl)]"
    >
      <AppHeader class="max-w-4xl!" />
      <div class="@container flex w-full max-w-4xl flex-col gap-epolia-xs">
        <BaseLoader
          :loading="checkingSession"
          :class="checkingSession ? 'justify-center' : 'sr-only'"
          label="Vérification de la session…"
        />
        <template v-if="auth.status === 'unavailable'">
          <BaseAlert
            message="Impossible de vérifier la session. Réessayez."
            variant="error"
            announcement="assertive"
          />
          <BaseButton
            label="Réessayer"
            variant="secondary"
            :loading="auth.isRestoring"
            @click="retrySession"
          />
        </template>
        <template v-else-if="auth.isAuthenticated || auth.removalFailed || signingOut">
          <BaseButton
            label="Se déconnecter"
            variant="secondary"
            class="self-end @max-[14rem]:px-epolia-2xs"
            :loading="signingOut"
            @click="signOut"
          />
        </template>
        <div
          v-else-if="!auth.isRestoring"
          class="grid w-full max-w-sm grid-cols-1 gap-epolia-xs self-end @min-[18rem]:grid-cols-2"
        >
          <BaseButton
            label="S’inscrire"
            variant="primary"
            class="w-full"
            @click="openRegistration"
          />
          <BaseButton label="Se connecter" variant="secondary" class="w-full" @click="openLogin" />
        </div>
        <BaseAlert
          :message="
            auth.removalFailed
              ? 'Le jeton enregistré sur cet appareil n’a pas pu être effacé. Réessayez de vous déconnecter.'
              : ''
          "
          variant="error"
          announcement="assertive"
        />
        <BaseAlert
          :message="
            auth.isAuthenticated && auth.persistenceFailed
              ? 'Votre nouvelle session est active. Elle n’a pas pu être enregistrée sur cet appareil.'
              : ''
          "
          variant="warning"
          announcement="polite"
        />
        <BaseAlert
          :message="signedOut ? 'Vous êtes déconnecté.' : ''"
          variant="success"
          announcement="polite"
        />
      </div>
      <StudentDirectory />
    </main>
    <CustomerNavigation v-if="showCustomerNavigation" />
  </div>
</template>

<script setup lang="ts">
import AppHeader from '@/AppHeader.vue'
import { useHomeView } from '@/composables/useHomeView'
import CustomerNavigation from '@/domains/profile/components/CustomerNavigation.vue'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import StudentDirectory from '@/domains/profile/components/StudentDirectory.vue'

const {
  auth,
  checkingSession,
  showCustomerNavigation,
  signingOut,
  signedOut,
  retrySession,
  signOut,
  openRegistration,
  openLogin,
} = useHomeView()
</script>

<style scoped>
/* On short landscape screens let the whole page scroll, including the navigation. */
@media (min-height: 30rem) {
  .customer-home {
    height: 100dvh;
  }

  .customer-home > main {
    min-height: 0;
    overflow-y: auto;
  }
}
</style>
