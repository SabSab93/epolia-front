import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import StudentPricing from '@/domains/services/views/StudentPricing.vue'
import type { IServicePriceDto } from '@/domains/services/models/dtos/servicePricing.dto'

enableAutoUnmount(afterEach)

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

it('saves hourly and fixed rates in cents and restores them on a later visit', async () => {
  const pinia = createPinia()
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', name: 'student-pricing', component: StudentPricing }],
  })
  const fetch = vi.spyOn(useAuthStore(pinia), 'authenticatedFetch')
  const saved = [
    { ...photo, pricingType: 'HOURLY', priceCents: 2550 },
    { ...makeup, pricingType: 'FIXED', priceCents: 5500 },
    { ...poster, pricingType: 'FIXED', priceCents: 4000 },
    missing,
  ]
  fetch
    .mockResolvedValueOnce(Response.json([photo, makeup, poster, missing]))
    .mockResolvedValueOnce(Response.json(saved))
    .mockResolvedValueOnce(Response.json(saved))
  await router.push('/')
  const open = () =>
    mount(RouterView, { attachTo: document.body, global: { plugins: [pinia, router] } })
  const wrapper = open()
  await flushPromises()
  expect(wrapper.text()).toContain('Le tarif de référence reste à compléter par Epolia.')
  expect(wrapper.text()).toContain('Base de référence : 30')
  expect(wrapper.text()).toContain('Base de référence : 68')
  const posterInput = wrapper.get('#price-hors-cesu-159')
  const posterHelp = posterInput.attributes('aria-describedby')
  expect(wrapper.get(`[id="${posterHelp}"]`).text()).toMatch(
    /Fourchette pilote Epolia : 36\s€ à 40\s€/,
  )
  expect(wrapper.get('details').text()).toContain('Base de référence : 120')
  expect(wrapper.findAll('input')).toHaveLength(3)
  await wrapper.get('#price-hors-cesu-192').setValue('23,99')
  await wrapper.get('form').trigger('submit')
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(wrapper.text()).toContain('Saisissez un montant de')
  expect(document.activeElement).toBe(wrapper.get('#price-hors-cesu-192').element)

  await wrapper.get('#price-hors-cesu-192').setValue('25,50')
  await wrapper.get('#price-hors-cesu-110').setValue('55')
  await posterInput.setValue('40')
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
})
