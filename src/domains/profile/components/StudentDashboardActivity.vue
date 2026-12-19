<template>
  <BaseCard class="rounded-2xl">
    <div class="flex flex-wrap items-center gap-epolia-sm">
      <span
        class="grid size-10 shrink-0 place-items-center rounded-full bg-epolia-secondary-hover text-epolia-primary"
      >
        <BaseIcon :icon="StarIcon" />
      </span>
      <div class="min-w-0 flex-1 basis-32">
        <BaseTitle level="h2">Avis certifiés et niveau</BaseTitle>
        <p class="text-epolia-body-small text-epolia-text-secondary">Indisponible</p>
      </div>
    </div>
  </BaseCard>
  <BaseCard
    class="rounded-2xl bg-linear-to-bl from-epolia-secondary-hover to-epolia-surface to-60%"
  >
    <div class="flex flex-wrap items-center gap-epolia-xs text-epolia-primary">
      <BaseIcon :icon="WalletIcon" />
      <BaseTitle level="h2" class="min-w-0 flex-1 basis-32 text-epolia-text"
        >Portefeuille Mangopay</BaseTitle
      >
    </div>
    <div>
      <p class="text-epolia-body-small text-epolia-text-secondary">Solde total cumulé</p>
      <BaseTitle level="h3">Indisponible</BaseTitle>
    </div>
    <BaseButton label="Voir mon portefeuille" disabled>
      <template #icon-right><BaseIcon :icon="ArrowIcon" :size="20" /></template>
    </BaseButton>
  </BaseCard>
  <section class="grid min-w-0 gap-epolia-sm">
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
    <BaseCard class="rounded-2xl">
      <div class="flex flex-wrap items-center gap-epolia-sm">
        <BaseIcon :icon="MissionsIcon" class="text-epolia-primary" />
        <p class="text-epolia-text-secondary">Indisponible</p>
      </div>
      <BaseButton label="Donner mon avis" variant="secondary" disabled>
        <template #icon-left><BaseIcon :icon="StarIcon" :size="20" /></template>
      </BaseButton>
    </BaseCard>
  </section>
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
