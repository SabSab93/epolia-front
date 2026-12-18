import { createPinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import App from '@/App.vue'
import { createAppRouter } from '@/router'
import { deferred } from '@/tests/deferred'

const students = ['Alice', 'Basile'].map((firstName, index) => ({
  userId: '00000000-0000-4000-8000-00000000000' + index,
  publicIdentity: { firstName, lastNameInitial: 'S', city: 'Grenoble', travelRadiusKm: 5 },
  services: [{ id: 'hors-cesu-192', label: 'Cours', pricingType: 'HOURLY', priceCents: 1800 }],
}))
const session = vi.fn<typeof fetch>()
enableAutoUnmount(afterEach)
beforeEach(() => {
  session.mockReset()
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (url, options) => {
      const path = new URL(String(url)).pathname
      if (path === '/api/auth/me') return session(url, options)
      if (path === '/api/student-profiles')
        return Response.json({ items: students, nextCursor: null })
      const profile = students.find(
        (student) => path === '/api/users/' + student.userId + '/student-profile',
      )
      if (profile)
        return Response.json({ ...profile, status: 'VISIBLE', description: 'Présentation' })
      throw new Error('Unexpected request ' + path)
    }),
  )
})
afterEach(() => {
  sessionStorage.clear()
  vi.unstubAllGlobals()
})

async function openHome() {
  const pinia = createPinia()
  const router = createAppRouter(createMemoryHistory(), pinia)
  await router.push('/')
  const view = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
  await vi.waitFor(() => expect(view.findAll('a[href^="/etudiants/"]')).toHaveLength(2))
  return { view, router }
}

it('opens two different profiles from the home page and comes back without authenticating', async () => {
  const { view, router } = await openHome()
  for (const student of students) {
    await view.get('a[href="/etudiants/' + student.userId + '"]').trigger('click')
    await vi.waitFor(() =>
      expect(view.get('h1').text()).toContain(student.publicIdentity.firstName),
    )
    expect(view.text()).toContain('Présentation')
    expect(view.find('[role="dialog"]').exists()).toBe(false)
    await view.get('a[href="/"]').trigger('click')
    await vi.waitFor(() => expect(view.findAll('a[href^="/etudiants/"]')).toHaveLength(2))
    expect(router.currentRoute.value.name).toBe('home')
  }
  expect(session).not.toHaveBeenCalled()
  expect(view.find('nav').exists()).toBe(false)
  expect(view.text()).toContain('S’inscrire')
  expect(view.text()).toContain('Se connecter')
})

it.each([401, 503])(
  'keeps public profiles available throughout restoration and after HTTP %s',
  async (status) => {
    const response = deferred<Response>()
    sessionStorage.setItem('epolia.access-token', 'stored')
    session.mockReturnValueOnce(response.promise)
    const { view } = await openHome()
    expect(view.text()).toContain('Vérification de la session')
    response.resolve(new Response(null, { status }))
    await vi.waitFor(() =>
      expect(view.text()).toContain(
        status === 401 ? 'Se connecter' : 'Impossible de vérifier la session.',
      ),
    )
    expect(view.findAll('a[href^="/etudiants/"]')).toHaveLength(2)
    expect(view.find('nav').exists()).toBe(false)
  },
)

it('allows a student to explore and sign out without displaying private account information', async () => {
  sessionStorage.setItem('epolia.access-token', 'stored')
  session.mockResolvedValueOnce(
    Response.json({
      id: 'student',
      roles: ['STUDENT'],
      emailVerified: true,
      email: 'hidden@example.test',
    }),
  )
  const { view } = await openHome()
  expect(view.text()).not.toContain('hidden@example.test')
  await view
    .findAll('button')
    .find((button) => button.text() === 'Se déconnecter')!
    .trigger('click')
  await vi.waitFor(() => expect(view.text()).toContain('Se connecter'))
  expect(view.findAll('a[href^="/etudiants/"]')).toHaveLength(2)
})
