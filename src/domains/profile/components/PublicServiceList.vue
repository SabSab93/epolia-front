<template>
  <ul class="@container divide-y divide-epolia-border border-t border-epolia-border">
    <li
      v-for="service in services"
      :key="service.id"
      class="flex flex-col items-baseline justify-between gap-x-epolia-sm gap-y-epolia-2xs py-epolia-sm last:pb-0 @min-[16rem]:flex-row"
    >
      <span class="min-w-0 max-w-full wrap-anywhere">{{ service.label }}</span>
      <span class="max-w-full shrink-0 font-semibold text-epolia-primary">
        {{ formatServiceAmount(service.priceCents, service.pricingType)
        }}<template v-if="service.pricingType === 'FIXED'"> au forfait</template>
      </span>
    </li>
  </ul>
</template>

<script setup lang="ts">
import type { IPublicServiceDto } from '@/domains/profile/models/dtos/studentDirectory.dto'
import { formatServiceAmount } from '@/domains/services/formatServiceAmount'

defineProps<{ services: IPublicServiceDto[] }>()
</script>
