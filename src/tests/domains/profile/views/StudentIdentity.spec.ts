import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  loadStudentPresentation,
  saveStudentPresentation,
} from '@/domains/profile/api/studentPresentationApi'
import StudentIdentity from '@/domains/profile/views/StudentIdentity.vue'

vi.mock('@/domains/profile/api/studentPresentationApi', () => ({
  loadStudentPresentation: vi.fn(),
  saveStudentPresentation: vi.fn(),
}))
enableAutoUnmount(afterEach)

const load = vi.mocked(loadStudentPresentation)
const save = vi.mocked(saveStudentPresentation)

beforeEach(() => {
  load.mockReset()
  save.mockReset()
})

async function mountStep() {
  const wrapper = mount(StudentIdentity)
  await flushPromises()
  return wrapper
}

it('prefills the saved presentation with the Figma limit and advice', async () => {
  load.mockResolvedValue({ description: 'Patiente et claire.' })
  const wrapper = await mountStep()

  expect(wrapper.get('textarea').element.value).toBe('Patiente et claire.')
  expect(wrapper.get('textarea').attributes('maxlength')).toBe('350')
  expect(wrapper.get('[data-testid="character-count"]').text()).toBe('19 / 350')
  expect(wrapper.text()).toContain('Citez votre formation et votre façon de travailler')
  expect(wrapper.emitted('restored')).toEqual([[true]])
})

it('saves the presentation and continues to the next step', async () => {
  load.mockResolvedValue({ description: null })
  save.mockResolvedValue({ description: 'Bonjour' })
  const wrapper = await mountStep()
  expect(wrapper.emitted('restored')).toEqual([[false]])

  await wrapper.get('textarea').setValue('Bonjour')
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(save).toHaveBeenCalledWith('Bonjour', expect.any(AbortSignal))
  expect(wrapper.emitted('saved')).toHaveLength(1)
})

it('keeps the input and stays on the step when saving fails', async () => {
  load.mockResolvedValue({ description: 'Bonjour' })
  save.mockRejectedValue(new Error('network'))
  const wrapper = await mountStep()

  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(wrapper.text()).toContain('Votre présentation n’a pas pu être enregistrée.')
  expect(wrapper.get('textarea').element.value).toBe('Bonjour')
  expect(wrapper.emitted('saved')).toBeUndefined()

  await wrapper.get('textarea').setValue('Bonjour !')
  expect(wrapper.text()).not.toContain('Votre présentation n’a pas pu être enregistrée.')
})

it('offers to retry when loading fails', async () => {
  load.mockRejectedValueOnce(new Error('network'))
  load.mockResolvedValueOnce({ description: 'Bonjour' })
  const wrapper = await mountStep()

  expect(wrapper.text()).toContain('Impossible de charger votre présentation.')
  await wrapper.get('button').trigger('click')
  await flushPromises()

  expect(wrapper.get('textarea').element.value).toBe('Bonjour')
})
