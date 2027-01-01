<template>
  <div :class="{ 'epolia-browse-layout': student }">
    <main
      ref="content"
      :class="{ 'min-h-dvh': !student }"
      tabindex="-1"
      class="epolia-screen-padding bg-epolia-secondary-hover text-epolia-text outline-none"
    >
      <div class="@container mx-auto grid max-w-xl grid-cols-1 gap-epolia-md">
        <RouterLink
          :to="{ name: 'home' }"
          class="inline-flex min-h-12 items-center gap-epolia-xs justify-self-start rounded-epolia font-semibold text-epolia-primary focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <BaseIcon :icon="BackIcon" />
          {{ visits.visit.map ? 'Carte' : 'Liste des étudiants' }}
        </RouterLink>
        <BaseLoader v-if="loading" label="Chargement…" />
        <template v-else-if="failed">
          <BaseAlert
            message="Impossible de charger le profil."
            variant="error"
            announcement="assertive"
          />
          <BaseButton
            label="Réessayer"
            variant="secondary"
            class="justify-self-start"
            @click="retry"
          />
        </template>
        <p v-else-if="!profile" role="status">Ce profil n’est plus disponible.</p>
        <BaseCard v-else class="@max-[14rem]:px-epolia-2xs">
          <template #header>
            <div v-if="identity" class="flex flex-col items-center gap-epolia-xs text-center">
              <BaseAvatar alt="" size="xl" :initials="initials" />
              <BaseTitle
                level="h1"
                class="max-w-full text-epolia-primary @max-[20rem]:text-epolia-title-md! @max-[14rem]:[font-stretch:75%]!"
              >
                {{ identity.firstName }} {{ identity.lastNameInitial }}.
              </BaseTitle>
              <p class="max-w-full text-pretty text-epolia-text-secondary">
                {{ identity.city }} · Se déplace jusqu’à {{ identity.travelRadiusKm }}&nbsp;km
              </p>
            </div>
            <BaseTitle v-else level="h1">Profil étudiant</BaseTitle>
          </template>
          <p class="whitespace-pre-line">{{ profile.description }}</p>
          <PublicServiceList v-if="profile.services.length" :services="profile.services" />
          <template #actions>
            <ProfileContact
              :key="profile.userId"
              :user-id="profile.userId"
              :first-name="identity?.firstName"
              @refresh="retry"
            />
          </template>
        </BaseCard>
      </div>
    </main>
    <StudentNavigation v-if="student" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import StudentNavigation from '@/domains/profile/components/StudentNavigation.vue'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'

import { useDirectoryVisitStore } from '@/domains/profile/stores/useDirectoryVisitStore'
import BackIcon from '~icons/material-symbols/arrow-back-rounded'
import ProfileContact from '@/domains/profile/components/ProfileContact.vue'
import PublicServiceList from '@/domains/profile/components/PublicServiceList.vue'
import { usePublicStudentProfile } from '@/domains/profile/composables/usePublicStudentProfile'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseAvatar from '@/shared/components/BaseAvatar.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const auth = useAuthStore()
const student = computed(() => auth.activeProfile === AccountRoleEnum.Student)
const visits = useDirectoryVisitStore()
const props = defineProps<{ userId: string }>()
const { content, profile, identity, initials, loading, failed, retry } = usePublicStudentProfile(
  () => props.userId,
)
</script>
