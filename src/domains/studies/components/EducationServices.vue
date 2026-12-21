<template>
  <template v-if="services.length">
    <BaseTitle level="h2">{{ preview ? 'Après validation' : 'Vos prestations' }}</BaseTitle>
    <ul class="divide-y divide-epolia-border text-epolia-body-small">
      <li
        v-for="item in services"
        :key="item.serviceReference"
        class="flex flex-wrap items-start gap-epolia-sm py-epolia-sm wrap-anywhere first:pt-0 last:pb-0"
      >
        <div class="grid min-w-0 flex-1 basis-[9em] gap-epolia-2xs">
          <span>{{ item.label }}</span>
          <span :class="item.compatible ? 'text-epolia-primary' : 'text-epolia-text-secondary'">{{
            item.compatible ? 'Conservée' : preview ? 'Deviendra privée' : 'Privée'
          }}</span>
        </div>
        <span
          v-if="item.priceCents !== null && item.pricingType"
          class="max-w-full font-semibold"
          >{{ formatServiceAmount(item.priceCents, item.pricingType) }}</span
        >
      </li>
    </ul>
  </template>
</template>
<script setup lang="ts">
import type { IEducationServiceDto } from '@/domains/studies/models/dtos/education.dto'
import { formatServiceAmount } from '@/domains/services/formatServiceAmount'
import BaseTitle from '@/shared/components/BaseTitle.vue'
defineProps<{ services: IEducationServiceDto[]; preview?: boolean }>()
</script>
