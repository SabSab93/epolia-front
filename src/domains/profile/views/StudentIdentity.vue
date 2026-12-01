<template>
  <p class="text-epolia-body text-epolia-text-secondary">
    Ces informations rassurent les particuliers. Seuls votre prénom, l’initiale de votre nom et
    votre quartier sont publics.
  </p>
  <BaseLoader
    v-if="status === 'loading'"
    loading
    show-label
    label="Chargement de votre présentation…"
  />
  <div v-else-if="status === 'error'" class="flex flex-col gap-epolia-md">
    <BaseAlert
      variant="error"
      announcement="assertive"
      message="Impossible de charger votre présentation."
    />
    <BaseButton label="Réessayer" variant="secondary" @click="load" />
  </div>
  <form v-else class="flex min-w-0 flex-col gap-epolia-md" @submit.prevent="save">
    <!-- Figma order: photo, presentation, address, travel radius. Only the
         presentation belongs to this ticket; the other blocks come later. -->
    <div class="flex flex-col gap-epolia-xs">
      <BaseInput
        v-model="description"
        type="textarea"
        label="Présentez-vous en quelques mots"
        help="Visible sur votre profil"
        :maxlength="studentPresentationMaxLength"
        show-character-count
        :disabled="saving"
      />
      <BaseAlert
        message="Citez votre formation et votre façon de travailler : c’est ce qui rassure le plus les clients."
      />
    </div>
    <BaseAlert :message="error" variant="error" announcement="assertive" />
    <BaseButton type="submit" label="Continuer" :loading="saving" />
  </form>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import {
  loadStudentPresentation,
  saveStudentPresentation,
} from '@/domains/profile/api/studentPresentationApi'
import { studentPresentationMaxLength } from '@/domains/profile/models/dtos/studentPresentation.dto'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseInput from '@/shared/components/BaseInput.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'

const emit = defineEmits<{ saved: []; restored: [saved: boolean] }>()
const status = ref<'loading' | 'ready' | 'error'>('loading')
const description = ref('')
const saving = ref(false)
const error = ref('')
const request = new globalThis.AbortController()

async function load() {
  status.value = 'loading'
  try {
    description.value = (await loadStudentPresentation(request.signal)).description ?? ''
    status.value = 'ready'
    emit('restored', description.value !== '')
  } catch {
    if (!request.signal.aborted) status.value = 'error'
  }
}

async function save() {
  if (saving.value) return
  saving.value = true
  error.value = ''
  try {
    await saveStudentPresentation(description.value, request.signal)
    emit('saved')
  } catch {
    if (!request.signal.aborted) {
      error.value =
        'Votre présentation n’a pas pu être enregistrée. Votre saisie est conservée pour réessayer.'
    }
  } finally {
    saving.value = false
  }
}

// An edit makes the last error out of date.
watch(description, () => {
  error.value = ''
})
onBeforeUnmount(() => request.abort())
load()
</script>
