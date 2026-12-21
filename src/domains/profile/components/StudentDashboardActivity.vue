<template>
  <BaseCard class="activity-card rounded-2xl">
    <BaseTitle level="h2">Avis certifiés et niveau</BaseTitle>
    <div class="flex items-center gap-epolia-xs">
      <BaseIcon :icon="StarIcon" :size="20" class="text-epolia-primary" />
      <p class="text-epolia-body-small text-epolia-text-secondary">Indisponible</p>
    </div>
  </BaseCard>
  <BaseCard class="activity-card rounded-2xl">
    <BaseTitle level="h2">Portefeuille Mangopay</BaseTitle>
    <div class="flex items-start gap-epolia-xs">
      <BaseIcon :icon="WalletIcon" :size="20" class="text-epolia-primary" />
      <div class="text-epolia-body-small text-epolia-text-secondary">
        <p>Solde total cumulé</p>
        <p>Indisponible</p>
      </div>
    </div>
    <BaseButton label="Voir mon portefeuille" disabled>
      <template #icon-right><BaseIcon :icon="ArrowIcon" :size="20" /></template>
    </BaseButton>
  </BaseCard>
  <BaseCard class="activity-card rounded-2xl">
    <BaseTitle level="h2">Missions en cours</BaseTitle>
    <div class="flex flex-wrap gap-epolia-xs">
      <BaseButton
        v-for="label in ['À valider', 'En attente', 'Historique']"
        :key="label"
        :label="label"
        variant="secondary"
        disabled
        class="flex-1 rounded-full px-epolia-xs text-epolia-body-small"
      />
    </div>
    <div class="flex items-center gap-epolia-xs">
      <BaseIcon :icon="MissionsIcon" :size="20" class="text-epolia-primary" />
      <p class="text-epolia-body-small text-epolia-text-secondary">Indisponible</p>
    </div>
    <BaseButton label="Donner mon avis" variant="secondary" disabled>
      <template #icon-left><BaseIcon :icon="StarIcon" :size="20" /></template>
    </BaseButton>
  </BaseCard>
</template>
<script setup lang="ts">
import ArrowIcon from '~icons/material-symbols/arrow-forward-rounded'
import MissionsIcon from '~icons/material-symbols/cases-outline-rounded'
import StarIcon from '~icons/material-symbols/star-rounded'
import WalletIcon from '~icons/material-symbols/account-balance-wallet-outline-rounded'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'
</script>
<style scoped>
@container (max-width: 15rem) {
  .activity-card,
  .activity-card :deep(button) {
    padding-inline: var(--spacing-epolia-xs);
  }
  .activity-card :deep(svg[aria-hidden='true']) {
    display: none;
  }
}
</style>
