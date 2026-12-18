<template>
  <BaseCard
    class="@container gap-epolia-sm rounded-3xl border-epolia-secondary-active bg-epolia-secondary-hover"
  >
    <template #header>
      <div class="flex flex-wrap items-start gap-epolia-sm">
        <BaseAvatar
          alt=""
          :initials="initials"
          class="size-14 rounded-full ring-2 ring-epolia-surface"
        />
        <BaseTitle
          level="h2"
          class="min-w-0 max-w-full flex-[1_1_3.5rem] text-epolia-title-xs! leading-[1.2]! font-extrabold! [font-stretch:100%]!"
        >
          {{ identity.firstName }} {{ identity.lastNameInitial }}.
        </BaseTitle>
        <p
          v-if="service"
          class="ms-auto flex max-w-full flex-wrap items-baseline gap-x-0.5 rounded-full bg-epolia-secondary-active text-epolia-primary-active px-epolia-sm py-1.5 leading-[1.2]"
        >
          <span class="font-epolia-heading font-extrabold">{{
            formatServicePrice(service.priceCents)
          }}</span>
          <span class="text-xs font-semibold">{{
            service.pricingType === 'HOURLY' ? '/h' : 'au forfait'
          }}</span>
        </p>
      </div>
    </template>
    <BaseTag
      v-if="service"
      :label="service.label"
      class="service-tag min-h-0 justify-self-start rounded-full border-0 bg-epolia-surface text-xs leading-[1.25] font-medium"
    />
    <p class="mt-epolia-2xs flex items-start gap-1.5 text-[0.8125rem]/[1.25] font-medium">
      <img src="@/assets/svg/home/location.svg" alt="" class="shrink-0" />
      <span
        >{{ identity.city }} ·
        <span class="font-semibold text-epolia-primary"
          >Se déplace jusqu’à {{ identity.travelRadiusKm }}&nbsp;km</span
        ></span
      >
    </p>
  </BaseCard>
</template>

<script setup lang="ts">
import { useStudentResultCard } from '@/domains/profile/composables/useStudentResultCard'
import type { IStudentResultDto } from '@/domains/profile/models/dtos/studentDirectory.dto'
import { formatServicePrice } from '@/domains/services/formatServiceAmount'
import BaseAvatar from '@/shared/components/BaseAvatar.vue'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseTag from '@/shared/components/BaseTag.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const { student, query = '' } = defineProps<{ student: IStudentResultDto; query?: string }>()
const { identity, initials, service } = useStudentResultCard(
  () => student,
  () => query,
)
</script>

<style scoped>
.service-tag :deep(.base-tag-label) {
  padding-block: 0.375rem;
}

@media (forced-colors: active) {
  .base-card {
    outline: 1px solid CanvasText;
  }
}
</style>
