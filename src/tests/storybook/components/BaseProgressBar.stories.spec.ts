import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, expect, it } from 'vitest'
import BaseProgressBar from '@/shared/components/BaseProgressBar.vue'
import meta, {
  Composition,
  Empty,
  Full,
  OutOfRange,
} from '@/shared/components/stories/BaseProgressBar.stories'

enableAutoUnmount(afterEach)

const fill = (wrapper: ReturnType<typeof mount>) =>
  wrapper.get('.base-progress-bar-fill').attributes('style')

it('follows the value from Controls', async () => {
  const wrapper = mount(BaseProgressBar, { props: { ...meta.args } })
  expect(fill(wrapper)).toContain('inline-size: 50%')
  await wrapper.setProps({ value: 75 })
  expect(fill(wrapper)).toContain('inline-size: 75%')
})

it('covers an empty, a full and an out of range bar', () => {
  const bar = (args: { value?: number } | undefined) =>
    fill(mount(BaseProgressBar, { props: { ...meta.args, ...args } }))
  expect(bar(Empty.args)).toContain('inline-size: 0%')
  expect(bar(Full.args)).toContain('inline-size: 100%')
  expect(OutOfRange.args!.value).toBeGreaterThan(100)
  expect(bar(OutOfRange.args)).toContain('inline-size: 100%')
})

it('shows the value as text next to the bar in the composition', () => {
  const args = { ...meta.args, ...Composition.args }
  const wrapper = mount(Composition.render!(args, {} as never))
  expect(wrapper.text()).toContain('Progression : 40 %')
  expect(fill(wrapper)).toContain('inline-size: 40%')
})
