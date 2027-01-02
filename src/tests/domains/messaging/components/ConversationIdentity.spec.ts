import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import ConversationIdentity from '@/domains/messaging/components/ConversationIdentity.vue'
import BaseAvatar from '@/shared/components/BaseAvatar.vue'

it('uses a single grapheme and hides the decorative avatar from assistive technology', () => {
  const view = mount(ConversationIdentity, { props: { firstName: 'e\u0301loïse', heading: true } })
  expect(view.get('.base-avatar').text().normalize()).toBe('É')
  expect(view.get('.base-avatar-portrait').attributes('aria-hidden')).toBe('true')
  expect(view.get('h1').text()).toBe('e\u0301loïse')
})

it('removes the portrait and initial together if the name is no longer available', async () => {
  const view = mount(ConversationIdentity, {
    props: { firstName: 'Rose', photoSrc: '/portrait.webp' },
  })
  expect(view.getComponent(BaseAvatar).props('src')).toBe('/portrait.webp')
  await view.setProps({ firstName: null })
  expect(view.getComponent(BaseAvatar).props('src')).toBe('')
  expect(view.get('.base-avatar').text()).toBe('?')
  expect(view.text()).not.toContain('Rose')
  expect(view.find('img').exists()).toBe(false)
})
