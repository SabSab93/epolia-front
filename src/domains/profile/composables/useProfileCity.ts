import { computed, onScopeDispose, ref, shallowRef, useId, watch } from 'vue'
import { citySearchKey, loadFrenchCities } from '@/domains/profile/api/frenchCities'

export function useProfileCity() {
  const cityId = useId()
  const cityOpen = ref(false)
  const cityQuery = ref('')
  const city = ref('')
  const cityError = ref('')
  const loading = ref(false)
  const unavailable = ref(false)
  const directory = shallowRef<Awaited<ReturnType<typeof loadFrenchCities>>>([])
  const request = new AbortController()
  onScopeDispose(() => request.abort())

  const term = computed(() => citySearchKey(cityQuery.value))
  const limit = ref(15)
  watch(term, () => {
    limit.value = 15
  })
  function showMoreCities() {
    limit.value += 15
  }
  const matches = computed(() => {
    if (!cityOpen.value || !term.value || cityQuery.value === city.value) return []
    const query = term.value
    const words = query.split(' ')
    const rank = (item: (typeof directory.value)[number]) =>
      item.name === query ? -1 : item.search.indexOf(words[0]!)
    return directory.value
      .filter((item) => words.every((word) => item.search.includes(word)))
      .sort((a, b) => rank(a) - rank(b))
  })
  const cities = computed(() => matches.value.slice(0, limit.value).map((item) => item.label))

  const cityMessage = computed(() => {
    if (unavailable.value) return 'Liste indisponible. Rouvrez la recherche pour réessayer.'
    if (loading.value) return 'Chargement des communes…'
    if (cityOpen.value && term.value && !cities.value.length && cityQuery.value !== city.value)
      return 'Aucune ville trouvée.'
    return city.value ? '' : 'Choisissez une ville.'
  })

  watch(cityOpen, async (open) => {
    if (!open || directory.value.length || loading.value) return
    cityError.value = ''
    loading.value = true
    unavailable.value = false
    try {
      directory.value = await loadFrenchCities(request.signal)
    } catch {
      if (!request.signal.aborted) {
        unavailable.value = true
        cityOpen.value = false
      }
    } finally {
      loading.value = false
    }
  })

  watch(
    cityQuery,
    () => {
      cityError.value = ''
      if (cityQuery.value !== city.value) city.value = ''
    },
    { flush: 'sync' },
  )

  function chooseCity(label: string) {
    city.value = label
    cityQuery.value = label
    cityOpen.value = false
  }

  function validateCity() {
    if (!cityQuery.value.trim() || city.value) return true
    if (!unavailable.value && !loading.value)
      cityError.value = 'Choisissez une ville dans la liste.'
    document.getElementById(cityId)?.focus()
    return false
  }

  return {
    cityId,
    cityOpen,
    cityQuery,
    city,
    cities,
    cityMessage,
    cityError,
    chooseCity,
    showMoreCities,
    validateCity,
  }
}
