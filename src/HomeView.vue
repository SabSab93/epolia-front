<template>
  <div class="flex min-h-dvh flex-col" :class="{ 'epolia-browse-layout': auth.activeProfile }">
    <main
      ref="content"
      tabindex="-1"
      class="epolia-screen-padding flex flex-1 flex-col items-center overflow-x-clip bg-epolia-page text-epolia-text outline-none [--epolia-screen-block:0px]"
    >
      <div class="@container relative isolate flex w-full max-w-[22.375rem] flex-col pb-epolia-xl">
        <div class="home-art" aria-hidden="true">
          <span class="hero-top"></span>
          <span class="hero-side"></span>
          <span class="hero-rays"></span>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-epolia-xs pt-epolia-sm">
          <div>
            <RouterLink
              :to="{ name: 'home' }"
              aria-label="Accueil Epolia"
              class="epolia-home-link block text-[1.625rem]"
            >
              epolia.
            </RouterLink>
            <p
              v-if="auth.hasBothProfiles"
              class="text-epolia-body-small text-epolia-text-secondary"
            >
              {{ showCustomerNavigation ? 'Profil particulier' : 'Profil étudiant' }}
            </p>
          </div>
          <div
            v-if="!auth.activeProfile"
            class="ms-auto flex max-w-full flex-wrap items-center justify-end gap-epolia-xs"
          >
            <RouterLink
              v-if="auth.user && !auth.user.emailVerified"
              :to="{ name: 'email-verification' }"
              class="inline-flex min-h-12 items-center font-semibold text-epolia-primary"
            >
              Confirmer mon adresse e-mail
            </RouterLink>
            <BaseButton
              v-if="auth.isAuthenticated || auth.removalFailed || signingOut"
              label="Se déconnecter"
              variant="secondary"
              class="rounded-full border-2 px-[1.125rem] py-epolia-xs text-epolia-body-small font-bold"
              :loading="signingOut"
              @click="signOut"
            />
            <BaseButton
              v-else-if="!auth.isRestoring && auth.status !== 'unavailable'"
              label="Se connecter"
              variant="secondary"
              class="rounded-full border-2 px-[1.125rem] py-epolia-xs text-epolia-body-small font-bold"
              @click="openLogin"
            />
          </div>
        </div>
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
        <BaseAlert
          class="not-empty:mt-epolia-md"
          :message="
            auth.removalFailed
              ? 'Déconnexion non confirmée. Réessayez de vous déconnecter avant de laisser cet appareil sans surveillance.'
              : ''
          "
          variant="error"
          announcement="assertive"
        />
        <BaseAlert
          class="not-empty:mt-epolia-md"
          :message="
            auth.isAuthenticated && auth.persistenceFailed
              ? 'Votre nouvelle session est active. Elle n’a pas pu être enregistrée sur cet appareil.'
              : ''
          "
          variant="warning"
          announcement="polite"
        />
        <BaseAlert
          class="not-empty:mt-epolia-md"
          :message="signedOut ? 'Vous êtes déconnecté.' : ''"
          variant="success"
          announcement="polite"
        />
        <BaseTitle
          level="h1"
          class="my-epolia-lg text-[2.25rem]! leading-[1.05]! @max-[20rem]:text-epolia-title-lg! @max-[14rem]:text-epolia-title-md! @max-[14rem]:[font-stretch:75%]!"
        >
          Trouvez un<br />
          étudiant<br />
          talentueux
          <span
            class="mt-epolia-xs block w-fit max-w-full rounded-full bg-epolia-text px-3.5 pt-0.5 pb-1.5 text-[1.75rem] leading-[1.08] text-epolia-accent @max-[20rem]:text-epolia-title-md @max-[14rem]:rounded-3xl @max-[14rem]:text-epolia-title-sm"
            >près de chez vous.</span
          >
        </BaseTitle>
        <StudentDirectory />
        <StudentSignupBanner
          v-if="
            !auth.isAuthenticated &&
            !auth.isRestoring &&
            auth.status !== 'unavailable' &&
            !auth.removalFailed
          "
        />
      </div>
    </main>
    <StudentNavigation v-if="auth.activeProfile === AccountRoleEnum.Student" />
    <CustomerNavigation v-else-if="showCustomerNavigation" />
  </div>
</template>

<script setup lang="ts">
import StudentNavigation from '@/domains/profile/components/StudentNavigation.vue'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useHomeView } from '@/composables/useHomeView'
import CustomerNavigation from '@/domains/profile/components/CustomerNavigation.vue'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import StudentSignupBanner from '@/domains/profile/components/StudentSignupBanner.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'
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
  openLogin,
} = useHomeView()
</script>

<style scoped>
.home-art {
  position: absolute;
  z-index: -1;
  inset: 0 calc(-1 * var(--spacing-epolia-md));
  pointer-events: none;
  overflow-y: clip;
}
.home-art span {
  position: absolute;
  background: var(--color-epolia-accent);
  mask: var(--shape) center no-repeat;
}
.hero-top {
  --shape: url('@/assets/svg/home/hero-top.svg');
  width: 230px;
  height: 210px;
  top: -78px;
  right: -76px;
}
.home-art .hero-side {
  --shape: url('@/assets/svg/home/hero-side.svg');
  width: 220px;
  height: 200px;
  top: 15.625rem;
  left: -96px;
  background: var(--color-epolia-primary);
}
.hero-rays {
  --shape: url('@/assets/svg/home/hero-rays.svg');
  width: 48px;
  height: 48px;
  top: 7.375rem;
  right: 12px;
}
@container (width < 20rem) {
  .hero-rays {
    display: none;
  }
}
@container (width < 17rem) {
  .hero-top,
  .home-art .hero-side {
    display: none;
  }
}
</style>
