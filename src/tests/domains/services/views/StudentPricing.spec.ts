import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import {
  createAvailability,
  loadAvailabilities,
  loadFilledWeeks,
} from '@/domains/availability/api/studentAvailabilitiesApi'
import type { IStudentAvailabilityDto } from '@/domains/availability/models/dtos/studentAvailability.dto'
import StudentPricing from '@/domains/services/views/StudentPricing.vue'
import type { IServicePriceDto } from '@/domains/services/models/dtos/servicePricing.dto'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseChoiceButtons from '@/shared/components/BaseChoiceButtons.vue'
import BaseToggleChoice from '@/shared/components/BaseToggleChoice.vue'

vi.mock('@/domains/availability/api/studentAvailabilitiesApi')

enableAutoUnmount(afterEach)
afterEach(() => {
  vi.useRealTimers()
})
beforeEach(() => {
  vi.mocked(createAvailability).mockReset()
  vi.mocked(loadAvailabilities).mockResolvedValue([])
  vi.mocked(loadFilledWeeks).mockResolvedValue(1)
})

const photo: IServicePriceDto = {
  id: 'hors-cesu-192',
  label: 'Cours de retouche photo',
  domainId: 'catalogue:Loisirs',
  domainLabel: 'Loisirs',
  eligible: true,
  pricingType: null,
  priceCents: null,
  guides: [
    {
      pricingType: 'HOURLY',
      baseCents: 3000,
      minCents: 2400,
      maxCents: 2700,
      area: 'Grenoble et métropole',
      qualification: 'Échantillon de 3 offres',
      details: null,
    },
  ],
}
const makeup: IServicePriceDto = {
  ...photo,
  id: 'hors-cesu-110',
  label: 'Cours d’auto-maquillage',
  guides: [
    {
      pricingType: 'FIXED',
      baseCents: 6800,
      minCents: 5500,
      maxCents: 6100,
      area: 'Grenoble et métropole',
      qualification: 'Échantillon de 3 offres',
      details: null,
    },
    photo.guides[0]!,
  ],
}
const poster: IServicePriceDto = {
  ...photo,
  id: 'hors-cesu-159',
  label: 'Conception d’une affiche pour une fête privée',
  guides: [
    {
      pricingType: 'FIXED',
      baseCents: 12000,
      ceilingCents: 4000,
      minCents: 3600,
      maxCents: 4000,
      area: 'Lyon et métropole',
      qualification: 'Estimation',
      details: 'Affiche événementielle en option.',
    },
  ],
}
const missing = { ...photo, id: 'hors-cesu-200', label: 'Autre prestation', guides: [] }
const hourlyButton = 'input[type="radio"][value="HOURLY"]'
const fixedButton = 'input[type="radio"][value="FIXED"]'
const hourlyToggle = 'button[role="radio"][value="HOURLY"]'
const fixedToggle = 'button[role="radio"][value="FIXED"]'

async function setupPricing() {
  const pinia = createPinia()
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', name: 'student-pricing', component: StudentPricing }],
  })
  const fetch = vi.spyOn(useAuthStore(pinia), 'authenticatedFetch')
  await router.push('/')
  const open = () =>
    mount(RouterView, { attachTo: document.body, global: { plugins: [pinia, router] } })
  return { fetch, open }
}

it('saves hourly and fixed rates in cents and restores them on a later visit', async () => {
  const { fetch, open } = await setupPricing()
  const firstService = { ...photo, guides: [...photo.guides, makeup.guides[0]!] }
  const saved = [
    { ...firstService, pricingType: 'HOURLY', priceCents: 2550 },
    { ...makeup, pricingType: 'FIXED', priceCents: 5500 },
    { ...poster, pricingType: 'FIXED', priceCents: 4000 },
    missing,
  ]
  fetch
    .mockResolvedValueOnce(Response.json([firstService, makeup, poster, missing]))
    .mockResolvedValueOnce(Response.json(saved))
    .mockResolvedValueOnce(Response.json(saved))
  const wrapper = open()
  await flushPromises()
  expect(wrapper.get('[aria-labelledby="availability-title"]').text()).toContain(
    'Ajoutez au moins un créneau d’ici le',
  )
  expect(wrapper.get('#pricing-list-title').text()).toBe('Votre tarif par prestation')
  expect(wrapper.text()).toContain('Aucun tarif ne peut être défini')
  expect(wrapper.text()).not.toMatch(/Détail du repère|Base de référence|Tarif conseillé/)
  const example = () => wrapper.find('[aria-labelledby="pricing-example-title"]')
  expect(example().exists()).toBe(false)
  const firstRow = wrapper.findAll('li').find((row) => row.text().includes(photo.label))!
  const firstInput = wrapper.get('#price-hors-cesu-192')
  await firstRow.get(fixedToggle).trigger('click')
  await firstInput.setValue('55,55')
  expect(example().get('p').text()).toBe('Exemple ' + photo.label)
  expect(example().text()).toContain('Taux de 10 % à valider')
  expect(
    example()
      .findAll('dt')
      .map((cell) => cell.text()),
  ).toEqual(['Prix affiché au client', 'Commission Epolia (10 %)', 'Vous recevez'])
  expect(
    example()
      .findAll('dd')
      .map((cell) => cell.text().replace(/\s+/g, ' ')),
  ).toEqual(['55,55 €', '− 5,56 €', '49,99 €'])
  await firstRow.get(hourlyToggle).trigger('click')
  expect(example().exists()).toBe(false)
  const posterInput = wrapper.get('#price-hors-cesu-159')
  const posterHelp = posterInput.attributes('aria-describedby')
  const posterHint = wrapper.get(`[id="${posterHelp}"]`)
  expect(posterHint.attributes('role')).toBe('status')
  expect(posterHint.text()).toMatch(/Montant autorisé : 36\s€ à 40\s€/)
  const posterRow = wrapper.findAll('li').find((row) => row.text().includes(poster.label))!
  expect(posterRow.findComponent(BaseToggleChoice).exists()).toBe(false)
  expect(posterRow.getComponent(BaseChoiceButtons).props('legend')).toBe(
    'Type de tarif — ' + poster.label,
  )
  expect(posterRow.get('fieldset').classes()).toContain('[&>legend]:sr-only')
  expect(posterRow.get<HTMLInputElement>(hourlyButton).element.disabled).toBe(true)
  expect(posterRow.get<HTMLInputElement>(fixedButton).element.checked).toBe(true)
  expect(posterRow.get(fixedButton + ' + span').classes()).toContain(
    'peer-checked:bg-epolia-primary',
  )
  expect(posterRow.get('fieldset').attributes('aria-describedby')).toBe('price-hors-cesu-159-mode')
  expect(posterRow.get('#price-hors-cesu-159-mode').text()).toBe('Au forfait uniquement.')
  expect(wrapper.findAll('input[inputmode="decimal"]')).toHaveLength(3)
  const makeupRow = wrapper.findAll('li').find((row) => row.text().includes(makeup.label))!
  expect(makeupRow.getComponent(BaseToggleChoice).props('label')).toBe(
    'Type de tarif — ' + makeup.label,
  )
  expect(makeupRow.text()).not.toContain('uniquement')
  const makeupFixed = makeupRow.get<HTMLButtonElement>(fixedToggle)
  const makeupHourly = makeupRow.get<HTMLButtonElement>(hourlyToggle)
  makeupFixed.element.focus()
  await makeupFixed.trigger('keydown', { key: 'ArrowLeft' })
  await vi.waitFor(() => expect(makeupHourly.attributes('aria-checked')).toBe('true'))
  await makeupHourly.trigger('keyup', { key: 'ArrowLeft' })
  expect(document.activeElement).toBe(makeupHourly.element)
  expect(makeupRow.text()).toMatch(/Montant autorisé : 24\s€ à 27\s€/)
  await makeupFixed.trigger('click')
  expect(makeupRow.text()).toMatch(/Montant autorisé : 55\s€ à 61\s€/)
  await posterInput.setValue('40,01')
  await posterInput.trigger('blur')
  await wrapper.get('form').trigger('submit')
  expect(posterInput.attributes('aria-invalid')).toBe('true')
  expect(wrapper.get(`[id="${posterHelp}"]`).element).toBe(posterHint.element)
  expect(posterHint.attributes('role')).toBe('status')
  expect(posterHint.text()).toMatch(/Saisissez un montant de 36\s€ à 40\s€/)
  expect(posterRow.get('#price-hors-cesu-159-mode').text()).toBe('Au forfait uniquement.')
  expect(fetch).toHaveBeenCalledTimes(1)
  await posterInput.setValue('40')
  expect(example().exists()).toBe(false)
  await firstInput.setValue('23,99')
  expect(example().exists()).toBe(false)
  await firstInput.trigger('blur')
  await wrapper.get('form').trigger('submit')
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(wrapper.text()).toContain('Saisissez un montant de')

  await firstInput.setValue('25,50')
  expect(
    example()
      .findAll('dd')
      .map((cell) => cell.text().replace(/\s+/g, ' ')),
  ).toEqual(['25,50 €/h', '− 2,55 €/h', '22,95 €/h'])
  await wrapper.get('#price-hors-cesu-110').setValue('55')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(fetch).toHaveBeenNthCalledWith(
    2,
    '/api/student-service-prices/me',
    expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({
        prices: [
          { id: photo.id, pricingType: 'HOURLY', priceCents: 2550 },
          { id: makeup.id, pricingType: 'FIXED', priceCents: 5500 },
          { id: poster.id, pricingType: 'FIXED', priceCents: 4000 },
        ],
      }),
    }),
  )
  expect(wrapper.text()).toContain('Vos tarifs ont été enregistrés.')
  wrapper.unmount()
  const reopened = open()
  await flushPromises()
  expect(reopened.get<HTMLInputElement>('#price-hors-cesu-192').element.value).toBe('25,5')
  expect(reopened.get<HTMLInputElement>('#price-hors-cesu-110').element.value).toBe('55')
  expect(reopened.get('[aria-labelledby="pricing-example-title"]').text()).toMatch(/22,95\s€\/h/)
})

it('restores the draft, requires every editable price for final save and preserves an unchanged former price', async () => {
  const { fetch, open } = await setupPricing()
  const previous = { ...photo, pricingType: 'HOURLY', priceCents: 3000 }
  const savedMakeup = { ...makeup, pricingType: 'FIXED', priceCents: 5500 }
  const savedPoster = { ...poster, pricingType: 'FIXED', priceCents: 4000 }
  const draftPrices = [previous, savedMakeup, poster, missing]
  fetch
    .mockResolvedValueOnce(Response.json([previous, makeup, poster, missing]))
    .mockResolvedValueOnce(Response.json(draftPrices))
    .mockResolvedValueOnce(Response.json(draftPrices))
    .mockResolvedValueOnce(Response.json([previous, savedMakeup, savedPoster, missing]))

  const wrapper = open()
  await flushPromises()
  const confirmation = wrapper.getComponent(BaseAlert)
  expect(confirmation.attributes('role')).toBe('status')
  expect(confirmation.text()).toBe('')
  const final = () => wrapper.get<HTMLButtonElement>('button[type="submit"]')
  const draft = () =>
    wrapper.findAll('button').find((button) => button.text() === 'Enregistrer et finir plus tard')!
  expect(wrapper.text()).not.toMatch(/Il reste \d+ tarifs? à compléter/)
  expect(final().element.disabled).toBe(true)
  expect(draft().element.disabled).toBe(true)

  const previousInput = wrapper.get('#price-hors-cesu-192')
  await wrapper.get('#price-hors-cesu-110').setValue('55')
  await previousInput.setValue('')
  await previousInput.trigger('blur')
  expect(wrapper.text()).toContain('Remplacez le tarif enregistré par un montant valide.')
  expect(draft().element.disabled).toBe(true)
  await previousInput.setValue('30')
  expect(draft().element.disabled).toBe(false)
  expect(final().element.disabled).toBe(true)
  await wrapper.get('form').trigger('submit')
  expect(fetch).toHaveBeenCalledTimes(1)

  await draft().trigger('click')
  await flushPromises()
  expect(fetch).toHaveBeenNthCalledWith(
    2,
    '/api/student-service-prices/me',
    expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ prices: [{ id: makeup.id, pricingType: 'FIXED', priceCents: 5500 }] }),
    }),
  )
  expect(wrapper.getComponent(BaseAlert).element).toBe(confirmation.element)
  expect(confirmation.attributes('role')).toBe('status')
  expect(confirmation.text()).toContain('Brouillon enregistré.')
  expect(wrapper.getComponent(StudentPricing).emitted('saved')).toBeUndefined()
  wrapper.unmount()

  const reopened = open()
  await flushPromises()
  expect(reopened.get<HTMLInputElement>('#price-hors-cesu-110').element.value).toBe('55')
  expect(reopened.text()).not.toMatch(/Il reste \d+ tarifs? à compléter/)
  expect(reopened.get<HTMLButtonElement>('button[type="submit"]').element.disabled).toBe(true)
  await reopened.get('#price-hors-cesu-159').setValue('40')
  expect(reopened.get<HTMLButtonElement>('button[type="submit"]').element.disabled).toBe(false)
  expect(reopened.text()).toContain('Enregistrer et finir plus tard')
  await reopened.get('form').trigger('submit')
  await flushPromises()

  expect(fetch).toHaveBeenNthCalledWith(
    4,
    '/api/student-service-prices/me',
    expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ prices: [{ id: poster.id, pricingType: 'FIXED', priceCents: 4000 }] }),
    }),
  )
  expect(reopened.text()).toContain('Vos tarifs ont été enregistrés.')
  expect(reopened.getComponent(StudentPricing).emitted('saved')).toHaveLength(1)
})

it('marks pricing complete when another tab has saved the remaining rate', async () => {
  const { fetch, open } = await setupPricing()
  const saved = [
    { ...photo, pricingType: 'HOURLY', priceCents: 2500 },
    { ...poster, pricingType: 'FIXED', priceCents: 4000 },
  ]
  fetch
    .mockResolvedValueOnce(Response.json([photo, poster]))
    .mockResolvedValueOnce(Response.json(saved))

  const wrapper = open()
  await flushPromises()
  await wrapper.get('#price-hors-cesu-192').setValue('25')
  const draft = wrapper
    .findAll('button')
    .find((button) => button.text() === 'Enregistrer et finir plus tard')!
  await draft.trigger('click')
  await flushPromises()

  const pricing = wrapper.getComponent(StudentPricing)
  expect(pricing.emitted('restored')).toEqual([[false], [true]])
  expect(pricing.emitted('saved')).toBeUndefined()
  expect(wrapper.get<HTMLInputElement>('#price-hors-cesu-159').element.value).toBe('40')
  expect(wrapper.getComponent(BaseAlert).text()).toContain('Brouillon enregistré.')
})

it('continues without a new save when every price is already saved', async () => {
  const { fetch, open } = await setupPricing()
  fetch.mockResolvedValueOnce(
    Response.json([{ ...photo, pricingType: 'HOURLY', priceCents: 2500 }]),
  )

  const wrapper = open()
  await flushPromises()
  const continueButton = wrapper.get<HTMLButtonElement>('button[type="submit"]')
  expect(continueButton.text()).toBe('Continuer')
  expect(continueButton.element.disabled).toBe(false)
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(fetch).toHaveBeenCalledTimes(1)
  expect(wrapper.getComponent(StudentPricing).emitted('saved')).toHaveLength(1)
})

async function submitWithNewSlot() {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-02T09:00:00'))
  const { fetch, open } = await setupPricing()
  fetch.mockResolvedValueOnce(
    Response.json([{ ...photo, pricingType: 'HOURLY', priceCents: 2500 }]),
  )
  const wrapper = open()
  await flushPromises()
  vi.mocked(loadFilledWeeks).mockClear()
  const add = wrapper.findAll('button').find((button) => button.text() === 'Ajouter un créneau')!
  await add.trigger('click')
  const [start, end] = wrapper.findAll<HTMLInputElement>('input[type="time"]')
  await start!.setValue('10:00')
  await end!.setValue('12:00')
  end!.element.focus()
  const submit = wrapper.get<HTMLButtonElement>('button[type="submit"]').element
  submit.focus()
  submit.click()
  await flushPromises()
  return wrapper
}

it('waits for the first slot to be saved before counting weeks on a single submit', async () => {
  let finish!: (slot: IStudentAvailabilityDto) => void
  vi.mocked(createAvailability).mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))
  vi.mocked(loadFilledWeeks).mockResolvedValueOnce(0)
  const wrapper = await submitWithNewSlot()
  expect(createAvailability).toHaveBeenCalledTimes(1)
  expect(loadFilledWeeks).not.toHaveBeenCalled()
  expect(wrapper.getComponent(StudentPricing).emitted('saved')).toBeUndefined()
  finish({
    id: 'first',
    startsAt: new Date('2026-12-02T10:00:00').toISOString(),
    endsAt: new Date('2026-12-02T12:00:00').toISOString(),
  })
  await flushPromises()
  expect(createAvailability).toHaveBeenCalledTimes(1)
  expect(loadFilledWeeks).toHaveBeenCalledTimes(1)
  expect(wrapper.getComponent(StudentPricing).emitted('saved')).toHaveLength(1)
})

it('keeps a failed slot editable even if another week already counts', async () => {
  vi.mocked(createAvailability).mockRejectedValueOnce(new Error('offline'))
  const wrapper = await submitWithNewSlot()
  expect(wrapper.getComponent(StudentPricing).emitted('saved')).toBeUndefined()
  expect(document.activeElement?.textContent).toBe('Pas enregistré : vérifiez votre connexion.')
  expect(
    wrapper.findAll<HTMLInputElement>('input[type="time"]').map((input) => input.element.value),
  ).toEqual(['10:00', '12:00'])
})

it('asks for a slot before the end of the counted weeks', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-20T15:00:00'))
  vi.mocked(loadFilledWeeks).mockResolvedValue(0)
  const { fetch, open } = await setupPricing()
  fetch.mockResolvedValueOnce(
    Response.json([{ ...photo, pricingType: 'HOURLY', priceCents: 2500 }]),
  )

  const wrapper = open()
  await flushPromises()
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  const pricing = wrapper.getComponent(StudentPricing)
  expect(pricing.emitted('saved')).toBeUndefined()
  expect(pricing.emitted('restored')).toEqual([[false], [false]])
  expect(wrapper.get('[aria-labelledby="availability-title"]').text()).toContain(
    'Ajoutez au moins un créneau d’ici le dimanche 10 janvier.',
  )
  vi.useRealTimers()
})

it('keeps the step open when the slots cannot be checked', async () => {
  vi.mocked(loadFilledWeeks).mockRejectedValue(new Error('offline'))
  const { fetch, open } = await setupPricing()
  fetch.mockResolvedValueOnce(
    Response.json([{ ...photo, pricingType: 'HOURLY', priceCents: 2500 }]),
  )

  const wrapper = open()
  await flushPromises()
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(wrapper.getComponent(StudentPricing).emitted('saved')).toBeUndefined()
  expect(wrapper.text()).toContain('Impossible de vérifier vos disponibilités. Réessayez.')
})
