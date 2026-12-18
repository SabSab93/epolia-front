<template>
  <BaseCard class="@container gap-epolia-xs rounded-xl border-0 p-epolia-sm shadow-xs">
    <template #header>
      <div
        class="flex flex-col flex-wrap items-start gap-epolia-xs @min-[14rem]:flex-row @min-[14rem]:items-center"
      >
        <BaseAvatar alt="" :initials="initials" />
        <BaseTitle
          level="h2"
          class="min-w-0 max-w-full text-epolia-title-xs! leading-6! @min-[14rem]:flex-[1_1_5rem] [font-stretch:100%]!"
        >
          {{ identity.firstName }} {{ identity.lastNameInitial }}.
        </BaseTitle>
        <p
          v-if="service"
          class="flex max-w-full shrink-0 flex-col items-end gap-epolia-2xs rounded-epolia bg-epolia-secondary-active px-epolia-xs py-0.5 @min-[14rem]:ms-auto"
        >
          <span
            class="font-epolia-heading text-epolia-title-xs leading-6 font-bold text-epolia-primary"
          >
            {{ formatServicePrice(service.priceCents) }}
          </span>
          <span class="rate-unit text-epolia-text-secondary">
            {{ service.pricingType === 'HOURLY' ? '/ heure' : 'au forfait' }}
          </span>
        </p>
      </div>
    </template>
    <BaseTag
      v-if="service"
      :label="service.label"
      class="service-tag min-h-0 justify-self-start gap-0.5 rounded-sm border-0 px-epolia-2xs"
    >
      <template #icon>
        <BaseIcon :icon="ServiceIcon" :size="20" />
      </template>
    </BaseTag>
    <p
      class="flex items-start gap-0.5 pt-0.5 text-[0.8125rem]/[1.125rem] text-epolia-text-secondary"
    >
      <BaseIcon :icon="LocationIcon" :size="20" class="mt-px size-4" />
      <span>{{ identity.city }} · Se déplace jusqu’à {{ identity.travelRadiusKm }}&nbsp;km</span>
    </p>
  </BaseCard>
</template>

<script setup lang="ts">
import ServiceIcon from '~icons/material-symbols/construction'
import LocationIcon from '~icons/material-symbols/location-on-outline'
import { useStudentResultCard } from '@/domains/profile/composables/useStudentResultCard'
import type { IStudentResultDto } from '@/domains/profile/models/dtos/studentDirectory.dto'
import { formatServicePrice } from '@/domains/services/formatServiceAmount'
import BaseAvatar from '@/shared/components/BaseAvatar.vue'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseTag from '@/shared/components/BaseTag.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const { student, query = '' } = defineProps<{ student: IStudentResultDto; query?: string }>()
const { identity, initials, service } = useStudentResultCard(
  () => student,
  () => query,
)
</script>

<style scoped>
.rate-unit,
.service-tag {
  font-size: 0.6875rem;
  line-height: 0.875rem;
  font-weight: 700;
  letter-spacing: 0.03em;
}

.service-tag :deep(.base-tag-icon) {
  width: 0.875rem;
  height: 0.875rem;
}

.service-tag :deep(.base-tag-label) {
  padding-block: 0.125rem;
}

@media (forced-colors: active) {
  .base-card {
    outline: 1px solid CanvasText;
  }
}
</style>
