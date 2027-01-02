<template>
  <div class="flex min-h-dvh flex-col bg-epolia-page text-epolia-text">
    <main class="epolia-screen-padding @container mx-auto w-full max-w-md flex-1">
      <div class="mb-epolia-lg flex flex-wrap items-center justify-between gap-epolia-xs">
        <BaseTitle
          ref="heading"
          level="h1"
          tabindex="-1"
          class="outline-none"
          :aria-describedby="passwordChanged ? 'password-success' : undefined"
        >
          Mon compte
        </BaseTitle>
        <ProfileSwitch :to="{ name: 'student-dashboard' }" />
      </div>

      <BaseAlert
        v-if="passwordChanged"
        id="password-success"
        class="mb-epolia-md"
        variant="success"
        message="Votre mot de passe a été modifié."
      />

      <BaseCard
        class="border-epolia-secondary-active bg-epolia-secondary-hover @max-3xs:px-epolia-xs"
      >
        <BaseLoader v-if="loading" loading show-label label="Chargement du profil…" />
        <template v-else-if="failed">
          <BaseAlert
            message="Impossible de charger votre profil."
            variant="error"
            announcement="assertive"
          />
          <BaseButton label="Réessayer" variant="secondary" @click="retryProfile" />
        </template>
        <div v-else class="flex flex-col items-start gap-epolia-md @3xs:flex-row @3xs:items-center">
          <BaseAvatar
            v-if="initials"
            alt=""
            :initials="initials"
            size="xl"
            class="identity-avatar rounded-full ring-2 ring-epolia-surface"
          />
          <div class="min-w-0 max-w-full">
            <p v-if="fullName" class="font-epolia-heading text-epolia-title-sm font-bold">
              {{ fullName }}
            </p>
            <p class="text-epolia-body-small text-epolia-text-secondary">Profil particulier</p>
            <BaseButton
              label="Ajouter une photo"
              variant="tertiary"
              class="px-0 text-epolia-body-small"
              aria-description="Bientôt disponible"
              aria-haspopup="dialog"
              @click="notice = 'Ajouter une photo'"
            >
              <template #icon-left><BaseIcon :icon="CameraIcon" :size="20" /></template>
            </BaseButton>
          </div>
        </div>
      </BaseCard>

      <BaseTitle level="h2" class="mt-epolia-lg mb-epolia-sm">Paramètres</BaseTitle>
      <BaseCard class="py-0 @max-3xs:px-epolia-xs">
        <div class="divide-y divide-epolia-border">
          <RouterLink class="account-row" :to="{ name: 'change-password' }">
            <BaseIcon :icon="LockIcon" class="text-epolia-primary" />
            <span class="min-w-0 flex-1">Modifier mon mot de passe</span>
            <BaseIcon :icon="ChevronIcon" :size="20" class="text-epolia-text-secondary" />
          </RouterLink>
          <button
            type="button"
            class="account-row"
            aria-haspopup="dialog"
            aria-description="Bientôt disponible"
            @click="notice = 'Faire un signalement'"
          >
            <BaseIcon :icon="FlagIcon" class="text-epolia-primary" />
            <span class="min-w-0 flex-1">Faire un signalement</span>
            <BaseIcon :icon="ChevronIcon" :size="20" class="text-epolia-text-secondary" />
          </button>
          <RouterLink
            v-if="!isStudent"
            class="account-row"
            :to="{ name: 'additional-role', params: { role: AccountRoleEnum.Student } }"
          >
            <BaseIcon :icon="StudentIcon" class="text-epolia-primary" />
            <span class="min-w-0 flex-1">M’inscrire comme étudiant</span>
            <BaseIcon :icon="ChevronIcon" :size="20" class="text-epolia-text-secondary" />
          </RouterLink>
        </div>
      </BaseCard>
      <div class="mt-epolia-md flex justify-center">
        <BaseButton
          label="Se déconnecter"
          variant="tertiary"
          class="@max-3xs:px-0"
          aria-haspopup="dialog"
          @click="confirmLogout = true"
        >
          <template #icon-left><BaseIcon :icon="LogoutIcon" :size="20" /></template>
        </BaseButton>
      </div>
      <AccountVersion class="mt-epolia-xs" />
    </main>
    <CustomerNavigation />
    <BaseModal
      :open="Boolean(notice)"
      :title="notice"
      description="Bientôt disponible"
      @update:open="notice = ''"
    />
    <BaseModal
      v-model:open="confirmLogout"
      title="Se déconnecter"
      description="Voulez-vous vous déconnecter de votre compte Epolia ?"
      confirmation
    >
      <template #actions>
        <BaseButton label="Se déconnecter" @click="auth.logout" />
      </template>
    </BaseModal>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from 'vue'
import ChevronIcon from '~icons/material-symbols/chevron-right-rounded'
import FlagIcon from '~icons/material-symbols/flag-outline-rounded'
import LockIcon from '~icons/material-symbols/lock-outline'
import LogoutIcon from '~icons/material-symbols/logout-rounded'
import CameraIcon from '~icons/material-symbols/photo-camera-outline-rounded'
import StudentIcon from '~icons/material-symbols/school-rounded'
import ProfileSwitch from '@/domains/profile/components/ProfileSwitch.vue'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import AccountVersion from '@/domains/profile/components/AccountVersion.vue'
import CustomerNavigation from '@/domains/profile/components/CustomerNavigation.vue'
import { useCustomerAccount } from '@/domains/profile/composables/useCustomerAccount'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseAvatar from '@/shared/components/BaseAvatar.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseModal from '@/shared/components/BaseModal.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const auth = useAuthStore()
const { fullName, initials, isStudent, loading, failed, retry } = useCustomerAccount()
const heading = useTemplateRef<InstanceType<typeof BaseTitle>>('heading')
const confirmLogout = ref(false)
const notice = ref('')
const passwordChanged = auth.consumePasswordChange()

function focusHeading() {
  heading.value?.$el.focus()
}

function retryProfile() {
  focusHeading()
  retry()
}

onMounted(focusHeading)
</script>

<style scoped>
@reference "@/assets/main.css";

.account-row {
  @apply flex min-h-16 w-full items-center gap-epolia-sm py-epolia-xs text-start font-medium hover:text-epolia-primary focus-visible:outline-2 focus-visible:outline-epolia-focus;
}

@container (width < 21rem) {
  .identity-avatar[data-size] {
    width: 4rem;
    height: 4rem;
    font-size: var(--text-epolia-title-md);
  }
}

@container (width < 16rem) {
  .account-row svg {
    display: none;
  }
}
</style>
