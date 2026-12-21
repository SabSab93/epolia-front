import { mount } from '@vue/test-utils'
import { computed, ref } from 'vue'
import { expect, it } from 'vitest'
import DirectoryMarkers from '@/domains/profile/components/DirectoryMarkers.vue'
import { useDirectoryMarkers } from '@/domains/profile/composables/useDirectoryMarkers'
import type { IStudentResultDto } from '@/domains/profile/models/dtos/studentDirectory.dto'

function student(userId: string, city = 'Grenoble', longitude = 5.71): IStudentResultDto {
  return {
    userId,
    publicIdentity: { firstName: 'Léa', lastNameInitial: 'D', city, travelRadiusKm: 10 },
    cityCenter: { longitude, latitude: 45.18 },
    services: [
      { id: 'a', label: 'Montage vidéo', pricingType: 'HOURLY', priceCents: 1650 },
      { id: 'b', label: 'Vidéo', pricingType: 'FIXED', priceCents: 3400 },
    ],
  }
}

it('groups identical centres and keeps unmapped students in the list only', async () => {
  const people = ref([
    student('1'),
    student('2', 'Meylan', 5.78),
    { ...student('3'), cityCenter: undefined },
  ])
  const { markers, points, placedCount } = useDirectoryMarkers(
    computed(() => people.value),
    ref('video'),
  )
  expect(markers.value[0]?.label.replace(/\s/g, ' ')).toBe('34 € au forfait')
  people.value.push(student('4'))
  expect(points.value).toEqual([
    [5.71, 45.18],
    [5.78, 45.18],
  ])
  expect(placedCount.value).toBe(3)
  const wrapper = mount(DirectoryMarkers, {
    props: {
      markers: markers.value,
      selectedId: '4',
      project: ([longitude]) => [longitude === 5.71 ? 104 : 267, 100],
    },
  })
  const buttons = wrapper.findAll('button')
  expect(buttons).toHaveLength(2)
  expect(buttons[0]!.attributes('aria-label')).toBe('Grenoble, 2 étudiants')
  expect(buttons[0]!.attributes('aria-pressed')).toBe('true')
  await buttons[0]!.trigger('click')
  expect(wrapper.emitted('select')?.[0]?.[0]).toEqual(markers.value[0])
  await wrapper.setProps({ project: () => [125, 102] })
  expect(wrapper.findAll('button')).toHaveLength(1)
  await wrapper.get('[aria-label="Zoomer sur 3 étudiants"]').trigger('click')
  expect(wrapper.emitted('zoom')?.[0]?.[0]).toEqual(points.value)
  await wrapper.setProps({ project: () => null })
  expect(wrapper.find('button').exists()).toBe(false)
})
