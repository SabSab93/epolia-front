<template>
  <div class="flex min-h-dvh flex-col bg-epolia-page text-epolia-text">
    <main
      class="epolia-screen-padding @container mx-auto w-full max-w-md flex-1 [--epolia-screen-block:0px]"
    >
      <div
        class="flex min-h-16 items-center gap-epolia-xs"
        :class="{ 'dashboard-header': !summary }"
      >
        <img
          v-if="!summary"
          src="@/assets/images/epolia-brand.png"
          class="block h-auto w-32 max-w-full"
          alt="Epolia"
        />
        <BaseTitle
          ref="heading"
          level="h1"
          tabindex="-1"
          class="min-w-0 flex-1 font-epolia-body! text-[1.125rem]! font-semibold! outline-none"
        >
          {{ summary ? 'Mon profil' : 'Tableau de bord' }}
        </BaseTitle>
        <div class="shrink-0"><AppHeader :settings="summary" /></div>
      </div>
      <div class="grid gap-epolia-md pt-1 pb-epolia-lg">
        <div
          class="flex flex-wrap items-center gap-epolia-sm"
          :class="{ 'rounded-2xl border border-epolia-border bg-epolia-surface p-3.5': summary }"
        >
          <BaseLoader v-if="pending" loading label="Chargement du profil…" />
          <template v-else-if="failed">
            <BaseAlert message="Impossible de charger votre profil." variant="error" />
            <BaseButton label="Réessayer" variant="tertiary" @click="retryProfile" />
          </template>
          <template v-else>
            <BaseAvatar v-if="initials" alt="" :initials="initials" :size="summary ? 'lg' : 'md'" />
            <div class="min-w-0 flex-1 basis-32 wrap-anywhere">
              <p class="text-[1.125rem] leading-6 font-semibold">
                {{
                  summary
                    ? shortName || 'Profil étudiant'
                    : 'Bonjour' + (firstName ? ' ' + firstName : '')
                }}
              </p>
              <p v-if="education" class="mt-1 text-epolia-body-small text-epolia-text-secondary">
                {{ education }}
              </p>
              <p
                v-if="verification?.status === 'APPROVED' && allowsPublicProfile"
                class="mt-1 flex w-fit items-center gap-1 rounded-full bg-epolia-secondary-hover px-2 py-1 text-xs font-medium text-epolia-primary"
              >
                <BaseIcon :icon="VerifiedIcon" :size="20" class="size-4!" />Justificatif accepté
              </p>
            </div>
          </template>
        </div>
        <StudentPublicationCard :compact="!summary" :needs-resume="needsResume" />
        <section class="grid min-w-0 gap-epolia-xs">
          <BaseTitle
            level="h2"
            class="font-epolia-body! text-[1.125rem]! font-semibold!"
            :class="{ 'sr-only': summary }"
            >Gestion du profil</BaseTitle
          >
          <BaseCard class="rounded-2xl px-3.5! py-1!">
            <div class="divide-y divide-epolia-border">
              <RouterLink
                v-for="row in links"
                :key="row.to"
                :to="{ name: row.to }"
                class="profile-row"
              >
                <span class="row-icon"><BaseIcon :icon="row.icon" :size="20" /></span>
                <span class="min-w-0 flex-1"
                  >{{ row.label }}<span v-if="row.detail" class="row-detail">{{ row.detail }}</span
                  ><span
                    v-if="
                      row.to === 'student-studies' &&
                      validUntil &&
                      verification?.status === 'APPROVED' &&
                      allowsPublicProfile
                    "
                    class="mt-1 block w-fit rounded-full bg-epolia-secondary-hover px-2 py-1 text-xs text-epolia-primary"
                    >Valide jusqu’au {{ validUntil }}</span
                  ></span
                >
                <BaseIcon :icon="ChevronIcon" :size="20" class="text-epolia-text-secondary" />
              </RouterLink>
              <div class="profile-row flex-wrap">
                <span class="row-icon"><BaseIcon :icon="SchoolIcon" :size="20" /></span>
                <div class="min-w-0 flex-1 basis-28">
                  <BaseTitle
                    ref="verificationHeading"
                    tabindex="-1"
                    level="h3"
                    class="font-epolia-body! text-epolia-body! font-medium!"
                    >Justificatif étudiant</BaseTitle
                  >
                  <div
                    role="status"
                    aria-label="Statut du justificatif"
                    aria-atomic="true"
                    :class="{ 'sr-only': !verification }"
                  >
                    <p
                      v-if="verification"
                      class="text-epolia-body-small"
                      :class="statusStyles[verification.status]"
                    >
                      {{ statusLabels[verification.status] }}
                    </p>
                  </div>
                </div>
                <BaseLoader v-if="loading" label="Chargement du statut…" />
                <template v-else-if="error">
                  <BaseAlert :message="error" variant="error" announcement="polite" />
                  <BaseButton
                    label="Réessayer"
                    variant="tertiary"
                    class="px-0"
                    @click="retryVerification"
                  />
                </template>
                <BaseButton
                  v-else-if="verification"
                  label="Voir le statut"
                  variant="tertiary"
                  class="px-0 text-epolia-body-small"
                  @click="$router.push({ name: 'student-verification-status' })"
                />
                <BaseButton
                  v-else
                  label="Déposer mon justificatif"
                  variant="tertiary"
                  class="px-0 text-epolia-body-small"
                  @click="$router.push({ name: 'student-verification' })"
                />
              </div>
            </div>
          </BaseCard>
        </section>
        <BaseCard v-if="summary" class="rounded-2xl px-3.5! py-1!">
          <div class="divide-y divide-epolia-border">
            <RouterLink class="profile-row" :to="{ name: 'student-dashboard' }">
              <BaseIcon :icon="BackIcon" :size="20" />Tableau de bord
            </RouterLink>
            <button
              type="button"
              class="profile-row w-full text-epolia-error"
              aria-haspopup="dialog"
              @click="confirmLogout = true"
            >
              <BaseIcon :icon="LogoutIcon" :size="20" />Se déconnecter
            </button>
          </div>
        </BaseCard>
      </div>
    </main>
    <StudentNavigation :summary="summary" />
    <BaseModal
      v-model:open="confirmLogout"
      title="Se déconnecter"
      description="Voulez-vous vous déconnecter de votre compte Epolia ?"
      confirmation
    >
      <template #actions><BaseButton label="Se déconnecter" @click="auth.logout" /></template>
    </BaseModal>
  </div>
</template>
<script setup lang="ts">
import { ref, useTemplateRef, watch } from 'vue'
import BackIcon from '~icons/material-symbols/arrow-back-rounded'
import ChevronIcon from '~icons/material-symbols/chevron-right-rounded'
import LogoutIcon from '~icons/material-symbols/logout-rounded'
import SchoolIcon from '~icons/material-symbols/school-rounded'
import VerifiedIcon from '~icons/material-symbols/verified-rounded'
import AppHeader from '@/AppHeader.vue'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import StudentNavigation from '@/domains/profile/components/StudentNavigation.vue'
import StudentPublicationCard from '@/domains/profile/components/StudentPublicationCard.vue'
import { useStudentDashboard } from '@/domains/profile/composables/useStudentDashboard'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseAvatar from '@/shared/components/BaseAvatar.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseModal from '@/shared/components/BaseModal.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const props = defineProps<{ summary?: boolean }>()
const auth = useAuthStore()
const confirmLogout = ref(false)
const {
  firstName,
  shortName,
  initials,
  education,
  links,
  validUntil,
  needsResume,
  pending,
  failed,
  load,
  verification,
  allowsPublicProfile,
  loading,
  error,
  reload,
} = useStudentDashboard(() => props.summary)
const heading = useTemplateRef<InstanceType<typeof BaseTitle>>('heading')
const verificationHeading = useTemplateRef<InstanceType<typeof BaseTitle>>('verificationHeading')
watch([heading, () => props.summary], () => heading.value?.$el.focus(), { flush: 'post' })
function retryProfile() {
  heading.value?.$el.focus()
  void load()
}
function retryVerification() {
  verificationHeading.value?.$el.focus()
  reload()
}
const statusLabels = {
  PENDING: 'En cours de vérification',
  APPROVED: 'Accepté',
  REJECTED: 'Refusé',
}
const statusStyles = {
  PENDING: 'text-epolia-text-secondary',
  APPROVED: 'text-epolia-primary',
  REJECTED: 'text-epolia-error',
}
</script>
<style scoped>
.dashboard-header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(3rem, 1fr);
}
.dashboard-header > div {
  justify-self: end;
}
.profile-row {
  display: flex;
  align-items: center;
  gap: var(--spacing-epolia-sm);
  min-height: 3.25rem;
  padding-block: var(--spacing-epolia-sm);
  text-align: start;
  font-weight: 500;
  overflow-wrap: anywhere;
}
.row-icon {
  display: grid;
  place-items: center;
  flex: none;
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 0.75rem;
  color: var(--color-epolia-primary);
  background: var(--color-epolia-secondary-active);
}
.row-detail {
  display: block;
  margin-top: 0.25rem;
  color: var(--color-epolia-text-secondary);
  font-size: var(--text-epolia-body-small);
  font-weight: 400;
}
@container (max-width: 15rem) {
  .profile-row > .row-icon,
  .profile-row > svg {
    display: none;
  }
  .profile-row {
    font-size: var(--text-epolia-body-small);
  }
  a.profile-row {
    text-decoration: underline;
  }
}
@media (max-width: 21rem) {
  .dashboard-header {
    grid-template-columns: minmax(0, 1fr) 3rem;
  }
  .dashboard-header img {
    display: none;
  }
}
</style>
