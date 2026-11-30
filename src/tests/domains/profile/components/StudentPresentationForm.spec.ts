import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  loadStudentPresentation,
  saveStudentPresentation,
} from '@/domains/profile/api/studentPresentationApi'
import StudentPresentationForm from '@/domains/profile/components/StudentPresentationForm.vue'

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

async function mountForm() {
  const wrapper = mount(StudentPresentationForm)
  await flushPromises()
  return wrapper
}

it('prefills the saved title and description', async () => {
  load.mockResolvedValue({ title: 'Aide informatique', description: 'Patiente et claire.' })
  const wrapper = await mountForm()

  expect(wrapper.get('input').element.value).toBe('Aide informatique')
  expect(wrapper.get('textarea').element.value).toBe('Patiente et claire.')
  expect(wrapper.get('input').attributes('maxlength')).toBe('100')
  expect(wrapper.get('textarea').attributes('maxlength')).toBe('2000')
  expect(wrapper.get('[data-testid="character-count"]').text()).toBe('19 / 2000')
})

it('saves the presentation and confirms it until the next edit', async () => {
  load.mockResolvedValue({ title: null, description: null })
  save.mockResolvedValue({ title: 'Aide informatique', description: null })
  const wrapper = await mountForm()

  await wrapper.get('input').setValue('  Aide informatique ')
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(save).toHaveBeenCalledWith(
    { title: '  Aide informatique ', description: '' },
    expect.any(AbortSignal),
  )
  expect(wrapper.get('input').element.value).toBe('Aide informatique')
  expect(wrapper.text()).toContain('Votre présentation est enregistrée.')

  await wrapper.get('textarea').setValue('Bonjour')
  expect(wrapper.text()).not.toContain('Votre présentation est enregistrée.')
})

it('does not save without a title', async () => {
  load.mockResolvedValue({ title: null, description: 'Bonjour' })
  const wrapper = await mountForm()

  await wrapper.get('input').setValue('   ')
  await wrapper.get('form').trigger('submit')

  expect(save).not.toHaveBeenCalled()
  expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
})

it('keeps the input and explains when saving fails', async () => {
  load.mockResolvedValue({ title: 'Aide informatique', description: null })
  save.mockRejectedValue(new Error('network'))
  const wrapper = await mountForm()

  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(wrapper.text()).toContain('Votre présentation n’a pas pu être enregistrée.')
  expect(wrapper.get('input').element.value).toBe('Aide informatique')

  await wrapper.get('textarea').setValue('Bonjour')
  expect(wrapper.text()).not.toContain('Votre présentation n’a pas pu être enregistrée.')
})

it('offers to retry when loading fails', async () => {
  load.mockRejectedValueOnce(new Error('network'))
  load.mockResolvedValueOnce({ title: 'Aide informatique', description: null })
  const wrapper = await mountForm()

  expect(wrapper.text()).toContain('Impossible de charger votre présentation.')
  await wrapper.get('button').trigger('click')
  await flushPromises()

  expect(wrapper.get('input').element.value).toBe('Aide informatique')
})
