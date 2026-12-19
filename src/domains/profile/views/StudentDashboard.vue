<template>
  <div class="student-space flex min-h-dvh flex-col bg-epolia-page text-epolia-text">
    <main
      class="epolia-screen-padding @container mx-auto w-full max-w-md flex-1 [--epolia-screen-block:0px]"
    >
      <div
        class="flex min-h-16 items-center gap-epolia-xs"
        :class="{ 'dashboard-header': !summary }"
      >
        <span v-if="!summary" class="font-epolia-heading text-[1.625rem] font-extrabold"
          >epolia.</span
        >
        <BaseTitle ref="heading" level="h1" tabindex="-1" class="min-w-0 flex-1 outline-none">
          {{ summary ? 'Mon profil' : 'Tableau de bord' }}
        </BaseTitle>
        <div class="shrink-0"><AppHeader :settings="summary" /></div>
      </div>
      <div class="grid gap-epolia-md pt-epolia-2xs pb-epolia-lg">
        <BaseCard class="rounded-2xl">
          <div class="flex flex-wrap items-center gap-epolia-sm">
            <BaseLoader v-if="pending" loading label="Chargement du profil…" />
            <template v-else-if="failed">
              <BaseAlert message="Impossible de charger votre profil." variant="error" />
              <BaseButton label="Réessayer" variant="tertiary" @click="retryProfile" />
            </template>
            <template v-else>
              <BaseAvatar
                v-if="initials"
                alt=""
                :initials="initials"
                :size="summary ? 'lg' : 'md'"
              />
              <div class="min-w-0 flex-1 basis-32 wrap-anywhere">
                <div class="flex flex-wrap gap-epolia-xs items-center">
                  <BaseTitle level="h2" class="min-w-0 flex-1 basis-20">
                    {{
                      summary
                        ? shortName || 'Profil étudiant'
                        : 'Bonjour' + (firstName ? ' ' + firstName : '')
                    }}
                  </BaseTitle>
                  <BaseToggleChoice
                    v-if="!summary && auth.hasBothProfiles"
                    label="Profil actif, changer de profil ouvre son espace"
                    :options="profileOptions"
                    :model-value="auth.activeProfile"
                    size="xs"
                    class="w-38 max-w-full"
                    @update:model-value="
                      $event === AccountRoleEnum.Customer && $router.push(customerEntry)
                    "
                  />
                </div>
                <p v-if="education" class="mt-1 text-epolia-body-small text-epolia-text-secondary">
                  {{ education }}
                </p>
                <BaseTag
                  v-if="verifiedEducation"
                  label="Justificatif accepté"
                  class="profile-tag text-epolia-primary"
                >
                  <template #icon><BaseIcon :icon="VerifiedIcon" :size="20" /></template>
                </BaseTag>
              </div>
            </template>
          </div>
          <div class="grid w-full min-w-0 gap-epolia-2xs">
            <BaseButton
              label="Voir mon profil comme un client"
              disabled
              variant="secondary"
              aria-description="Indisponible"
            />
            <p class="text-center text-epolia-body-small text-epolia-text-secondary">
              Indisponible
            </p>
          </div>
        </BaseCard>
        <StudentPublicationCard
          :needs-resume="needsResume"
          :details-unavailable="pending || failed"
          @refresh-details="load"
        />
        <section class="grid min-w-0 gap-epolia-xs">
          <BaseTitle level="h2" :class="{ 'sr-only': summary }">Gestion du profil</BaseTitle>
          <BaseCard class="rounded-2xl px-3.5! py-1!">
            <div class="divide-y divide-epolia-border">
              <div v-for="row in links" :key="row.to">
                <RouterLink :to="{ name: row.to }" class="profile-row">
                  <span class="row-icon"><BaseIcon :icon="row.icon" :size="20" /></span>
                  <span class="min-w-0 flex-1">
                    {{ row.label }}
                    <span v-if="row.detail" class="row-detail">{{ row.detail }}</span>
                  </span>
                  <BaseIcon :icon="ChevronIcon" :size="20" class="text-epolia-text-secondary" />
                </RouterLink>
                <div
                  v-if="row.to === 'student-studies'"
                  ref="verificationStatus"
                  class="study-status"
                  tabindex="-1"
                  role="group"
                  aria-label="Suivi du justificatif"
                >
                  <div
                    role="status"
                    aria-label="Statut du justificatif"
                    aria-atomic="true"
                    :class="{ 'sr-only': !verificationLabel }"
                  >
                    <BaseTag
                      v-if="verification"
                      class="min-h-0 rounded-full border-transparent px-epolia-xs text-xs"
                      :label="verificationLabel"
                      :class="statusStyles[verification.status]"
                    />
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
                    v-else
                    :label="verification ? 'Voir le détail' : 'Déposer mon justificatif'"
                    :aria-label="verification ? 'Voir le détail du justificatif' : undefined"
                    variant="tertiary"
                    class="px-0 text-epolia-body-small"
                    @click="
                      $router.push({
                        name: verification ? 'student-verification-status' : 'student-verification',
                      })
                    "
                  />
                </div>
              </div>
              <div class="profile-row">
                <span class="row-icon"><BaseIcon :icon="PortfolioIcon" :size="20" /></span>
                <span class="min-w-0 flex-1"
                  >{{ summary ? 'Portfolio' : 'Ajouter une réalisation à mon portfolio'
                  }}<span class="row-detail">Indisponible</span></span
                >
              </div>
              <div v-if="summary" class="profile-row">
                <span class="row-icon"><BaseIcon :icon="StarIcon" :size="20" /></span>
                <span class="min-w-0 flex-1"
                  >Avis reçus<span class="row-detail">Indisponible</span></span
                >
              </div>
            </div>
          </BaseCard>
        </section>
        <StudentDashboardActivity v-if="!summary" />
        <BaseCard class="rounded-2xl px-3.5! py-1!">
          <div class="divide-y divide-epolia-border">
            <div v-for="item in accountOptions" :key="item.label" class="profile-row">
              <BaseIcon :icon="item.icon" :size="20" />
              <span class="min-w-0 flex-1"
                >{{ item.label }}<span class="row-detail">Indisponible</span></span
              >
            </div>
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
import StarIcon from '~icons/material-symbols/star-rounded'
import SettingsIcon from '~icons/material-symbols/settings-rounded'
import HelpIcon from '~icons/material-symbols/help-outline-rounded'
import ChevronIcon from '~icons/material-symbols/chevron-right-rounded'
import LogoutIcon from '~icons/material-symbols/logout-rounded'
import VerifiedIcon from '~icons/material-symbols/verified-rounded'
import AppHeader from '@/AppHeader.vue'
import { customerEntry } from '@/domains/auth/accountRole'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import StudentNavigation from '@/domains/profile/components/StudentNavigation.vue'
import StudentPublicationCard from '@/domains/profile/components/StudentPublicationCard.vue'
import { useStudentDashboard } from '@/domains/profile/composables/useStudentDashboard'
import PortfolioIcon from '~icons/material-symbols/image-outline-rounded'
import StudentDashboardActivity from '@/domains/profile/components/StudentDashboardActivity.vue'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseAvatar from '@/shared/components/BaseAvatar.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseModal from '@/shared/components/BaseModal.vue'
import BaseTag from '@/shared/components/BaseTag.vue'
import BaseToggleChoice from '@/shared/components/BaseToggleChoice.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const props = defineProps<{ summary?: boolean }>()
const auth = useAuthStore()
const confirmLogout = ref(false)
const profileOptions = [
  { label: 'Étudiant', value: AccountRoleEnum.Student },
  { label: 'Particulier', value: AccountRoleEnum.Customer },
] as const
const accountOptions = [
  { label: 'Paramètres du compte', icon: SettingsIcon },
  { label: 'Aide et contact', icon: HelpIcon },
]
const {
  firstName,
  shortName,
  initials,
  education,
  links,
  verificationLabel,
  needsResume,
  pending,
  failed,
  load,
  verification,
  verifiedEducation,
  loading,
  error,
  reload,
} = useStudentDashboard(() => props.summary)
const heading = useTemplateRef<InstanceType<typeof BaseTitle>>('heading')
const verificationStatus = useTemplateRef<globalThis.HTMLElement[]>('verificationStatus')
watch([heading, () => props.summary], () => heading.value?.$el.focus(), { flush: 'post' })
function retryProfile() {
  heading.value?.$el.focus()
  void load()
}
function retryVerification() {
  verificationStatus.value?.[0]?.focus()
  reload()
}
const statusStyles = {
  PENDING: 'text-epolia-text-secondary',
  APPROVED: 'text-epolia-primary',
  REJECTED: 'text-epolia-error',
}
</script>
<style scoped>
@reference "@/assets/main.css";
@media (min-width: 20rem) and (min-height: 32rem) {
  .student-space {
    height: 100dvh;
  }
  .student-space > main {
    min-height: 0;
    overflow-y: auto;
    scroll-padding-block: var(--spacing-epolia-sm);
  }
}
.dashboard-header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 3rem;
  padding-bottom: var(--spacing-epolia-sm);
}
.dashboard-header > div {
  grid-area: 1/2;
}
.dashboard-header h1 {
  grid-column: 1/-1;
}
.profile-tag {
  @apply mt-epolia-2xs min-h-0 rounded-full border-transparent text-epolia-body-small;
}
.study-status {
  @apply flex flex-wrap items-center justify-between gap-x-epolia-xs pb-epolia-xs;
  margin-top: calc(-1 * var(--spacing-epolia-xs));
}
@container (min-width: 17rem) {
  .study-status {
    padding-inline-start: calc(2.25rem + var(--spacing-epolia-sm));
  }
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
</style>
