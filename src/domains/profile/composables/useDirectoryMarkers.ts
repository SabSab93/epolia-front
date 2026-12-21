import { computed, type Ref } from 'vue'
import { selectStudentService } from '@/domains/profile/composables/useStudentResultCard'
import { formatServiceAmount } from '@/domains/services/formatServiceAmount'
import type { IStudentResultDto } from '@/domains/profile/models/dtos/studentDirectory.dto'
import type {
  IDirectoryMarker,
  MapPointTypes,
} from '@/domains/profile/models/types/directoryMap.types'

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

// A crowded pin zooms into the towns. Only a single town can open a preview.
export function projectMarkers(
  markers: IDirectoryMarker[],
  project: (point: MapPointTypes) => number[] | null,
  selectedId?: string,
  highlightedId?: string,
) {
  const pins: Array<{
    marker: IDirectoryMarker
    x: number
    y: number
    points: MapPointTypes[]
    selected: boolean
    highlighted: boolean
    count: number
  }> = []
  for (const marker of markers) {
    const position = project(marker.point)
    if (!position) continue
    const [x, y] = position
    const highlighted = marker.students.some((student) => student.userId === highlightedId)
    const selected = marker.students.some((student) => student.userId === selectedId)
    const neighbour = pins.find((pin) => Math.abs(pin.x - x) < 105 && Math.abs(pin.y - y) < 48)
    if (neighbour) {
      neighbour.points.push(marker.point)
      neighbour.count += marker.students.length
      neighbour.highlighted ||= highlighted
    } else {
      pins.push({
        marker,
        x,
        y,
        points: [marker.point],
        selected,
        highlighted,
        count: marker.students.length,
      })
    }
  }
  return pins
}
