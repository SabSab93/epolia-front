import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, expect, it } from 'vitest'
import ServiceSpecialties from '@/domains/services/components/ServiceSpecialties.vue'
import meta, {
  DemandeDeSpecialite,
} from '@/domains/services/components/stories/ServiceSpecialties.stories'

enableAutoUnmount(afterEach)

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')

it('keeps the specialty request disabled by default', () => {
  const wrapper = mount(ServiceSpecialties, { props: meta.args })
  expect(wrapper.get<HTMLButtonElement>('button').element.disabled).toBe(true)
})

it('opens the request for the chosen domain and keeps the selection on cancel', async () => {
  const wrapper = mount(DemandeDeSpecialite.render(), { attachTo: document.body })
  const webServiceSelector = 'input[aria-label="Migration d’un site entre hébergeurs"]'
  const [webButton, organisationButton] = wrapper.findAll<HTMLButtonElement>(
    'button[aria-haspopup="dialog"]',
  )
  expect(wrapper.get<HTMLInputElement>(webServiceSelector).element.checked).toBe(true)

  await organisationButton!.trigger('click')
  await flushPromises()
  expect(dialog()?.textContent).toContain('Organisation et événements privés')
  const name = dialog()!.querySelector<HTMLInputElement>('input')!
  const description = dialog()!.querySelector<HTMLTextAreaElement>('textarea')!
  name.value = 'Créer des invitations'
  name.dispatchEvent(new Event('input', { bubbles: true }))
  description.value = 'Aider à préparer les invitations pour une fête familiale.'
  description.dispatchEvent(new Event('input', { bubbles: true }))
  const cancel = Array.from(dialog()!.querySelectorAll<HTMLButtonElement>('button')).find(
    (button) => button.textContent?.trim() === 'Annuler',
  )!
  cancel.click()
  await flushPromises()
  expect(dialog()).toBeNull()
  expect(document.activeElement).toBe(organisationButton!.element)
  expect(wrapper.get<HTMLInputElement>(webServiceSelector).element.checked).toBe(true)

  await webButton!.trigger('click')
  await flushPromises()
  expect(dialog()?.textContent).toContain('Web et projets numériques personnels')
  expect(dialog()!.querySelector('input')!.value).toBe('')
  expect(dialog()!.querySelector('textarea')!.value).toBe('')
})
