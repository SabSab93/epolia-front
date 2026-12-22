<template>
  <BaseCard class="rounded-2xl">
    <!-- Always on the page so that screen readers announce the new state after an action. -->
    <div role="status" aria-atomic="true">
      <BaseTitle ref="heading" tabindex="-1" level="h2">
        {{ loading || error ? 'Visibilité du profil' : state.label }}
      </BaseTitle>
      <p
        v-if="!loading && !error && state.detail"
        class="mt-epolia-xs text-epolia-body-small text-epolia-text-secondary"
      >
        {{ state.detail }}
      </p>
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
    <template v-else-if="publication">
      <BaseAlert
        ref="feedback"
        :tabindex="actionError ? -1 : undefined"
        :message="actionError"
        variant="error"
        announcement="assertive"
      />
      <BaseButton
        v-if="canPublish"
        label="Publier mon profil"
        :disabled="detailsUnavailable"
        :loading="saving"
        class="w-full"
        @click="publish"
      />
      <BaseButton
        v-if="publication.status === 'VISIBLE'"
        label="Retirer mon profil"
        variant="secondary"
        class="justify-self-start"
        :disabled="saving"
        @click="confirming = true"
      />
    </template>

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

  <BaseCard v-if="!loading && !error && (showResume || showCompletion)" class="rounded-2xl">
    <div class="flex flex-wrap items-baseline justify-between gap-epolia-xs">
      <BaseTitle level="h2">{{
        showResume ? 'Profil à compléter' : 'Profil complété à ' + completion + ' %'
      }}</BaseTitle>
      <span v-if="showResume && showCompletion" class="text-epolia-body-small font-medium"
        >{{ completion }} %</span
      >
    </div>
    <BaseProgressBar v-if="showCompletion" :value="completion" />
    <p v-if="showResume" class="text-epolia-body-small text-epolia-text-secondary">
      Il vous reste quelques étapes pour compléter votre profil.
    </p>
    <p
      v-else-if="!hideVerificationHint && publication?.missing.includes('verification')"
      class="text-epolia-body-small text-epolia-text-secondary"
    >
      Votre profil ne pourra être visible qu’une fois votre justificatif accepté.
    </p>
    <p
      v-if="publication?.missing.includes('specialtyEligibility')"
      class="text-epolia-body-small text-epolia-text-secondary"
    >
      Une prestation n’est plus couverte par vos études.
    </p>
    <template v-if="showResume">
      <AuthLink :to="{ name: 'student-resume' }" class="justify-center">
        Reprendre votre inscription
      </AuthLink>
      <AuthLink :to="stepDestination('summary')" class="justify-center text-epolia-body-small">
        Voir le récapitulatif
      </AuthLink>
    </template>
    <RouterLink
      v-if="publication?.missing.includes('citySelection')"
      :to="studentSectionLink('student-edit-identity', fromProfile)"
      class="inline-flex min-h-11 items-center text-epolia-primary underline"
      >Choisissez une ville dans la liste.</RouterLink
    >
  </BaseCard>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { RouterLink } from 'vue-router'
import AuthLink from '@/domains/auth/components/AuthLink.vue'
import { stepDestination } from '@/domains/onboarding/studentSteps'
import { studentSectionLink } from '@/domains/profile/studentSections'
import { useStudentPublication } from '@/domains/profile/composables/useStudentPublication'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseModal from '@/shared/components/BaseModal.vue'
import BaseProgressBar from '@/shared/components/BaseProgressBar.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const emit = defineEmits<{ refreshDetails: []; eligibilityChange: [eligible: boolean] }>()
const props = defineProps<{
  fromProfile?: boolean
  needsResume?: boolean
  hideVerificationHint?: boolean
  detailsUnavailable?: boolean
}>()
const heading = useTemplateRef<InstanceType<typeof BaseTitle>>('heading')
function retry() {
  heading.value?.$el.focus()
  void reload()
}
const { canPublish, publication, loading, error, saving, actionError, reload, publish, unpublish } =
  useStudentPublication()
watch(
  () =>
    !loading.value &&
    !error.value &&
    (canPublish.value ||
      (publication.value?.status === 'VISIBLE' && !publication.value.missing.length)),
  (eligible) => emit('eligibilityChange', eligible),
)

const showResume = computed(
  () =>
    !publication.value ||
    (publication.value.status === 'DRAFT' &&
      (props.needsResume || publication.value.missing.some((gap) => gap !== 'verification'))),
)
const confirming = ref(false)
const feedback = useTemplateRef<InstanceType<typeof BaseAlert>>('feedback')

// A refreshed preview needs a new, deliberate click after a conflict.
watch(
  loading,
  (busy) => {
    if (!busy && actionError.value) {
      emit('refreshDetails')
      feedback.value?.$el.focus()
    }
  },
  { flush: 'post' },
)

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
    publication.value !== null &&
    publication.value.status !== 'SUSPENDED' &&
    publication.value.missing.length > 0,
)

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
  if (showResume.value && !canPublish.value) {
    return {
      label: 'Profil non publié',
      detail: 'Terminez votre inscription pour pouvoir publier votre profil.',
    }
  }
  if (missing > 0) {
    return {
      label: 'Profil non publié',
      detail: 'Les particuliers ne voient pas encore votre profil.',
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
