import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import StudentResultCard from '@/domains/profile/components/StudentResultCard.vue'
import type { IStudentResultDto } from '@/domains/profile/models/dtos/studentDirectory.dto'

const student: IStudentResultDto = {
  userId: 'student-id',
  publicIdentity: {
    firstName: 'Léa',
    lastNameInitial: 'D',
    city: 'Grenoble',
    travelRadiusKm: 10,
  },
  services: [
    { id: 'one', label: 'Dépannage', pricingType: 'HOURLY', priceCents: 1850 },
    { id: 'two', label: 'Création de logo', pricingType: 'FIXED', priceCents: 4000 },
  ],
}

it('groups prices under the published identity without suggesting a distance to the viewer', () => {
  const wrapper = mount(StudentResultCard, { props: { student } })
  expect(wrapper.get('h2').text()).toBe('Léa D.')
  expect(wrapper.text()).toContain('LD')
  expect(wrapper.text()).toContain('Grenoble · Se déplace jusqu’à 10\u00a0km')
  expect(wrapper.find('img').exists()).toBe(false)
  const prices = wrapper.findAll('li').map((item) => item.text().replace(/\s+/g, ' '))
  expect(prices).toEqual(['Dépannage18,50 €/h', 'Création de logo40 € au forfait'])
})

it('updates the initials when replacing a result and removes stale services', async () => {
  const wrapper = mount(StudentResultCard, { props: { student } })
  await wrapper.setProps({
    student: {
      ...student,
      publicIdentity: { ...student.publicIdentity, firstName: 'Camille' },
      services: student.services.slice(0, 1),
    },
  })
  expect(wrapper.text()).toContain('CD')
  expect(wrapper.text()).not.toContain('Création de logo')
})
