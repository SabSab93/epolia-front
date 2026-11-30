<template>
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
    <p class="text-epolia-body-small text-epolia-text-secondary">
      Les champs marqués d’un * sont obligatoires.
    </p>
    <BaseInput
      v-model="title"
      label="Titre de votre profil"
      :maxlength="studentPresentationLimits.title"
      :disabled="saving"
      required
    />
    <BaseInput
      v-model="description"
      type="textarea"
      label="Présentez-vous en quelques mots"
      help="Visible sur votre profil"
      :maxlength="studentPresentationLimits.description"
      show-character-count
      :disabled="saving"
    />
    <BaseAlert :message="error" variant="error" announcement="assertive" />
    <BaseAlert
      :message="saved ? 'Votre présentation est enregistrée.' : ''"
      variant="success"
      announcement="polite"
    />
    <BaseButton type="submit" label="Enregistrer" :loading="saving" :disabled="!canSave" />
  </form>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import {
  loadStudentPresentation,
  saveStudentPresentation,
} from '@/domains/profile/api/studentPresentationApi'
import { studentPresentationLimits } from '@/domains/profile/models/dtos/studentPresentation.dto'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseInput from '@/shared/components/BaseInput.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'

const status = ref<'loading' | 'ready' | 'error'>('loading')
const title = ref('')
const description = ref('')
const saving = ref(false)
const saved = ref(false)
const error = ref('')
const request = new globalThis.AbortController()

// The API refuses an empty title, so it is required here too.
const canSave = computed(() => !saving.value && title.value.trim() !== '')

async function load() {
  status.value = 'loading'
  try {
    const profile = await loadStudentPresentation(request.signal)
    title.value = profile.title ?? ''
    description.value = profile.description ?? ''
    status.value = 'ready'
  } catch {
    if (!request.signal.aborted) status.value = 'error'
  }
}

async function save() {
  if (!canSave.value) return
  saving.value = true
  saved.value = false
  error.value = ''
  try {
    const profile = await saveStudentPresentation(
      { title: title.value, description: description.value },
      request.signal,
    )
    // Show what was stored (trimmed), then confirm.
    title.value = profile.title ?? ''
    description.value = profile.description ?? ''
    saved.value = true
  } catch {
    if (!request.signal.aborted) {
      error.value =
        'Votre présentation n’a pas pu être enregistrée. Votre saisie est conservée pour réessayer.'
    }
  } finally {
    saving.value = false
  }
}

// An edit makes the last confirmation or error out of date. Synchronous so
// that save() can show the stored values and then confirm.
watch(
  [title, description],
  () => {
    saved.value = false
    error.value = ''
  },
  { flush: 'sync' },
)
onBeforeUnmount(() => request.abort())
load()
</script>
