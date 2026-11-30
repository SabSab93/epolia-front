import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, expect, it } from 'vitest'
import ServiceSpecialties from '@/domains/services/components/ServiceSpecialties.vue'

enableAutoUnmount(afterEach)

const props = {
  domainId: 'catalogue:Web et projets numériques personnels',
  domainLabel: 'Sites web et publication en ligne',
  services: [],
  selectedIds: [],
  recommendedIds: [],
}

it('keeps the specialty request disabled by default', () => {
  const wrapper = mount(ServiceSpecialties, { props })

  expect(wrapper.get<HTMLButtonElement>('button').element.disabled).toBe(true)
})

it('explains under the request that it does not allow offering the service yet', () => {
  const wrapper = mount(ServiceSpecialties, { props })
  const notice = wrapper.get('[id$="request-notice"]')
  expect(notice.text()).toBe(
    'Une demande ne vous autorise pas à proposer cette prestation : elle est étudiée par l’équipe Epolia.',
  )
  expect(wrapper.get('button').attributes('aria-describedby')).toBe(notice.attributes('id'))
})
