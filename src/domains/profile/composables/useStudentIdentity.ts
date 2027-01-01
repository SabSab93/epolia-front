import { isDraftConflict } from '@/domains/onboarding/studentDraftRequest'
import { useStepDraft } from '@/domains/onboarding/composables/useStudentDraft'
import { computed, onScopeDispose, ref, useId, watch } from 'vue'
import { ApiError } from '@/shared/api/apiClient'
import { loadProfileCity, saveProfileCity } from '@/domains/profile/api/profileCityApi'
import { useProfileCity } from '@/domains/profile/composables/useProfileCity'
import { maxTravelRadiusKm } from '@/domains/profile/models/dtos/studentPresentation.dto'
import {
  loadStudentPresentation,
  saveStudentPresentation,
} from '@/domains/profile/api/studentPresentationApi'

const distances = [3, 5, 10, 15]
const radiusOptions = [
  ...distances.map((km) => ({ value: String(km), label: km + ' km' })),
  { value: 'other', label: 'Autre' },
]

function saveFailureMessage(cause?: unknown) {
  return cause instanceof ApiError && cause.status === 400 && cause.code === 'VALIDATION_ERROR'
    ? 'Vos réponses restent à l’écran. Vérifiez votre saisie, puis réessayez.'
    : 'Enregistrement non confirmé. Vos réponses restent à l’écran.'
}

export function useStudentIdentity(emit: {
  (event: 'saved', recordId: undefined, complete: boolean): void
  (event: 'restored', saved: boolean): void
}) {
  const status = ref<'loading' | 'ready' | 'error'>('loading')
  const description = ref('')
  const saving = ref(false)
  const error = ref('')
  const location = useProfileCity()
  let savedCity: string | null | undefined
  const radiusId = useId()
  const radiusChoice = ref('')
  const customRadius = ref('')
  const radiusError = ref('')
  const radius = computed(() => {
    const text = radiusChoice.value === 'other' ? customRadius.value.trim() : radiusChoice.value
    const km = Number(text)
    return /^\d+$/.test(text) && km > 0 && km <= maxTravelRadiusKm ? km : null
  })
  const request = new AbortController()
  const { signal } = request
  onScopeDispose(() => request.abort())

  const isDraft = ref<boolean>()
  const currentValues = computed(() =>
    JSON.stringify([
      description.value,
      location.cityQuery.value,
      location.city.value,
      radiusChoice.value,
      radiusChoice.value === 'other' ? customRadius.value : '',
    ]),
  )
  const savedValues = ref('')
  const writing = ref(false)

  useStepDraft({
    isDraft: () => isDraft.value,
    changes: () =>
      status.value === 'ready' && savedValues.value !== currentValues.value
        ? currentValues.value
        : null,
    busy: () => writing.value,
    // Wait for a correction or a deliberate retry after a refused submission.
    submissionFailed: () => !!error.value,
    failureMessage: saveFailureMessage,
    canSave: () =>
      (!location.cityQuery.value || !!location.city.value) &&
      (!radiusChoice.value || !!radius.value),
    save: (automatic) => persist(false, automatic),
  })

  async function load() {
    status.value = 'loading'
    try {
      const [saved, city] = await Promise.all([
        loadStudentPresentation(signal),
        loadProfileCity(signal),
      ])
      if (signal.aborted) return
      savedCity = city
      if (saved.requiresCitySelection && city) {
        location.city.value = ''
        location.cityQuery.value = city
        location.cityError.value = 'Choisissez une ville dans la liste.'
      } else {
        location.chooseCity(city ?? '')
      }
      description.value = saved.description ?? ''
      if (saved.travelRadiusKm !== null) {
        const preset = distances.includes(saved.travelRadiusKm)
        radiusChoice.value = preset ? String(saved.travelRadiusKm) : 'other'
        customRadius.value = preset ? '' : String(saved.travelRadiusKm)
      }
      isDraft.value = saved.isDraft
      savedValues.value = currentValues.value
      status.value = 'ready'
      emit('restored', Boolean(description.value.trim() && location.city.value && radius.value))
    } catch {
      if (!signal.aborted) status.value = 'error'
    }
  }

  async function persist(advance: boolean, automatic = false) {
    if (writing.value || !location.validateCity()) return false
    if (radiusChoice.value && !radius.value) {
      radiusError.value = 'Indiquez un nombre entier de kilomètres supérieur à zéro.'
      document.getElementById(radiusId)?.focus()
      return false
    }
    const values = currentValues.value
    const complete = Boolean(description.value.trim() && location.city.value && radius.value)
    writing.value = true
    saving.value = advance
    error.value = ''
    const city = location.city.value || null
    try {
      await saveStudentPresentation(
        { description: description.value, travelRadiusKm: radius.value },
        signal,
        automatic,
      )
      if (signal.aborted) return false
      if (city !== savedCity) {
        // A lost response can mean the server applied an update we could not confirm.
        savedCity = undefined
        await saveProfileCity(city, signal, automatic)
        savedCity = city
      }
      if (signal.aborted) return false
      savedValues.value = values
      if (advance) emit('saved', undefined, complete)
      else emit('restored', complete)
      return true
    } catch (cause) {
      // A partial save or a lost response makes the previous snapshot unreliable.
      savedValues.value = ''
      if (!advance || isDraftConflict(cause)) throw cause
      if (!signal.aborted) error.value = saveFailureMessage(cause)
      return false
    } finally {
      writing.value = false
      saving.value = false
    }
  }

  watch([radiusChoice, customRadius], () => {
    radiusError.value = ''
  })
  watch([description, location.cityQuery, radiusChoice, customRadius], () => {
    error.value = ''
  })
  void load()
  return {
    status,
    description,
    saving,
    error,
    load,
    save: () => persist(true),
    writing,
    ...location,
    radiusId,
    radiusChoice,
    radiusOptions,
    customRadius,
    radiusError,
  }
}
