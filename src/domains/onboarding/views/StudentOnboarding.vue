<template>
  <main
    v-if="active"
    class="epolia-screen-padding min-h-dvh bg-epolia-page text-epolia-text [--epolia-screen-block:var(--spacing-epolia-sm)]"
  >
    <div class="mx-auto flex w-full max-w-md flex-col gap-epolia-md">
      <header class="grid grid-cols-[1fr_auto_1fr] items-center gap-epolia-xs">
        <RouterLink
          v-if="backTo"
          :to="backTo"
          :replace="editingFromSummary"
          :aria-label="backLabel"
          class="flex min-h-12 min-w-12 items-center justify-center justify-self-start rounded-epolia focus-visible:outline-2 focus-visible:outline-epolia-primary"
          @click.capture.left.exact="onBackClick"
        >
          <img :src="backIcon" alt="" />
        </RouterLink>
        <span class="col-start-2 row-start-1 text-center text-epolia-body font-semibold"
          >Votre profil</span
        >
        <RouterLink
          v-if="!backTo"
          :to="{ name: 'student-dashboard' }"
          class="col-start-3 row-start-1 flex min-h-12 items-center justify-self-end rounded-epolia px-epolia-xs text-end text-epolia-body-small font-semibold text-epolia-primary focus-visible:outline-2 focus-visible:outline-epolia-primary"
        >
          Tableau de bord
        </RouterLink>
      </header>
      <BaseStepper
        class="text-center"
        :summary="stepCounter"
        :steps="progress"
        :status-labels="statusLabels"
        :current-step-id="active.id"
        label="Progression du parcours étudiant"
      />
      <BaseTitle ref="heading" level="h1" tabindex="-1" class="outline-none">
        {{ active.title }}
      </BaseTitle>
      <RouterView v-slot="{ Component }">
        <component
          :is="Component"
          :key="replay ? active.id + '-dev' : active.id"
          v-bind="savedRecords[active.id] ? { resumeRecordId: savedRecords[active.id] } : {}"
          v-on="stepListeners"
        />
      </RouterView>
      <template v-if="active.id !== 'summary'">
        <BaseButton
          v-if="active.id !== 'verification'"
          label="Enregistrer et finir plus tard"
          variant="secondary"
          :disabled="busy"
          @click="finishLater"
        />
        <div
          v-if="active.id !== 'verification' || !online"
          v-show="automatic || unsaved || pending || failed || savedAt"
          ref="saveFeedback"
          tabindex="-1"
          class="grid gap-epolia-xs text-epolia-body-small text-epolia-text-secondary"
          role="status"
        >
          <BaseAlert
            v-if="!online"
            variant="error"
            title="Vous êtes hors connexion"
            message="Vous pouvez continuer à saisir, mais rien n’est enregistré tant que le réseau ne revient pas."
          />
          <template v-else-if="failed">
            <BaseAlert
              variant="error"
              title="Échec de l’enregistrement"
              message="Vos réponses de cette étape restent sur l’écran. Vérifiez votre connexion, puis réessayez."
            />
            <BaseButton label="Réessayer" variant="tertiary" :disabled="busy" @click="retry" />
          </template>
          <p v-else-if="pending" class="rounded-lg bg-epolia-secondary-hover p-epolia-sm">
            Enregistrement…
          </p>
          <p v-else-if="unsaved">Ces informations ne sont pas encore enregistrées.</p>
          <BaseAlert v-else-if="savedAt" variant="success" :message="'✓ Enregistré à ' + savedAt" />
          <p v-else-if="automatic" class="flex items-center justify-center gap-epolia-xs">
            <BaseIcon :icon="CloudDoneIcon" :size="20" />
            Vos réponses sont aussi enregistrées automatiquement.
          </p>
        </div>
      </template>
      <BaseModal
        v-model:open="confirmExit"
        title="Ces informations ne sont pas encore enregistrées."
        confirmation
        cancel-label="Rester"
      >
        <template #actions>
          <BaseButton label="Quitter sans enregistrer" variant="danger" @click="answerExit(true)" />
        </template>
      </BaseModal>
    </div>
  </main>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { RouterLink, RouterView } from 'vue-router'
import CloudDoneIcon from '~icons/material-symbols/cloud-done'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseModal from '@/shared/components/BaseModal.vue'
import backIcon from '@/assets/svg/back.svg'
import { useStudentOnboarding } from '@/domains/onboarding/composables/useStudentOnboarding'
import BaseStepper from '@/shared/components/BaseStepper.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const {
  active,
  replay,
  backTo,
  onBackClick,
  backLabel,
  stepCounter,
  progress,
  savedRecords,
  statusLabels,
  editingFromSummary,
  stepListeners,
  automatic,
  unsaved,
  busy,
  pending,
  savedAt,
  failed,
  online,
  retrySave,
  confirmExit,
  answerExit,
  finishLater,
} = useStudentOnboarding()

const saveFeedback = useTemplateRef<globalThis.HTMLElement>('saveFeedback')
function retry() {
  saveFeedback.value?.focus()
  void retrySave()
}
</script>
