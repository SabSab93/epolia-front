import { computed } from 'vue'
import type { IStudentResultDto } from '@/domains/profile/models/dtos/studentDirectory.dto'

function searchKey(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ')
}

export function useStudentResultCard(student: () => IStudentResultDto, query: () => string) {
  const identity = computed(() => student().publicIdentity)
  const initials = computed(() =>
    (Array.from(identity.value.firstName)[0] + identity.value.lastNameInitial).toUpperCase(),
  )

  const service = computed(() => {
    const { services } = student()
    const term = searchKey(query())
    if (!term || services.length === 1) return services[0]

    // The API already filters by substring. Keep its order for ties.
    let prefix
    for (const candidate of services) {
      const label = searchKey(candidate.label)
      if (label === term) return candidate
      if (!prefix && label.startsWith(term)) prefix = candidate
    }
    return prefix ?? services[0]
  })

  return { identity, initials, service }
}
