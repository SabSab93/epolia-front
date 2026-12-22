<template>
  <BaseCard class="wrap-anywhere">
    <div
      v-if="profileEdit"
      class="flex items-center gap-epolia-xs text-epolia-body-small text-epolia-primary"
    >
      <BaseIcon :icon="pending ? IconPending : IconVerified" :size="20" />
      {{ pending ? 'En cours de vérification' : 'Formation vérifiée' }}
    </div>
    <BaseTitle level="h2">{{ study.title }}</BaseTitle>
    <p v-if="study.school">{{ study.school }}</p>
    <p v-if="study.startDate" class="text-epolia-body-small text-epolia-text-secondary">
      Depuis le {{ formatDate(study.startDate) }}
    </p>
    <div
      v-if="
        profileEdit && !pending && currentCertificate && (renewalLabel || futureStart || validUntil)
      "
      class="grid gap-epolia-2xs border-t border-epolia-border pt-epolia-sm"
    >
      <p class="font-semibold">
        {{ renewalLabel ? 'Justificatif étudiant' : 'Justificatif accepté' }}
      </p>
      <p class="text-epolia-body-small text-epolia-text-secondary">
        <template v-if="renewalLabel">{{ renewalLabel }}</template>
        <template v-else-if="futureStart">Valide à partir du {{ futureStart }}</template>
        <template v-else>Valide jusqu’au {{ validUntil }}</template>
      </p>
    </div>
  </BaseCard>
  <BaseButton v-if="!profileEdit" label="Continuer" @click="$emit('continue')" />
  <BaseLoader v-else-if="loading" label="Chargement du justificatif…" />
  <template v-else-if="error">
    <BaseAlert :message="error" variant="error" />
    <BaseButton label="Réessayer" variant="secondary" @click="reload" />
  </template>
  <div
    v-else-if="education?.canChange && education.activeId === study.id && !education.changing"
    class="grid gap-epolia-xs"
  >
    <p class="text-epolia-text-secondary">
      Pour modifier cette formation, envoyez une nouvelle demande avec un justificatif.
    </p>
    <BaseButton
      label="Changer de formation"
      variant="secondary"
      @click="open('student-change-education')"
    />
  </div>
  <BaseButton
    v-else
    label="Justificatif étudiant"
    variant="secondary"
    @click="open('student-verification-status')"
  />
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import IconVerified from '~icons/material-symbols/check-circle'
import IconPending from '~icons/material-symbols/schedule'
import { studentSectionLink } from '@/domains/profile/studentSections'
import type { IEducationDto } from '@/domains/studies/models/dtos/education.dto'
import { useStudentVerificationHistory } from '@/domains/verification/composables/useStudentVerificationHistory'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'
const props = defineProps<{ study: IEducationDto; profileEdit?: boolean }>()
defineEmits<{ continue: [] }>()
const route = useRoute()
const router = useRouter()
const { education, verification, futureStart, renewalLabel, validUntil, error, loading, reload } =
  useStudentVerificationHistory()
const pending = computed(() => props.study.editLock === 'PENDING')
const currentCertificate = computed(
  () =>
    verification.value?.status === 'APPROVED' && verification.value.educationId === props.study.id,
)
const dates = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' })
function formatDate(value: string) {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? dates.format(date) : ''
}
function open(name: string) {
  void router.push(studentSectionLink(name, route.query.from === 'profile'))
}
</script>
