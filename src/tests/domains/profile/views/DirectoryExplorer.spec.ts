import { createPinia } from 'pinia'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import App from '@/App.vue'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { deferred } from '@/tests/deferred'
import { createAppRouter } from '@/router'

vi.mock('@/domains/profile/components/DirectoryMap.vue', async () => {
  const { h } = await import('vue')
  return {
    default: {
      emits: ['move', 'background'],
      setup(_: unknown, { slots, emit }: import('vue').SetupContext) {
        return () =>
          h('section', [
            h(
              'button',
              {
                onClick: () => emit('move', { bounds: '5,45,6,46', zoom: 10, center: [5.5, 45.5] }),
              },
              'Zoom avant',
            ),
            h(
              'button',
              {
                onClick: () => emit('move', { bounds: '5,44,6,47', zoom: 9, center: [5.5, 45.5] }),
              },
              'Zone',
            ),
            h(
              'button',
              {
                onClick: () => emit('move', { bounds: '5,43,6,48', zoom: 9, center: [5.5, 45.5] }),
              },
              'Resize',
            ),
            h('button', { onClick: () => emit('background') }, 'Fond'),
            slots.default?.({ project: () => [135, 110] }),
          ])
      },
    },
  }
})

const students = ['Alice', 'Basile', 'Clara'].map((firstName, index) => ({
  userId: '00000000-0000-4000-8000-00000000000' + index,
  publicIdentity: {
    firstName,
    lastNameInitial: 'S',
    city: index === 2 ? 'Fontaine' : 'Grenoble',
    travelRadiusKm: 5,
  },
  cityCenter: index === 2 ? null : { longitude: 5.7, latitude: 45.18 },
  services: [{ id: 'hors-cesu-192', label: 'Cours', pricingType: 'HOURLY', priceCents: 1800 }],
}))
enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (url) => {
      const { pathname, searchParams } = new URL(String(url))
      if (pathname === '/api/student-profiles')
        return Response.json({
          items: searchParams.get('bbox') === '5,45,6,46' ? [] : students,
          nextCursor: null,
        })
      const profile = students.find(
        (s) => pathname === '/api/users/' + s.userId + '/student-profile',
      )
      if (profile)
        return Response.json({ ...profile, status: 'VISIBLE', description: 'Présentation' })
      throw Error('Unexpected request')
    }),
  )
})
afterEach(() => vi.unstubAllGlobals())

function button(label: string) {
  const match = Array.from(document.querySelectorAll('button')).find(
    (b) => (b.getAttribute('aria-label') || b.textContent.trim()) === label,
  )
  if (!match) throw Error('Missing button ' + label)
  return match
}
const dialog = () => document.querySelector('[role="dialog"]')
const preview = () => document.querySelector('[aria-label="Aperçu de la commune"]')
async function open(asStudent = false) {
  const pinia = createPinia()
  if (asStudent) {
    const auth = useAuthStore(pinia)
    auth.user = {
      id: 'user',
      email: null,
      emailVerified: true,
      roles: [AccountRoleEnum.Student, AccountRoleEnum.Customer],
    }
    vi.spyOn(auth, 'restore').mockResolvedValue()
  }
  const router = createAppRouter(createMemoryHistory(), pinia)
  await router.push('/')
  const page = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
  await vi.waitFor(() => expect(page.findAll('a[href^="/etudiants/"]')).toHaveLength(3))
  button('Carte').click()
  await vi.waitFor(() => expect(button('Grenoble, 2 étudiants')).toBeTruthy())
  return { router, page, pinia }
}

it('puts student navigation inside the map dialog only for an active student', async () => {
  const { pinia } = await open(true)
  expect(dialog()?.querySelector('nav a')?.getAttribute('href')).toBe('/compte/tableau-de-bord')
  useAuthStore(pinia).selectProfile(AccountRoleEnum.Customer)
  await flushPromises()
  expect(dialog()!.querySelector('nav')).toBeNull()
})

it('opens a grouped preview and restores the current profile on return', async () => {
  const { page, router } = await open()
  expect(dialog()!.querySelector('nav')).toBeNull()
  expect(dialog()?.textContent).toContain('2 sur 3 apparaissent sur la carte')
  button('Grenoble, 2 étudiants').click()
  await vi.waitFor(() => expect(preview()?.textContent).toContain('Alice'))
  button('Étudiant suivant').click()
  await vi.waitFor(() => expect(preview()?.textContent).toContain('Basile'))
  preview()?.querySelector('a')?.click()
  await vi.waitFor(() => expect(page.get('h1').text()).toContain('Basile'))
  expect(page.get('a[href="/"]').text()).toContain('Carte')
  router.back()
  await vi.waitFor(() => expect(preview()?.textContent).toContain('Basile'))
  button('Fermer l’aperçu').click()
  await vi.waitFor(() => expect(preview()).toBeNull())
  expect(dialog()).not.toBeNull()
})

it('shows only one loading message while refreshing the map results', async () => {
  await open()
  const pending = deferred<Response>()
  vi.mocked(fetch).mockReturnValueOnce(pending.promise)
  button('Zoom avant').click()
  await flushPromises()
  expect(dialog()?.textContent?.match(/Chargement…/g)).toHaveLength(1)
  pending.resolve(Response.json({ items: [], nextCursor: null }))
  await vi.waitFor(() => expect(dialog()?.textContent).not.toContain('Chargement…'))
})

it('announces a failed map refresh once and restores the results on retry', async () => {
  await open()
  vi.mocked(fetch).mockResolvedValueOnce(Response.json({}, { status: 503 }))
  button('Zone').click()
  const message = 'Impossible de charger la liste.'
  await vi.waitFor(() => expect(dialog()?.textContent).toContain(message))
  expect(dialog()?.textContent?.match(/Impossible de charger la liste\./g)).toHaveLength(1)
  expect(dialog()?.querySelector('aside [role="status"]')?.textContent).toContain(message)
  expect(dialog()?.textContent?.match(/Réessayer/g)).toHaveLength(1)
  button('Réessayer').click()
  await vi.waitFor(() => expect(dialog()?.textContent).toContain('3 étudiants dans cette zone'))
  expect(dialog()?.textContent).not.toContain(message)
  expect(dialog()?.textContent).not.toContain('Réessayer')
})

it('keeps the previous map results and announces a failed next page', async () => {
  await open()
  vi.mocked(fetch).mockResolvedValueOnce(Response.json({ items: students, nextCursor: 'next' }))
  button('Zone').click()
  await vi.waitFor(() => expect(dialog()?.textContent).toContain('3+ étudiants dans cette zone'))
  vi.mocked(fetch).mockResolvedValueOnce(Response.json({}, { status: 503 }))
  button('Voir plus').click()
  await vi.waitFor(() => expect(dialog()?.textContent).toContain('Réessayer'))
  expect(dialog()?.querySelector('[role="alert"]')?.textContent).toContain(
    'Impossible de charger la liste.',
  )
  expect(dialog()?.querySelectorAll('aside a[href^="/etudiants/"]')).toHaveLength(3)
})

it('returns to the home list when the map wordmark is activated', async () => {
  const { router } = await open()
  const home = dialog()?.querySelector<HTMLAnchorElement>('a[aria-label="Accueil Epolia"]')
  expect(home?.getAttribute('href')).toBe('/')
  home?.click()
  await vi.waitFor(() => expect(dialog()).toBeNull())
  expect(router.currentRoute.value.name).toBe('home')
  await vi.waitFor(() => expect(document.activeElement).toBe(button('Carte')))
})

it('shares area results with the list, resets the area and returns focus', async () => {
  await open()
  const marker = button('Grenoble, 2 étudiants')
  marker.click()
  await vi.waitFor(() => expect(preview()).not.toBeNull())
  button('Fermer l’aperçu').click()
  await vi.waitFor(() => expect(document.activeElement).toBe(marker))
  button('Zoom avant').click()
  await vi.waitFor(() => expect(dialog()?.textContent).toContain('Aucun étudiant dans cette zone'))
  button('Tout voir').click()
  await vi.waitFor(() => expect(button('Grenoble, 2 étudiants')).toBeTruthy())
  button('Retour à la liste').click()
  await vi.waitFor(() => expect(dialog()).toBeNull())
  await vi.waitFor(() => expect(document.activeElement).toBe(button('Carte')))
})

it('keeps the selected student when a preview changes the height of a zoomed map', async () => {
  await open()
  button('Zone').click()
  await vi.waitFor(() => expect(button('Tout voir')).toBeTruthy())
  button('Grenoble, 2 étudiants').click()
  await vi.waitFor(() => expect(preview()?.textContent).toContain('Alice'))
  button('Resize').click()
  await flushPromises()
  await vi.waitFor(() => expect(preview()?.textContent).toContain('Alice'))
  button('Fond').click()
  await vi.waitFor(() => expect(preview()).toBeNull())
})

it('keeps the previous bounds while the list covers the map', async () => {
  await open()
  button('Zone').click()
  await vi.waitFor(() => expect(button('Tout voir')).toBeTruthy())
  button('Fond').click()
  await vi.waitFor(() =>
    expect(dialog()?.querySelector('aside > div:nth-child(2)')?.getAttribute('style')).toContain(
      'display: none',
    ),
  )
  button('Afficher la liste').click()
  await vi.waitFor(() => expect(button('Carte')).toBeTruthy())
  button('Zoom avant').click()
  await flushPromises()
  expect(dialog()?.textContent).not.toContain('Aucun étudiant dans cette zone')
  button('Carte').click()
  await vi.waitFor(() => expect(document.activeElement).toBe(button('Afficher la liste')))
})
