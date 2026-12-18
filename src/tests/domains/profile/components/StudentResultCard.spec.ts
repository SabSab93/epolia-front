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
  expect(wrapper.text()).toContain('Grenoble (10\u00a0km)')
  expect(wrapper.text()).not.toContain('Se déplace')
  expect(wrapper.text()).toContain('Avis ND')
  expect(wrapper.text()).toContain('Formation non renseignée')
  expect(wrapper.text()).toContain('Disponibilité à confirmer')
  expect(wrapper.text()).not.toContain('—')
  expect(wrapper.find('.base-avatar-badge').exists()).toBe(false)
  expect(wrapper.text()).not.toContain('·')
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
  expect(wrapper.text()).not.toContain('/h')
  expect(wrapper.text()).not.toContain('Création de logo')
  await wrapper.setProps({ query: '  créATION    d ' })
  expect(wrapper.text()).toContain('Création de logo')
  expect(wrapper.text()).toContain('11\u00a0€')
  expect(wrapper.text()).not.toContain('Création de site')
  await wrapper.setProps({ query: 'tion' })
  expect(wrapper.text()).toContain('Atelier de création')
  expect(wrapper.text()).toContain('10\u00a0€')
})

it('lists at most two services sharing the selected rate and unit, with the best match first', async () => {
  const services = ['Cours de vidéo', 'Vidéo', 'Montage vidéo'].map((label, index) => ({
    id: String(index),
    label,
    priceCents: 2000,
    pricingType: 'HOURLY' as const,
  }))
  const wrapper = mount(StudentResultCard, {
    props: { student: { ...student, services }, query: 'video' },
  })
  expect(wrapper.findAll('.base-tag').map((tag) => tag.text())).toEqual(['Vidéo', 'Cours de vidéo'])
  expect(wrapper.text().match(/20\u00a0€/g)).toHaveLength(1)
  await wrapper.setProps({ query: '' })
  expect(wrapper.findAll('.base-tag').map((tag) => tag.text())).toEqual(['Cours de vidéo', 'Vidéo'])
})

it('does not group hourly and fixed services with the same amount', () => {
  const services = student.services.map((item) => ({ ...item, priceCents: 2000 }))
  const wrapper = mount(StudentResultCard, { props: { student: { ...student, services } } })
  expect(wrapper.findAll('.base-tag')).toHaveLength(1)
  expect(wrapper.text()).not.toContain('Création de logo')
})

it('replaces placeholders only when the corresponding details are supplied', () => {
  const wrapper = mount(StudentResultCard, {
    props: {
      student: {
        ...student,
        verified: true,
        reviews: { average: 4.9, count: 32 },
        education: 'Licence LEA',
        availability: 'Disponible le week-end',
      },
    },
  })
  expect(wrapper.get('.base-avatar-badge').attributes('aria-label')).toBe('Statut étudiant vérifié')
  expect(wrapper.text()).toContain('4,9')
  expect(wrapper.text()).toContain('(32 avis)')
  expect(wrapper.text()).toContain('Licence LEA')
  expect(wrapper.text()).toContain('Disponible le week-end')
  expect(wrapper.text()).not.toContain('Avis ND')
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
