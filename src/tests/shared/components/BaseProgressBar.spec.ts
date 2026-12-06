import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import BaseProgressBar from '@/shared/components/BaseProgressBar.vue'

const fill = (value: number) =>
  mount(BaseProgressBar, { props: { value } }).get('.base-progress-bar-fill').attributes('style')

describe('BaseProgressBar', () => {
  it('fills the bar up to the given value', () => {
    expect(fill(88)).toContain('inline-size: 88%')
  })

  it('brings out of range values back between 0 and 100', () => {
    expect(fill(-10)).toContain('inline-size: 0%')
    expect(fill(140)).toContain('inline-size: 100%')
    expect(fill(Number.NaN)).toContain('inline-size: 0%')
    expect(fill(Number.POSITIVE_INFINITY)).toContain('inline-size: 100%')
  })

  it('is hidden from assistive technologies', () => {
    const wrapper = mount(BaseProgressBar, { props: { value: 50 } })
    expect(wrapper.attributes('aria-hidden')).toBe('true')
  })
})
