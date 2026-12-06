<template>
  <main class="epolia-screen-padding min-h-dvh bg-epolia-page text-epolia-text">
    <div class="mx-auto grid max-w-md gap-epolia-lg">
      <div class="flex items-start justify-between gap-epolia-xs">
        <BaseTitle ref="heading" level="h1" tabindex="-1" class="outline-none">
          Tableau de bord
        </BaseTitle>
        <div class="shrink-0"><AppHeader /></div>
      </div>
      <BaseCard>
        <template #header>
          <BaseTitle level="h2">Gestion du profil</BaseTitle>
        </template>
        <BaseCard>
          <BaseTitle level="h3" class="font-epolia-body! text-epolia-body! font-semibold!">
            Justificatif étudiant
          </BaseTitle>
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
          <BaseLoader v-if="loading" label="Chargement du statut…" />
          <template v-else-if="error">
            <BaseAlert :message="error" variant="error" announcement="polite" />
            <BaseButton
              label="Réessayer"
              variant="tertiary"
              class="justify-self-start px-0"
              @click="reload"
            />
          </template>
          <BaseButton
            v-else-if="verification"
            label="Voir le statut"
            variant="tertiary"
            class="justify-self-start px-0"
            @click="$router.push({ name: 'student-verification-status' })"
          />
          <BaseButton
            v-else
            label="Déposer mon justificatif"
            variant="secondary"
            class="justify-self-start"
            @click="$router.push({ name: 'student-verification' })"
          />
        </BaseCard>
        <StudentPublicationCard />
      </BaseCard>
    </div>
  </main>
</template>

<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'
import AppHeader from '@/AppHeader.vue'
import StudentPublicationCard from '@/domains/profile/components/StudentPublicationCard.vue'
import { useStudentVerificationHistory } from '@/domains/verification/composables/useStudentVerificationHistory'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const { verification, loading, error, reload } = useStudentVerificationHistory()
const heading = useTemplateRef<InstanceType<typeof BaseTitle>>('heading')
onMounted(() => heading.value?.$el.focus())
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
