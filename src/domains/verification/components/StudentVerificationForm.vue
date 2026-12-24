<template>
  <EducationChangeConfirmation
    v-if="confirming && replacement && file"
    :proposal="replacement"
    :filename="useReduced ? file.name + ' (version allégée)' : file.name"
    :valid-from="validFrom"
    :valid-until="validUntil"
    :submitting="submitting"
    :scanner-blocked="scannerWaiting || scannerRetry"
    @edit="editDocument"
    @submit="submit"
  >
    <ScannerNotice :message="scannerNotice" :retry="scannerRetry" @retry="prepareScanner" />
  </EducationChangeConfirmation>
  <component
    :is="embedded ? 'div' : 'main'"
    v-else
    :class="{ 'epolia-screen-padding min-h-dvh bg-epolia-page text-epolia-text': !embedded }"
  >
    <div :class="{ 'mx-auto flex w-full max-w-md flex-col gap-epolia-lg': !embedded }">
      <StudentProfileHeader
        v-if="!embedded"
        back-label="Retour"
        :disabled="submitting"
        @back="$emit('back')"
      />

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
          <BaseTag label="Liste des documents admis" variant="warning" class="justify-self-start" />
          <ul class="flex flex-col gap-epolia-xs text-epolia-body-small text-epolia-text-secondary">
            <li v-for="criterion in criteria" :key="criterion" class="flex gap-epolia-xs">
              <BaseIcon :icon="IconCheck" :size="20" class="text-epolia-primary" />
              <span>{{ criterion }}</span>
            </li>
          </ul>
        </BaseCard>

        <section aria-label="Votre document" class="flex flex-col gap-epolia-sm">
          <BaseTitle level="h2">Votre document</BaseTitle>
          <BaseCard v-if="file && !fileError" class="border-epolia-primary p-epolia-sm">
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
            <template v-if="previewUrl">
              <BaseCheckbox
                v-if="reduced"
                v-model="useReduced"
                :label="`Envoyer la version allégée (${formatFileSize(reduced.size)})`"
                help="Vérifiez que le texte et les codes restent lisibles. Décochez pour garder l’original."
                :disabled="submitting"
              />
              <BaseButton
                :label="useReduced ? 'Voir la version allégée' : 'Voir l’original'"
                variant="secondary"
                :disabled="submitting"
                @click="previewOpen = true"
              />
              <BaseModal
                v-model:open="previewOpen"
                :title="useReduced ? 'Version allégée' : 'Image originale'"
                description="Vérifiez votre nom, l’établissement, l’année universitaire et les codes."
              >
                <BaseButton
                  :label="zoomed ? 'Ajuster à l’écran' : 'Agrandir'"
                  variant="secondary"
                  @click="zoomed = !zoomed"
                />
                <div
                  role="region"
                  aria-label="Aperçu du justificatif"
                  :tabindex="zoomed ? 0 : undefined"
                  class="mt-epolia-sm max-h-[55dvh] overflow-auto focus-visible:outline-2 focus-visible:outline-epolia-focus"
                >
                  <img
                    :src="previewUrl"
                    :class="zoomed ? 'w-[250%] max-w-none' : 'w-full'"
                    alt="Justificatif sélectionné pour l’envoi"
                    @error="invalidPhoto"
                  />
                </div>
              </BaseModal>
            </template>
          </BaseCard>
          <p role="status" class="text-epolia-body-small" :class="{ 'sr-only': !photoStatus }">
            {{ photoStatus }}
          </p>
          <div ref="uploadOptions" class="flex flex-wrap gap-epolia-xs">
            <BaseButton
              v-if="fileError && useReduced"
              label="Choisir l’original"
              variant="secondary"
              :aria-describedby="fileErrorId"
              :disabled="submitting"
              @click="useOriginal"
            />
            <BaseUpload
              v-if="!file || fileError"
              :described-by="fileError ? fileErrorId : undefined"
              label="Choisir un fichier"
              :formats="formats"
              :max-size-bytes="maxSizeBytes"
              :disabled="submitting"
              @select="selectFile"
              @invalid="removeFile"
            >
              <template #icon><BaseIcon :icon="IconAttachment" :size="20" /></template>
            </BaseUpload>
            <BaseUpload
              :key="selectionId"
              :label="file && !fileError ? 'Remplacer par une photo' : 'Prendre une photo'"
              :formats="photoFormats"
              :max-size-bytes="maxSizeBytes"
              capture="environment"
              :disabled="submitting"
              @select="selectFile"
              @invalid="removeFile"
            >
              <template #icon><BaseIcon :icon="IconCamera" :size="20" /></template>
            </BaseUpload>
          </div>
          <p
            v-if="fileError"
            :id="fileErrorId"
            role="alert"
            class="text-epolia-body-small text-epolia-error"
          >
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
                <template v-if="embedded || steps.length"
                  >Poursuivez votre inscription sans attendre.
                </template>
                Si notre équipe accepte votre justificatif, vous recevrez un e-mail à votre adresse
                vérifiée.
              </p>
              <p>
                Le fichier est supprimé après décision ou, à défaut, après 30&nbsp;jours. Une trace
                est conservée 90&nbsp;jours après le refus, la fin de ce délai ou la fin de
                couverture du profil.
              </p>
            </div>
          </div>
        </BaseCard>

        <ScannerNotice :message="scannerNotice" :retry="scannerRetry" @retry="prepareScanner" />
        <BaseAlert
          :message="error"
          variant="error"
          announcement="assertive"
          :class="{ 'sr-only': !error }"
        />
        <BaseButton
          :label="submitLabel ?? 'Continuer'"
          type="submit"
          class="w-full"
          :disabled="!canSubmit || scannerWaiting || scannerRetry"
          :loading="submitting"
        />
      </form>
    </div>
  </component>
</template>

<script setup lang="ts">
import type { IEducationChangeDto } from '@/domains/studies/models/dtos/education.dto'
import EducationChangeConfirmation from '@/domains/verification/components/EducationChangeConfirmation.vue'
import ScannerNotice from '@/domains/verification/components/ScannerNotice.vue'
import StudentProfileHeader from '@/domains/profile/components/StudentProfileHeader.vue'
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
import BaseCheckbox from '@/shared/components/BaseCheckbox.vue'
import BaseModal from '@/shared/components/BaseModal.vue'
import { formatFileSize } from '@/shared/lib/formatFileSize'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseInput from '@/shared/components/BaseInput.vue'
import BaseStepper, { type StepperStep } from '@/shared/components/BaseStepper.vue'
import BaseTag from '@/shared/components/BaseTag.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'
import BaseUpload from '@/shared/components/BaseUpload.vue'

const props = defineProps<{
  educationId: string
  replacement?: IEducationChangeDto
  steps: readonly StepperStep[]
  embedded?: boolean
  submitLabel?: string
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
  reduced,
  useReduced,
  photoStatus,
  scannerNotice,
  scannerWaiting,
  scannerRetry,
  prepareScanner,
  zoomed,
  invalidPhoto,
  useOriginal,
  previewUrl,
  previewOpen,
  fileError,
  fileErrorId,
  selectionId,
  startError,
  endError,
  confirming,
  editDocument,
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
