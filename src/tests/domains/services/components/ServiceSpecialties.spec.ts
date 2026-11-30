import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, expect, it } from 'vitest'
import ServiceSpecialties from '@/domains/services/components/ServiceSpecialties.vue'

enableAutoUnmount(afterEach)

it('keeps the specialty request disabled by default', () => {
  const wrapper = mount(ServiceSpecialties, {
    props: {
      domainId: 'catalogue:Web et projets numériques personnels',
      domainLabel: 'Sites web et publication en ligne',
      services: [],
      selectedIds: [],
      recommendedIds: [],
    },
  })

  expect(wrapper.get<HTMLButtonElement>('button').element.disabled).toBe(true)
})
