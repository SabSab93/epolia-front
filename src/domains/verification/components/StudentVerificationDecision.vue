<template>
  <template v-if="verification?.status === 'APPROVED'">
    <span
      v-if="!renewalLabel"
      class="grid size-18 shrink-0 place-items-center rounded-full bg-epolia-alert-success-surface"
    >
      <img :src="approvedIcon" alt="" width="32" height="32" />
    </span>
    <div class="grid grid-cols-1 gap-epolia-xs wrap-anywhere">
      <BaseTitle level="h1" data-verification-heading tabindex="-1" class="outline-none">
        {{ renewalLabel ? 'Justificatif étudiant' : 'Justificatif accepté' }}
      </BaseTitle>
      <p v-if="renewalLabel" class="text-epolia-body text-epolia-text-secondary">
        {{ renewalLabel }}
      </p>
      <p v-else-if="futureStart" class="text-epolia-body text-epolia-text-secondary">
        Valide à partir du
        <time :datetime="verification.validFrom ?? undefined">{{ futureStart }}</time>
      </p>
      <p v-else-if="validUntil" class="text-epolia-body text-epolia-text-secondary">
        Valide jusqu’au
        <time :datetime="verification.validUntil ?? undefined">{{ validUntil }}</time>
      </p>
    </div>
    <template v-if="education?.changed">
      <BaseCard class="wrap-anywhere">
        <p class="font-semibold">{{ education.title }}</p>
        <p v-if="education.school" class="text-epolia-body-small text-epolia-text-secondary">
          {{ education.school }}
        </p>
        <div
          v-if="education.services.length"
          class="mt-epolia-2xs grid gap-epolia-xs border-t border-epolia-border pt-epolia-sm"
        >
          <EducationServices :services="education.services" />
        </div>
      </BaseCard>
      <p class="text-epolia-text-secondary">
        Votre profil est toujours masqué. Vérifiez vos prestations et vos tarifs avant de le
        republier depuis le tableau de bord.
      </p>
      <div class="grid grid-cols-1 gap-epolia-xs wrap-anywhere">
        <BaseButton
          label="Vérifier mes prestations"
          @click="emit('open', 'student-edit-services')"
        />
        <BaseButton
          label="Vérifier mes tarifs"
          variant="secondary"
          @click="emit('open', 'student-edit-pricing')"
        />
      </div>
    </template>
    <BaseButton
      v-if="education?.canRenew"
      label="Renouveler mon justificatif"
      @click="emit('replace')"
    />
  </template>

  <template v-else-if="verification?.status === 'REJECTED' || education?.changing">
    <span
      class="grid size-18 shrink-0 place-items-center rounded-full bg-epolia-alert-error-surface"
    >
      <img :src="rejectedIcon" alt="" width="32" height="32" />
    </span>
    <div v-if="education?.changing" class="grid grid-cols-1 gap-epolia-xs wrap-anywhere">
      <BaseTitle level="h1" data-verification-heading tabindex="-1" class="outline-none">{{
        verification ? 'Justificatif refusé' : 'Justificatif étudiant'
      }}</BaseTitle>
      <p class="text-epolia-text-secondary">
        Votre profil reste masqué. Vos missions en cours continuent.
      </p>
    </div>
    <BaseCard v-if="education?.changing" class="wrap-anywhere">
      <p class="font-semibold">{{ education.title }}</p>
      <p v-if="education.school" class="text-epolia-body-small text-epolia-text-secondary">
        {{ education.school }}
      </p>
    </BaseCard>
    <div v-else class="grid grid-cols-1 gap-epolia-xs wrap-anywhere">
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
      v-if="verification?.rejectionReason"
      :title="
        education?.changing || verification.scanStatus === 'DETECTED'
          ? 'Motif du refus'
          : 'Motif indiqué par notre équipe'
      "
      :message="verification.rejectionReason"
      variant="error"
    >
      <template v-if="!education?.changing" #icon
        ><img :src="errorIcon" alt="" width="20" height="20"
      /></template>
    </BaseAlert>

    <BaseCard v-if="!education?.changing">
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

    <div class="grid grid-cols-1 gap-epolia-xs wrap-anywhere">
      <BaseButton
        label="Envoyer un nouveau document"
        class="relative w-full"
        :class="!education?.changing && 'px-epolia-2xl'"
        @click="emit('replace')"
      >
        <template v-if="!education?.changing" #icon-left>
          <img :src="uploadIcon" alt="" width="15" height="15" class="absolute start-epolia-md" />
        </template>
      </BaseButton>
      <BaseButton
        v-if="education?.changing && education.canChange"
        label="Corriger ma formation"
        variant="secondary"
        @click="emit('open', 'student-change-education')"
      />
    </div>
  </template>
</template>

<script setup lang="ts">
import type { IEducationActionsDto } from '@/domains/studies/models/dtos/education.dto'
import EducationServices from '@/domains/studies/components/EducationServices.vue'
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
  education?: IEducationActionsDto
  verification: IStudentVerificationDto | null
  validUntil: string | null
  futureStart: string | null
  renewalLabel: string
  allowsPublicProfile: boolean
}>()
const emit = defineEmits<{ replace: []; open: [name: string] }>()
</script>
