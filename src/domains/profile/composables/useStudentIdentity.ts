import { computed, onScopeDispose, ref, useId, watch } from 'vue'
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

  async function load() {
    status.value = 'loading'
    try {
      const [saved, city] = await Promise.all([
        loadStudentPresentation(signal),
        loadProfileCity(signal),
      ])
      if (signal.aborted) return
      savedCity = city
      location.chooseCity(city ?? '')
      description.value = saved.description ?? ''
      if (saved.travelRadiusKm !== null) {
        const preset = distances.includes(saved.travelRadiusKm)
        radiusChoice.value = preset ? String(saved.travelRadiusKm) : 'other'
        customRadius.value = preset ? '' : String(saved.travelRadiusKm)
      }
      status.value = 'ready'
      emit('restored', Boolean(description.value.trim() && city && radius.value))
    } catch {
      if (!signal.aborted) status.value = 'error'
    }
  }

  async function save() {
    if (saving.value || !location.validateCity()) return
    if (radiusChoice.value && !radius.value) {
      radiusError.value = 'Indiquez un nombre entier de kilomètres supérieur à zéro.'
      document.getElementById(radiusId)?.focus()
      return
    }
    saving.value = true
    error.value = ''
    const city = location.city.value || null
    try {
      await saveStudentPresentation(
        { description: description.value, travelRadiusKm: radius.value },
        signal,
      )
      if (signal.aborted) return
      if (city !== savedCity) {
        // A lost response can mean the server applied an update we could not confirm.
        savedCity = undefined
        await saveProfileCity(city, signal)
        savedCity = city
      }
      if (signal.aborted) return
      emit('saved', undefined, Boolean(description.value.trim() && city && radius.value))
    } catch {
      if (!signal.aborted) {
        error.value =
          'Échec de l’enregistrement. Vos réponses de cette étape restent sur cet écran. Vérifiez votre connexion, puis réessayez.'
      }
    } finally {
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
    save,
    ...location,
    radiusId,
    radiusChoice,
    radiusOptions,
    customRadius,
    radiusError,
  }
}
