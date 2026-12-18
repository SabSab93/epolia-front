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

it('shows only the first service and its rate by default, with the public travel radius', () => {
  const wrapper = mount(StudentResultCard, { props: { student } })
  expect(wrapper.get('h2').text()).toBe('Léa D.')
  expect(wrapper.text()).toContain('LD')
  expect(wrapper.text()).toContain('Grenoble · Se déplace jusqu’à 10\u00a0km')
  expect(wrapper.find('.base-avatar img').exists()).toBe(false)
  expect(wrapper.text()).toContain('Dépannage')
  expect(wrapper.text()).toContain('18,50\u00a0€')
  expect(wrapper.text()).toContain('/h')
  expect(wrapper.text()).not.toContain('Création de logo')
  expect(wrapper.text()).not.toContain('40')
})

it('prefers exact matches, then prefixes, then the first match in API order', async () => {
  const services = ['Atelier de création', 'Création de logo', 'Création de site', 'Création'].map(
    (label, index) => ({
      id: String(index),
      label,
      pricingType: 'FIXED' as const,
      priceCents: 1000 + index * 100,
    }),
  )
  const wrapper = mount(StudentResultCard, {
    props: { student: { ...student, services }, query: 'CREATION' },
  })
  expect(wrapper.text()).toContain('13\u00a0€')
  expect(wrapper.text()).toContain('au forfait')
  expect(wrapper.text()).not.toContain('/ heure')
  expect(wrapper.text()).not.toContain('Création de logo')
  await wrapper.setProps({ query: '  créATION    d ' })
  expect(wrapper.text()).toContain('Création de logo')
  expect(wrapper.text()).toContain('11\u00a0€')
  expect(wrapper.text()).not.toContain('Création de site')
  await wrapper.setProps({ query: 'tion' })
  expect(wrapper.text()).toContain('Atelier de création')
  expect(wrapper.text()).toContain('10\u00a0€')
})

it('updates initials, service and price together when replacing a result', async () => {
  const wrapper = mount(StudentResultCard, { props: { student } })
  await wrapper.setProps({
    student: {
      ...student,
      publicIdentity: { ...student.publicIdentity, firstName: 'Camille' },
      services: student.services.slice(1),
    },
  })
  expect(wrapper.text()).toContain('CD')
  expect(wrapper.text()).toContain('Création de logo')
  expect(wrapper.text()).toContain('40\u00a0€')
  expect(wrapper.text()).not.toContain('Dépannage')
})
