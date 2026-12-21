import { computed } from 'vue'
import type { IStudentCard } from '@/domains/profile/models/types/studentCard.types'

function searchKey(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ')
}

export function selectStudentService(services: IStudentCard['services'], query: string) {
  const term = searchKey(query)
  if (!term || services.length === 1) return services[0]

  // The API already filters by substring. Keep its order for ties.
  let prefix
  for (const candidate of services) {
    const label = searchKey(candidate.label)
    if (label === term) return candidate
    if (!prefix && label.startsWith(term)) prefix = candidate
  }
  return prefix ?? services[0]
}

export function useStudentResultCard(student: () => IStudentCard, query: () => string) {
  const identity = computed(() => student().publicIdentity)
  const initials = computed(() =>
    (Array.from(identity.value.firstName)[0] + identity.value.lastNameInitial).toUpperCase(),
  )

  const locationLabel = computed(() => {
    const { city, travelRadiusKm } = identity.value
    return travelRadiusKm ? `${city} (${travelRadiusKm}\u00a0km)` : city
  })

  const service = computed(() => selectStudentService(student().services, query()))

  const displayedServices = computed(() => {
    const first = service.value
    if (!first) return []
    const second = student().services.find(
      (candidate) =>
        candidate.id !== first.id &&
        candidate.priceCents === first.priceCents &&
        candidate.pricingType === first.pricingType,
    )
    return second ? [first, second] : [first]
  })

  return { identity, initials, locationLabel, service, displayedServices }
}
