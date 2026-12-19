import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import BaseToggleChoice from '@/shared/components/BaseToggleChoice.vue'

const props = {
  label: 'Type de tarif',
  options: [
    { value: 'HOURLY', label: 'À l’heure' },
    { value: 'FIXED', label: 'Forfait' },
  ] as const,
  modelValue: 'HOURLY',
}

it('keeps the existing pricing control at its default size', () => {
  const wrapper = mount(BaseToggleChoice, { props })
  expect(wrapper.get('[role="radiogroup"]').attributes('data-size')).toBe('default')
  expect(wrapper.get('[role="radiogroup"]').classes()).toContain('rounded-epolia')
  expect(wrapper.get('[role="radio"]').classes()).toContain('text-epolia-body-small')
})

it('preserves selection, accessible names and disabled states in the compact control', async () => {
  const wrapper = mount(BaseToggleChoice, { props: { ...props, size: 'xs' } })
  expect(wrapper.get('[role="radiogroup"]').attributes('aria-label')).toBe(props.label)
  expect(wrapper.get('[aria-checked="true"]').text()).toBe('À l’heure')
  const other = wrapper.get('[aria-checked="false"]')
  expect(other.classes()).toContain('rounded-full')
  await other.trigger('click')
  expect(wrapper.emitted('update:modelValue')).toEqual([['FIXED']])
  await wrapper.setProps({ modelValue: 'FIXED', disabled: true })
  expect(wrapper.get('[aria-checked="true"]').text()).toBe('Forfait')
  expect(wrapper.findAll('[role="radio"]:disabled')).toHaveLength(2)
})
