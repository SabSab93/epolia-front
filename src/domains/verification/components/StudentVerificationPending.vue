<template>
  <span
    class="grid size-18 shrink-0 place-items-center rounded-full bg-epolia-alert-success-surface"
  >
    <img :src="pendingIcon" alt="" width="32" height="32" />
  </span>
  <div class="grid grid-cols-1 gap-epolia-xs wrap-anywhere">
    <BaseTitle level="h1" data-verification-heading tabindex="-1" class="outline-none">
      Justificatif envoyé !
    </BaseTitle>
    <p v-if="changeTitle" class="text-epolia-text-secondary">
      Notre équipe vérifie votre dossier pour la formation {{ changeTitle }}.
    </p>
    <p v-else class="text-epolia-body-small text-epolia-text-secondary">
      Notre équipe vérifie votre certificat de scolarité. Si votre justificatif est accepté et que
      votre adresse est vérifiée, vous recevrez un e-mail.
    </p>
  </div>

  <BaseCard>
    <ol
      aria-label="Suivi du justificatif"
      class="divide-y divide-epolia-border text-epolia-body-small"
    >
      <li
        v-for="step in steps"
        :key="step.title"
        :aria-current="step.current ? 'step' : undefined"
        class="flex min-h-16 items-center gap-epolia-sm py-epolia-xs"
      >
        <img :src="step.icon" alt="" width="22" height="22" class="shrink-0" />
        <div class="grid gap-epolia-2xs">
          <p :class="{ 'text-epolia-text-secondary': step.upcoming }">{{ step.title }}</p>
          <p class="text-epolia-text-secondary">{{ step.description }}</p>
        </div>
      </li>
    </ol>
  </BaseCard>
  <p v-if="changeTitle" class="text-epolia-text-secondary">
    Votre profil reste masqué. Vos missions en cours continuent.
  </p>
</template>

<script setup lang="ts">
import pendingIcon from '@/domains/verification/assets/pending.svg'
import sentIcon from '@/domains/verification/assets/sent.svg'
import reviewIcon from '@/domains/verification/assets/review.svg'
import upcomingIcon from '@/domains/verification/assets/upcoming.svg'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const props = defineProps<{ changeTitle?: string }>()
const steps = [
  {
    title: 'Justificatif envoyé',
    description: 'Votre document a été reçu.',
    icon: sentIcon,
  },
  {
    title: 'Vérification du justificatif',
    description: props.changeTitle
      ? 'En cas de refus, vous pourrez corriger votre demande.'
      : 'En cours',
    icon: reviewIcon,
    current: true,
  },
  {
    title: 'Publication du profil',
    description: props.changeTitle
      ? 'Vous pourrez republier après validation.'
      : 'Vous pourrez choisir de publier votre profil après validation.',
    icon: upcomingIcon,
    upcoming: true,
  },
]
</script>
