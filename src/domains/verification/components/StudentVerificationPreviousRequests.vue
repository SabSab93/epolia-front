<template>
  <section aria-labelledby="previous-requests-heading" class="grid gap-epolia-sm">
    <BaseTitle id="previous-requests-heading" level="h2" class="text-epolia-body! font-semibold!">
      Demandes précédentes
    </BaseTitle>
    <BaseCard>
      <ul class="divide-y divide-epolia-border text-epolia-body-small">
        <li v-for="request in requests" :key="request.id" class="grid gap-epolia-2xs py-epolia-xs">
          <p class="font-semibold">{{ statusLabels[request.status] }}</p>
          <p class="text-epolia-text-secondary">
            Déposée le
            <time :datetime="request.createdAt">{{ depositDate(request.createdAt) }}</time>
          </p>
          <p
            v-if="request.status === 'REJECTED' && request.rejectionReason"
            class="text-epolia-text-secondary"
          >
            Motif : {{ request.rejectionReason }}
          </p>
        </li>
      </ul>
    </BaseCard>
  </section>
</template>

<script setup lang="ts">
import type { IStudentVerificationDto } from '@/domains/verification/models/dtos/studentVerification.dto'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

// Newest first, as sent by the API.
defineProps<{ requests: IStudentVerificationDto[] }>()

const statusLabels = {
  PENDING: 'En cours de vérification',
  APPROVED: 'Accepté',
  REJECTED: 'Refusé',
}

// The deposit is a moment, not a calendar date: it is shown in French time.
const dateFormat = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'long',
  timeZone: 'Europe/Paris',
})

function depositDate(createdAt: string) {
  return dateFormat.format(new Date(createdAt))
}
</script>
