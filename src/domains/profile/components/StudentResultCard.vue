<template>
  <BaseCard
    class="@container gap-epolia-sm rounded-3xl border-0 ring-1 ring-epolia-secondary-active ring-inset"
  >
    <template #header>
      <div class="student-header grid min-h-15 items-start gap-x-epolia-sm gap-y-1.5">
        <BaseAvatar
          alt=""
          :src="student.photoUrl"
          :initials="initials"
          :badge-label="student.verified ? 'Statut étudiant vérifié' : undefined"
          class="student-avatar size-14 @[15rem]:me-epolia-2xs @max-[15rem]:size-10"
        >
          <template v-if="student.verified" #badge>
            <img src="@/assets/svg/home/check.svg" alt="" class="size-3" />
          </template>
        </BaseAvatar>
        <div class="contents text-[0.8125rem]/[1.23]">
          <div class="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <BaseTitle
              level="h2"
              class="min-w-0 max-w-full text-epolia-title-xs! leading-[1.1]! font-extrabold! [font-stretch:100%]!"
            >
              {{ identity.firstName }} {{ identity.lastNameInitial }}.
            </BaseTitle>
            <span
              class="inline-flex items-center gap-1.5"
              :class="student.reviews ? 'font-bold' : 'w-full text-epolia-primary'"
            >
              <img
                src="@/assets/svg/home/rating.svg"
                :alt="student.reviews ? 'Note' : ''"
                class="size-3.5 shrink-0"
              />
              <span v-if="student.reviews">{{
                student.reviews.average.toLocaleString('fr-FR')
              }}</span>
              <abbr v-else class="no-underline" title="Avis non disponibles">Avis ND</abbr>
            </span>
            <span v-if="student.reviews" class="w-full text-epolia-primary"
              >({{ student.reviews.count }} avis)</span
            >
          </div>
          <p class="student-education flex items-start gap-1.5 font-medium text-epolia-primary">
            <img src="@/assets/svg/home/cap.svg" alt="" class="size-4 shrink-0" />
            <span class="min-w-0">{{ student.education || 'Formation non renseignée' }}</span>
          </p>
        </div>
        <p
          v-if="service"
          :class="{ 'fixed-price': service.pricingType === 'FIXED' }"
          class="student-price ms-auto flex max-w-full min-w-19 flex-wrap items-baseline justify-center gap-x-0.5 rounded-full bg-epolia-primary/20 px-epolia-sm py-1.5 leading-[1.0625]"
        >
          <span class="font-epolia-heading font-extrabold">{{
            formatServicePrice(service.priceCents)
          }}</span>
          <span class="text-xs leading-[1.2] font-semibold">{{
            service.pricingType === 'HOURLY' ? '/h' : 'au forfait'
          }}</span>
        </p>
      </div>
    </template>
    <div class="flex flex-wrap gap-epolia-xs">
      <BaseTag
        v-for="item in displayedServices"
        :key="item.id"
        :label="item.label"
        class="service-tag min-h-0 rounded-full border-0 text-xs leading-[1.25] font-medium"
      />
    </div>
    <p
      class="mt-epolia-2xs flex flex-wrap items-start gap-x-epolia-sm gap-y-epolia-2xs text-[0.8125rem]/[1.23] font-medium"
    >
      <span class="flex min-w-0 items-start gap-1.5">
        <img src="@/assets/svg/home/location.svg" alt="" class="size-4 shrink-0" />
        <span>{{ locationLabel }}</span>
      </span>
      <span class="font-semibold text-epolia-primary">
        {{ student.availability || 'Disponibilité à confirmer' }}
      </span>
    </p>
  </BaseCard>
</template>

<script setup lang="ts">
import { useStudentResultCard } from '@/domains/profile/composables/useStudentResultCard'
import type { IStudentCard } from '@/domains/profile/models/types/studentCard.types'
import { formatServicePrice } from '@/domains/services/formatServiceAmount'
import BaseAvatar from '@/shared/components/BaseAvatar.vue'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseTag from '@/shared/components/BaseTag.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const { student, query = '' } = defineProps<{ student: IStudentCard; query?: string }>()
const { identity, initials, locationLabel, service, displayedServices } = useStudentResultCard(
  () => student,
  () => query,
)
</script>

<style scoped>
.student-header {
  grid-template-columns: auto minmax(0, 1fr) auto;
}

.student-avatar {
  grid-row: 1 / 3;
}

.student-price {
  grid-area: 1 / 3;
}

.student-education {
  grid-column: 2 / -1;
}

.student-avatar :deep(.base-avatar-badge) {
  width: 1.5rem;
  height: 1.5rem;
  inset-inline-end: -0.25rem;
  inset-block-end: -0.25rem;
}

.service-tag :deep(.base-tag-label) {
  padding-block: 0.375rem;
}

@container (width < 19rem) {
  .student-avatar {
    grid-row: 1;
  }

  .student-education {
    grid-column: 1 / -1;
  }

  .fixed-price {
    flex-direction: column;
    align-items: center;
    padding-inline: 0.375rem;
  }
}

@container (width < 15rem) {
  .student-header {
    grid-template-columns: auto minmax(0, 1fr);
    column-gap: var(--spacing-epolia-2xs);
  }

  .student-price {
    grid-area: 2 / 1 / auto / -1;
  }
}

@media (forced-colors: active) {
  .base-card {
    outline: 1px solid CanvasText;
  }
}
</style>
