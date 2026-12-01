import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, expect, it } from 'vitest'
import meta from '@/domains/availability/components/stories/AvailabilityWeekStrip.stories'

enableAutoUnmount(afterEach)

it('selects the day the student taps and marks the days with slots', async () => {
  const wrapper = mount(meta.render({ ...meta.args }), { attachTo: document.body })
  const day = (label: string) =>
    wrapper.findAll('button').find((button) => button.attributes('aria-label') === label)!

  expect(
    day('mercredi 2 décembre, aujourd’hui, avec des créneaux').attributes('aria-pressed'),
  ).toBe('true')
  await day('vendredi 4 décembre').trigger('click')
  await flushPromises()

  expect(day('vendredi 4 décembre').attributes('aria-pressed')).toBe('true')
  expect(day('mardi 1 décembre, avec des créneaux').attributes('aria-pressed')).toBe('false')
})
