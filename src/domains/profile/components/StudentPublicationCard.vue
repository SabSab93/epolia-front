<template>
  <BaseCard
    class="rounded-2xl px-3.5!"
    :class="{ 'bg-epolia-secondary-hover! border-transparent! py-2!': compact }"
  >
    <BaseTitle
      ref="heading"
      tabindex="-1"
      level="h2"
      :class="error ? 'font-epolia-body! text-epolia-body! font-semibold!' : 'sr-only'"
    >
      Visibilité du profil
    </BaseTitle>
    <!-- Always on the page so that screen readers announce the new state after an action. -->
    <div v-if="!compact" role="status" aria-atomic="true">
      <template v-if="!loading && !error && publication">
        <p class="text-epolia-body font-semibold">{{ state.label }}</p>
        <p v-if="state.detail" class="text-epolia-body-small text-epolia-text-secondary">
          {{ state.detail }}
        </p>
      </template>
    </div>
    <BaseLoader v-if="loading" label="Chargement de l’état du profil…" />
    <template v-else-if="error">
      <BaseAlert :message="error" variant="error" announcement="polite" />
      <BaseButton
        label="Réessayer"
        variant="tertiary"
        class="justify-self-start px-0"
        @click="retry"
      />
    </template>
    <RouterLink
      v-else-if="compact"
      :to="{ name: 'student-profile' }"
      class="flex min-h-11 items-center gap-epolia-xs text-epolia-body-small font-medium"
    >
      <span
        class="size-3 shrink-0 rounded-full"
        :class="
          publication?.status === 'VISIBLE' && !publication.missing.length
            ? 'bg-epolia-primary'
            : 'bg-epolia-text-secondary'
        "
      ></span>
      {{ state.label }}
      <BaseIcon :icon="ChevronIcon" :size="20" class="ms-auto" />
    </RouterLink>
    <p v-else-if="!publication" class="text-epolia-body-small text-epolia-text-secondary">
      Terminez votre inscription pour pouvoir publier votre profil.
    </p>
    <template v-else>
      <BaseAlert :message="actionError" variant="error" announcement="assertive" />
      <template v-if="publicValues">
        <p
          :id="previewId"
          ref="preview"
          tabindex="-1"
          class="grid gap-epolia-2xs text-epolia-body-small wrap-anywhere"
        >
          Ces informations seront publiques
          <strong>{{ publicValues }}</strong>
        </p>
        <BaseButton
          label="Publier mon profil"
          :aria-describedby="previewId"
          :loading="saving"
          class="w-full"
          @click="publish"
        />
      </template>
      <BaseButton
        v-if="publication.status === 'VISIBLE'"
        label="Retirer mon profil"
        variant="secondary"
        class="justify-self-start"
        :disabled="saving"
        @click="confirming = true"
      />
    </template>

    <RouterLink
      v-if="!loading && !error && showResume"
      :to="{ name: 'student-resume' }"
      class="inline-flex min-h-12 items-center justify-center rounded-epolia font-semibold text-epolia-primary underline"
      >Reprendre votre inscription</RouterLink
    >
    <BaseModal
      v-model:open="confirming"
      title="Retirer votre profil ?"
      description="Les particuliers ne pourront plus le voir. Vous pourrez le publier à nouveau quand vous le souhaitez."
      confirmation
    >
      <template #actions>
        <BaseButton
          variant="danger"
          label="Retirer"
          :loading="saving || loading"
          @click="confirmUnpublish"
        />
      </template>
    </BaseModal>
  </BaseCard>

  <BaseCard v-if="showCompletion && !compact" class="rounded-2xl p-3.5!">
    <p class="text-epolia-body-small font-semibold">Profil complété à {{ completion }} %</p>
    <BaseProgressBar :value="completion" />
    <div v-if="missingLabels.length > 0">
      <p class="text-epolia-body-small">Il manque encore :</p>
      <ul class="list-disc ps-epolia-md text-epolia-body-small">
        <li v-for="label in missingLabels" :key="label">{{ label }}</li>
      </ul>
    </div>
    <RouterLink
      v-if="publication?.missing.includes('citySelection')"
      :to="{ name: 'student-identity' }"
      class="inline-flex min-h-11 items-center text-epolia-primary underline"
      >Choisissez une ville dans la liste.</RouterLink
    >
    <p v-if="waitsForCertificate" class="text-epolia-body-small text-epolia-text-secondary">
      Votre profil ne pourra être visible qu’une fois votre justificatif accepté.
    </p>
  </BaseCard>
</template>

<script setup lang="ts">
import { computed, ref, useId, useTemplateRef, watch } from 'vue'
import { RouterLink } from 'vue-router'
import ChevronIcon from '~icons/material-symbols/chevron-right-rounded'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import { useStudentPublication } from '@/domains/profile/composables/useStudentPublication'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseModal from '@/shared/components/BaseModal.vue'
import BaseProgressBar from '@/shared/components/BaseProgressBar.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const props = defineProps<{ needsResume?: boolean; compact?: boolean }>()
const heading = useTemplateRef<InstanceType<typeof BaseTitle>>('heading')
function retry() {
  heading.value?.$el.focus()
  void reload()
}
const previewId = useId()
const {
  publicValues,
  publication,
  loading,
  error,
  saving,
  actionError,
  reload,
  publish,
  unpublish,
} = useStudentPublication()
const showResume = computed(
  () =>
    !publication.value ||
    (publication.value.status === 'DRAFT' &&
      (props.needsResume || publication.value.missing.some((gap) => gap !== 'verification'))),
)
const confirming = ref(false)
const preview = useTemplateRef('preview')

// A refreshed preview needs a new, deliberate click after a conflict.
watch(
  loading,
  (busy) => {
    if (!busy && actionError.value) preview.value?.focus()
  },
  { flush: 'post' },
)

// Codes sent by the API in `missing` (readPublication in epolia-back).
const gapLabels: Record<string, string> = {
  firstName: 'Votre prénom',
  lastName: 'Votre nom',
  city: 'Votre ville',
  travelRadiusKm: 'Votre rayon de déplacement',
  description: 'Votre présentation',
  specialty: 'Au moins une prestation avec son tarif',
  specialtyEligibility: 'Une prestation n’est plus couverte par vos études',
}

// The 7 requirements checked by the API. `specialty` and `specialtyEligibility`
// are the same requirement (priced services allowed by a current education).
const requirements = [
  'firstName',
  'lastName',
  'city',
  'travelRadiusKm',
  'description',
  'specialty',
  'verification',
]

const missingRequirements = computed(
  () =>
    new Set(
      (publication.value?.missing ?? []).map((gap) =>
        gap === 'specialtyEligibility' ? 'specialty' : gap === 'citySelection' ? 'city' : gap,
      ),
    ),
)

// A code unknown to the front still counts, as one more requirement.
const completion = computed(() => {
  const total = new Set([...requirements, ...missingRequirements.value]).size
  return Math.round(((total - missingRequirements.value.size) / total) * 100)
})

const showCompletion = computed(
  () =>
    !loading.value &&
    !error.value &&
    publication.value !== null &&
    publication.value.status !== 'SUSPENDED' &&
    publication.value.missing.length > 0,
)

// The certificate has its own card on the dashboard: it is not repeated in the list.
const waitsForCertificate = computed(() => publication.value?.missing.includes('verification'))

const missingLabels = computed(() => [
  ...new Set(
    (publication.value?.missing ?? [])
      .filter((gap) => gap !== 'verification' && gap !== 'citySelection')
      .map((gap) => gapLabels[gap] ?? 'Un autre élément de votre profil'),
  ),
])

const state = computed(() => {
  const status = publication.value?.status
  const missing = publication.value?.missing.length ?? 0
  if (status === 'SUSPENDED') {
    return {
      label: 'Profil suspendu',
      detail:
        'L’équipe Epolia a suspendu votre profil : il n’est pas visible par les particuliers.',
    }
  }
  if (status === 'VISIBLE' && missing > 0) {
    return {
      label: 'Profil publié mais masqué',
      detail: 'Il redeviendra visible dès que tout sera complet.',
    }
  }
  if (status === 'VISIBLE') {
    return { label: 'Profil en ligne', detail: 'Les particuliers peuvent voir votre profil.' }
  }
  if (missing > 0) {
    return {
      label: 'Profil non publié',
      detail: showResume.value
        ? 'Les particuliers ne voient pas encore votre profil. Complétez-le pour pouvoir le publier.'
        : 'Les particuliers ne voient pas encore votre profil.',
    }
  }
  return {
    label: 'Profil non publié',
    detail: showResume.value ? '' : 'Votre profil est complet. Publiez-le quand vous le souhaitez.',
  }
})

async function confirmUnpublish() {
  await unpublish()
  confirming.value = false
}
</script>
