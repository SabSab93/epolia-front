import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import meta from '@/shared/components/stories/BaseInput.stories'
import * as stories from '@/shared/components/stories/BaseInput.stories'

enableAutoUnmount(afterEach)

type StoryArgs = Parameters<typeof meta.render>[0]

function renderStory(storyArgs: Partial<StoryArgs> = {}) {
  return mount(meta.render({ ...meta.args, ...storyArgs } as StoryArgs), {
    attachTo: document.body,
  })
}

describe('BaseInput stories', () => {
  it('shows the character counter in the counter story', async () => {
    const args = stories.TextareaWithCounter.args ?? {}
    const wrapper = renderStory(args)
    const textarea = wrapper.get('textarea')
    const counter = wrapper.get('[data-testid="character-count"]')
    const initialLength = args.modelValue?.length ?? 0

    expect(textarea.attributes('maxlength')).toBe('350')
    expect(counter.text()).toBe(`${initialLength} / 350`)
    expect(wrapper.text()).toContain('350 caractères maximum.')
    expect(textarea.attributes('aria-describedby')).toMatch(/-help .+-limit$/)

    await textarea.setValue('Bonjour')
    expect(counter.text()).toBe('7 / 350')
  })

  it('renders a native time field in the time story', () => {
    const wrapper = renderStory({ ...stories.Time.args, modelValue: '09:00' })
    const input = wrapper.get('input')
    expect(input.element.type).toBe('time')
    expect(input.element.value).toBe('09:00')
    expect(wrapper.get('label').text()).toContain('De')
  })

  it('shows no counter in the plain textarea story', () => {
    const wrapper = renderStory(stories.Textarea.args)

    expect(wrapper.find('textarea').exists()).toBe(true)
    expect(wrapper.find('[data-testid="character-count"]').exists()).toBe(false)
  })
})
