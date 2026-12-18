import { createPinia } from 'pinia'
import { createMemoryHistory, RouterView } from 'vue-router'
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { createAppRouter } from '@/router'
import { ApiError } from '@/shared/api/apiClient'

// The calendar has its own tests: here it would add API calls to the pricing ones.
vi.mock('@/domains/availability/components/StudentAvailabilityCalendar.vue', () => ({
  default: { template: '<div />' },
}))

enableAutoUnmount(afterEach)
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  sessionStorage.clear()
  localStorage.clear()
})

it('keeps the saved education for service suggestions after the verification step', async () => {
  const pinia = createPinia()
  const auth = useAuthStore(pinia)
  auth.user = { id: 'student', roles: [AccountRoleEnum.Student], email: null, emailVerified: true }
  vi.spyOn(auth, 'restore').mockResolvedValue()
  const education = {
    id: 'saved',
    source: 'CATALOG',
    title: 'MBA Full-stack',
    school: 'Mon école',
    startDate: '2021-09-01',
    endDate: null,
    level: null,
    studyFieldId: null,
    catalogCampusId: 'campus',
    catalogOfferId: 'campus:full-stack',
  }
  const certificateDates = {
    validFrom: '2026-09-01',
    validUntil: '2027-08-31',
    reminderOn: '2027-07-31',
    renewalDeadline: '2027-09-30',
  }
  let enteringServices = false
  const reads = vi.spyOn(auth, 'authenticatedFetch').mockImplementation(async (path) => {
    switch (path) {
      case '/api/student-educations/me':
        return Response.json(
          enteringServices
            ? [
                { ...education, id: 'other', title: 'Autre cursus', catalogOfferId: 'other' },
                education,
              ]
            : [education],
        )
      case '/api/student-service-selection/me':
        throw new ApiError(404, 'Missing route', 'NOT_FOUND')
      case '/api/student-verifications/me':
        return Response.json({
          currentStatus: 'PENDING',
          coverage: { ...certificateDates, validityStatus: null, allowsPublicProfile: false },
          history: [
            {
              ...certificateDates,
              id: 'existing-document',
              status: 'PENDING',
              scanStatus: 'CLEAN',
              rejectionReason: null,
              educationId: education.id,
              replacedOn: null,
              createdAt: '2026-12-01T10:00:00Z',
              reviewedAt: null,
            },
          ],
        })
      case '/api/student-profiles/me':
        return Response.json({ domainId: null, description: null })
      case '/api/student-specialties/me':
      case '/api/student-specialties/eligible':
        return Response.json([])
      default:
        throw new Error('Unexpected request ' + path)
    }
  })
  const candidate = {
    id: 'candidate',
    family: 'Famille du MBA',
    label: 'Aperçu du parcours',
    description: '',
  }
  const publicFetch = vi.fn(async (url: string) => {
    const path = new URL(url).pathname
    if (path === '/api/education-catalog/candidates') return Response.json([candidate])
    if (path === '/api/education-catalog/offers/campus%3Afull-stack/candidates')
      return Response.json({ offerId: education.catalogOfferId, candidates: [candidate] })
    return Response.json([])
  })
  vi.stubGlobal('fetch', publicFetch)
  const router = createAppRouter(createMemoryHistory(), pinia)
  await router.push({ name: 'student-studies' })
  const wrapper = mount(RouterView, { global: { plugins: [pinia, router] } })
  await flushPromises()
  expect(reads.mock.calls.some(([path]) => path.includes('/student-specialties/'))).toBe(false)
  expect(wrapper.get('[role="group"] [aria-live="polite"]').text()).toBe('Étape 2 sur 6 · Études')
  enteringServices = true
  await wrapper.get('form').trigger('submit')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-verification'))
  await vi.waitFor(() => expect(wrapper.text()).toContain('Vous avez déjà déposé un justificatif.'))
  await wrapper
    .findAll('button')
    .find((button) => button.text() === 'Continuer')!
    .trigger('click')
  await vi.waitFor(() => expect(wrapper.text()).toContain('Aperçu du parcours'))
  expect(wrapper.get('header a').attributes('href')).toBe('/compte/parcours-etudiant/verification')
  const progress = wrapper.get('[role="group"]').findAll('li')
  expect(progress.map((step) => step.text())).toEqual([
    expect.stringContaining('Présentez-vous'),
    expect.stringContaining('Vos études'),
    expect.stringContaining('Votre justificatif'),
    expect.stringContaining('Que proposez-vous ?'),
    expect.stringContaining('Tarif et disponibilités'),
    expect.stringContaining('Vérifiez votre profil'),
  ])
  expect(wrapper.get('[role="group"] [aria-live="polite"]').text()).toBe(
    'Étape 4 sur 6 · Compétences',
  )
  expect(router.currentRoute.value.name).toBe('student-services')
  expect(wrapper.get('h1').text()).toBe('Que proposez-vous ?')
  expect(
    publicFetch.mock.calls
      .map(([url]) => new URL(url).pathname)
      .filter((path) => path.endsWith('/candidates') && path.includes('/offers/')),
  ).toEqual(['/api/education-catalog/offers/campus%3Afull-stack/candidates'])
  expect(wrapper.get('button[value="catalogue:Famille du MBA"]').attributes('aria-expanded')).toBe(
    'true',
  )
  await wrapper.get('input[aria-label="Aperçu du parcours"]').setValue(true)
  expect(wrapper.get('input[aria-label="Aperçu du parcours"]').element).toHaveProperty(
    'checked',
    true,
  )
  expect(wrapper.text()).toContain('Famille du MBA')
  expect(wrapper.text()).not.toContain('Autre cursus')
  expect(wrapper.get('button[type=submit]').attributes('disabled')).toBeUndefined()
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(wrapper.get('button[type=submit]').attributes('disabled')).toBeDefined()
  expect(wrapper.text()).not.toContain('Votre brouillon est enregistré sur cet appareil.')
  expect(reads.mock.calls.every(([, init]) => !init?.method || init.method === 'GET')).toBe(true)
  // Refresh the services URL in the same tab after the backend returns two current records.
  const url = router.currentRoute.value.fullPath
  wrapper.unmount()
  const refreshedRouter = createAppRouter(createMemoryHistory(), pinia)
  await refreshedRouter.push(url)
  const refreshed = mount(RouterView, { global: { plugins: [pinia, refreshedRouter] } })
  await vi.waitFor(() =>
    expect(refreshed.get('input[aria-label="Aperçu du parcours"]').element).toHaveProperty(
      'checked',
      true,
    ),
  )
  expect(refreshed.text()).toContain('MBA Full-stack')
  expect(refreshed.text()).not.toContain('Autre cursus')
})

it.each(['automatic', 'manual', 'lost response'])(
  'opens pricing after confirming a selection (autosave %s)',
  async (mode) => {
    const autosave = mode !== 'manual'
    let stored = false
    let price = 2500
    const pinia = createPinia()
    const auth = useAuthStore(pinia)
    auth.user = {
      id: 'student',
      roles: [AccountRoleEnum.Student],
      email: null,
      emailVerified: true,
    }
    vi.spyOn(auth, 'restore').mockResolvedValue()
    const domain = { id: 'catalogue:Loisirs', label: 'Loisirs' }
    const service = { id: 'hors-cesu-192', label: 'Cours de retouche photo', domainId: domain.id }
    const snapshot = {
      revision: '0',
      domainId: null,
      domains: [domain],
      eligible: [service],
      selected: [],
    }
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(Response.json([{ ...service, family: domain.label, description: '' }])),
    )
    const fetch = vi.spyOn(auth, 'authenticatedFetch').mockImplementation(async (path, options) => {
      if (path === '/api/student-profiles/me')
        return Response.json({
          status: 'DRAFT',
          description: '',
          travelRadiusKm: null,
          missing: [],
        })
      if (path === '/api/student-educations/me') return Response.json([])
      if (path === '/api/student-service-selection/me') {
        if (options?.method === 'PUT') {
          stored = true
          if (mode === 'lost response') throw new Error('Lost selection response')
        }
        return Response.json(
          stored ? { ...snapshot, revision: '1', selected: [service] } : snapshot,
        )
      }
      if (path === '/api/student-service-prices/me') {
        if (options?.method === 'PUT') {
          price = JSON.parse(String(options.body)).prices[0].priceCents
          if (mode === 'lost response' && price === 2600) throw new Error('Lost price response')
        }
        return Response.json([
          {
            ...service,
            domainLabel: domain.label,
            eligible: true,
            pricingType: options?.method === 'PUT' || mode === 'lost response' ? 'HOURLY' : null,
            priceCents: options?.method === 'PUT' || mode === 'lost response' ? price : null,
            guides: [
              {
                pricingType: 'HOURLY',
                baseCents: 3000,
                minCents: 2400,
                maxCents: 2700,
                area: null,
                qualification: null,
                details: null,
              },
            ],
          },
        ])
      }
      throw new Error('Unexpected request ' + path)
    })
    const router = createAppRouter(createMemoryHistory(), pinia)
    await router.push({ name: 'student-services' })
    const wrapper = mount(RouterView, { global: { plugins: [pinia, router] } })
    await vi.waitFor(() => expect(wrapper.find('input[type=checkbox]').exists()).toBe(true))
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await wrapper.get('input[type=checkbox]').setValue(true)
    if (autosave) {
      await vi.advanceTimersByTimeAsync(1300)
      await flushPromises()
      expect(wrapper.text()).toContain('Enregistré à')
      expect(router.currentRoute.value.name).toBe('student-services')
      await wrapper.get('input[type=checkbox]').setValue(false)
      await vi.advanceTimersByTimeAsync(1300)
      expect(wrapper.text()).toContain('Ces informations ne sont pas encore enregistrées.')
      await wrapper.get('input[type=checkbox]').setValue(true)
    }
    vi.useRealTimers()
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Montant autorisé'))
    expect(router.currentRoute.value.name).toBe('student-pricing')
    expect(wrapper.get('h1').text()).toBe('Tarif et disponibilités')
    expect(fetch.mock.calls.filter(([, opt]) => opt?.method === 'PUT')).toHaveLength(1)
    if (autosave) {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      if (mode === 'lost response') {
        await wrapper.get('input[id^=price-]').setValue('26')
        await vi.advanceTimersByTimeAsync(1300)
        await flushPromises()
        expect(price).toBe(2600)
        expect(wrapper.text()).toContain('Échec de l’enregistrement')
      }
      await wrapper.get('input[id^=price-]').setValue('25')
      await vi.advanceTimersByTimeAsync(1300)
      await flushPromises()
      vi.useRealTimers()
      expect(fetch).toHaveBeenCalledWith(
        '/api/student-service-prices/me',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({
            prices: [{ id: service.id, pricingType: 'HOURLY', priceCents: 2500 }],
          }),
        }),
      )
      expect(wrapper.text()).toContain('Enregistré à')
      expect(router.currentRoute.value.name).toBe('student-pricing')
      expect(price).toBe(2500)
      for (const [, options] of fetch.mock.calls.filter(([, opt]) => opt?.method === 'PUT')) {
        expect(new Headers(options?.headers).get('If-Student-Draft')).toBe('true')
      }
    }
    expect(fetch).toHaveBeenCalledWith(
      '/api/student-service-selection/me',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ revision: '0', specialtyIds: [service.id] }),
      }),
    )
  },
)
