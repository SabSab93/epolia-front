<template>
  <template v-if="verification.status === 'APPROVED'">
    <span
      class="grid size-18 shrink-0 place-items-center rounded-full bg-epolia-alert-success-surface"
    >
      <img :src="approvedIcon" alt="" width="32" height="32" />
    </span>
    <div class="grid gap-epolia-xs">
      <BaseTitle level="h1" data-verification-heading tabindex="-1" class="outline-none">
        Justificatif accepté
      </BaseTitle>
      <p v-if="validUntil" class="text-epolia-body text-epolia-text-secondary">
        Valide jusqu’au
        <time :datetime="verification.validUntil ?? undefined">{{ validUntil }}</time>
      </p>
    </div>
    <BaseButton
      label="Retour au tableau de bord"
      variant="secondary"
      class="w-full"
      @click="emit('back')"
    />
  </template>

  <template v-else-if="verification.status === 'REJECTED'">
    <span
      class="grid size-18 shrink-0 place-items-center rounded-full bg-epolia-alert-error-surface"
    >
      <img :src="rejectedIcon" alt="" width="32" height="32" />
    </span>
    <div class="grid gap-epolia-xs">
      <BaseTitle level="h1" data-verification-heading tabindex="-1" class="outline-none">
        Votre justificatif n’a pas pu être validé
      </BaseTitle>
      <p class="text-epolia-body-small text-epolia-text-secondary">
        <template v-if="!allowsPublicProfile"
          >Votre profil n’est pas encore visible par les particuliers.
        </template>
        Envoyez un nouveau document pour finaliser votre inscription : le reste de votre profil est
        conservé.
      </p>
    </div>

    <BaseAlert
      v-if="verification.rejectionReason"
      :title="
        verification.scanStatus === 'DETECTED' ? 'Motif du refus' : 'Motif indiqué par notre équipe'
      "
      :message="verification.rejectionReason"
      variant="error"
    >
      <template #icon><img :src="errorIcon" alt="" width="20" height="20" /></template>
    </BaseAlert>

    <BaseCard>
      <p class="font-semibold">Pour être accepté, votre document doit :</p>
      <ul class="grid gap-epolia-xs text-epolia-body-small text-epolia-text-secondary">
        <li class="flex items-start gap-epolia-xs">
          <img :src="criterionIcon" alt="" width="18" height="18" class="shrink-0" />
          <span>Être un certificat de scolarité ou une carte étudiante 2026-2027</span>
        </li>
        <li class="flex items-start gap-epolia-xs">
          <img :src="criterionIcon" alt="" width="18" height="18" class="shrink-0" />
          <span>Afficher lisiblement votre nom, l’établissement et l’année</span>
        </li>
        <li class="flex items-start gap-epolia-xs">
          <img :src="criterionIcon" alt="" width="18" height="18" class="shrink-0" />
          <span>Être au format PDF, JPG ou PNG (10 Mo maximum)</span>
        </li>
      </ul>
    </BaseCard>

    <div class="grid gap-epolia-xs">
      <BaseButton
        label="Envoyer un nouveau document"
        class="relative w-full px-epolia-2xl"
        @click="emit('replace')"
      >
        <template #icon-left>
          <img :src="uploadIcon" alt="" width="15" height="15" class="absolute start-epolia-md" />
        </template>
      </BaseButton>
      <BaseButton
        label="Retour au tableau de bord"
        variant="secondary"
        class="w-full"
        @click="emit('back')"
      />
    </div>
  </template>
</template>

<script setup lang="ts">
import approvedIcon from '@/domains/verification/assets/approved.svg'
import criterionIcon from '@/domains/verification/assets/criterion.svg'
import errorIcon from '@/domains/verification/assets/error.svg'
import rejectedIcon from '@/domains/verification/assets/rejected.svg'
import uploadIcon from '@/domains/verification/assets/upload.svg'
import type { IStudentVerificationDto } from '@/domains/verification/models/dtos/studentVerification.dto'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

defineProps<{
  verification: IStudentVerificationDto
  validUntil: string | null
  allowsPublicProfile: boolean
}>()
const emit = defineEmits<{ back: []; replace: [] }>()
</script>
