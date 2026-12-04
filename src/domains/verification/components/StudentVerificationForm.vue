<template>
  <component
    :is="embedded ? 'div' : 'main'"
    :class="{ 'epolia-screen-padding min-h-dvh bg-epolia-page text-epolia-text': !embedded }"
  >
    <div :class="{ 'mx-auto flex w-full max-w-md flex-col gap-epolia-lg': !embedded }">
      <header v-if="!embedded" class="grid grid-cols-[1fr_auto_1fr] items-center">
        <BaseButton
          label="Retour"
          variant="tertiary"
          class="size-12 p-0 [&>span]:sr-only"
          :disabled="submitting"
          @click="$emit('back')"
        >
          <template #icon-left><BaseIcon :icon="IconBack" /></template>
        </BaseButton>
        <p class="text-epolia-body font-semibold">Votre profil</p>
      </header>

      <BaseStepper
        v-if="!embedded && steps.length"
        class="text-center"
        :summary="stepCounter"
        :steps="steps"
        :current-step-id="currentStepId"
        label="Progression du parcours étudiant"
      />

      <form ref="form" class="flex flex-col gap-epolia-lg" novalidate @submit.prevent="submit">
        <div class="flex flex-col gap-epolia-xs">
          <BaseTitle v-if="!embedded" ref="heading" level="h1" tabindex="-1" class="outline-none">
            Votre justificatif d'étudiant
          </BaseTitle>
          <p class="text-epolia-body text-epolia-text-secondary">
            Il prouve que vous êtes inscrit(e) cette année. Seule l’équipe Epolia le consulte : il
            n’est jamais visible par les clients.
          </p>
        </div>

        <slot name="education" />

        <BaseCard>
          <BaseTitle level="h2">Documents acceptés</BaseTitle>
          <BaseTag
            label="Liste des documents admis à confirmer"
            variant="warning"
            class="justify-self-start"
          />
          <ul class="flex flex-col gap-epolia-xs text-epolia-body-small text-epolia-text-secondary">
            <li v-for="criterion in criteria" :key="criterion" class="flex gap-epolia-xs">
              <BaseIcon :icon="IconCheck" :size="20" class="text-epolia-primary" />
              <span>{{ criterion }}</span>
            </li>
          </ul>
        </BaseCard>

        <section aria-label="Votre document" class="flex flex-col gap-epolia-sm">
          <BaseTitle level="h2">Votre document</BaseTitle>
          <BaseCard v-if="file" class="border-epolia-primary p-epolia-sm">
            <div ref="selectedDocument" tabindex="-1" class="flex items-center gap-epolia-sm">
              <span
                class="grid size-12 shrink-0 place-items-center rounded-epolia bg-epolia-secondary-hover text-epolia-primary"
              >
                <BaseIcon :icon="IconDocument" />
              </span>
              <div class="min-w-0 flex-1">
                <p class="text-epolia-body-small font-semibold wrap-anywhere">{{ file.name }}</p>
                <p
                  class="flex items-start gap-epolia-2xs text-epolia-body-small text-epolia-primary"
                >
                  <BaseIcon :icon="IconAdded" :size="20" />
                  <span>Ajouté {{ fileLabel }}</span>
                </p>
              </div>
              <BaseButton
                label="Supprimer le document"
                variant="tertiary"
                class="size-12 shrink-0 p-0 [&>span]:sr-only"
                :disabled="submitting"
                @click="removeFile"
              >
                <template #icon-left><BaseIcon :icon="IconDelete" :size="20" /></template>
              </BaseButton>
            </div>
          </BaseCard>
          <div ref="uploadOptions" class="flex flex-wrap gap-epolia-xs">
            <BaseUpload
              v-if="!file"
              label="Choisir un fichier"
              :formats="formats"
              :max-size-bytes="maxSizeBytes"
              :disabled="submitting"
              @select="selectFile"
            >
              <template #icon><BaseIcon :icon="IconAttachment" :size="20" /></template>
            </BaseUpload>
            <BaseUpload
              label="Prendre une photo"
              :formats="photoFormats"
              :max-size-bytes="maxSizeBytes"
              capture="environment"
              :disabled="submitting"
              @select="selectFile"
            >
              <template #icon><BaseIcon :icon="IconCamera" :size="20" /></template>
            </BaseUpload>
          </div>
          <p v-if="fileError" role="alert" class="text-epolia-body-small text-epolia-error">
            {{ fileError }}
          </p>
          <p class="text-epolia-body-small text-epolia-text-secondary">
            Les champs marqués d’un * sont obligatoires.
          </p>
          <BaseInput
            v-model="validFrom"
            label="Date de début de validité"
            type="date"
            name="validFrom"
            required
            :clearable="false"
            :disabled="submitting"
            :error="startError"
          />
          <BaseInput
            v-model="validUntil"
            label="Date de fin de validité"
            type="date"
            name="validUntil"
            required
            :clearable="false"
            :disabled="submitting"
            :error="endError"
          />
        </section>

        <BaseCard class="bg-epolia-secondary-hover">
          <div class="flex items-start gap-epolia-xs text-epolia-body-small">
            <BaseIcon :icon="IconLock" :size="20" class="text-epolia-primary" />
            <div class="flex flex-col gap-epolia-xs">
              <p>
                Un membre de l’équipe Epolia vérifie votre document. Si votre justificatif est
                accepté et que votre adresse est vérifiée, vous recevrez un e-mail. Vous pouvez
                compléter la suite de votre profil en attendant.
              </p>
              <p>
                Le fichier est supprimé après la décision, ou au bout de 30 jours sans décision. La
                trace est conservée 90 jours à compter du refus, de la fin du délai sans décision
                ou, en cas d’acceptation, de la fin de la période pendant laquelle le justificatif
                couvre votre profil.
              </p>
            </div>
          </div>
        </BaseCard>

        <BaseAlert
          :message="error"
          variant="error"
          announcement="assertive"
          :class="{ 'sr-only': !error }"
        />
        <BaseButton
          label="Continuer"
          type="submit"
          class="w-full"
          :disabled="!canSubmit"
          :loading="submitting"
        />
      </form>
    </div>
  </component>
</template>

<script setup lang="ts">
import IconBack from '~icons/material-symbols/chevron-left'
import IconAttachment from '~icons/material-symbols/attach-file'
import IconCamera from '~icons/material-symbols/photo-camera-outline'
import IconCheck from '~icons/material-symbols/check'
import IconAdded from '~icons/material-symbols/check-circle-outline'
import IconDelete from '~icons/material-symbols/delete-outline'
import IconDocument from '~icons/material-symbols/description-outline'
import IconLock from '~icons/material-symbols/lock-outline'
import { useStudentVerificationForm } from '@/domains/verification/composables/useStudentVerificationForm'
import type { IStudentVerificationDto } from '@/domains/verification/models/dtos/studentVerification.dto'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseInput from '@/shared/components/BaseInput.vue'
import BaseStepper, { type StepperStep } from '@/shared/components/BaseStepper.vue'
import BaseTag from '@/shared/components/BaseTag.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'
import BaseUpload from '@/shared/components/BaseUpload.vue'

const props = defineProps<{
  educationId: string
  steps: readonly StepperStep[]
  embedded?: boolean
}>()
const emit = defineEmits<{
  back: []
  submitted: [verification: IStudentVerificationDto]
  alreadyPending: []
}>()
const file = defineModel<globalThis.File | null>({ default: null })
const {
  currentStepId,
  stepCounter,
  formats,
  photoFormats,
  maxSizeBytes,
  criteria,
  validFrom,
  validUntil,
  fileLabel,
  fileError,
  startError,
  endError,
  canSubmit,
  submitting,
  error,
  selectFile,
  removeFile,
  submit,
} = useStudentVerificationForm(
  file,
  props,
  (verification) => emit('submitted', verification),
  () => emit('alreadyPending'),
)
</script>
