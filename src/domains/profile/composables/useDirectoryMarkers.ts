import { computed, type Ref } from 'vue'
import { selectStudentService } from '@/domains/profile/composables/useStudentResultCard'
import { formatServiceAmount } from '@/domains/services/formatServiceAmount'
import type { IStudentResultDto } from '@/domains/profile/models/dtos/studentDirectory.dto'
import type { IDirectoryMarker } from '@/domains/profile/models/types/directoryMap.types'

export function useDirectoryMarkers(students: Ref<IStudentResultDto[]>, query: Ref<string>) {
  const markers = computed(() => {
    const groups = new Map<string, IDirectoryMarker>()
    for (const student of students.value) {
      if (!student.cityCenter) continue
      const { longitude, latitude } = student.cityCenter
      const key = longitude + ',' + latitude
      const group = groups.get(key)
      if (group) {
        group.students.push(student)
        group.label = group.students.length + ' étudiants'
        continue
      }
      const service = selectStudentService(student.services, query.value)
      if (!service) continue
      const amount = formatServiceAmount(service.priceCents, service.pricingType)
      groups.set(key, {
        point: [longitude, latitude],
        city: student.publicIdentity.city,
        students: [student],
        label: service.pricingType === 'FIXED' ? amount + ' au forfait' : amount,
      })
    }
    return [...groups.values()]
  })
  const points = computed(() => markers.value.map((group) => group.point))
  const placedCount = computed(() =>
    markers.value.reduce((sum, group) => sum + group.students.length, 0),
  )
  return { markers, points, placedCount }
}
