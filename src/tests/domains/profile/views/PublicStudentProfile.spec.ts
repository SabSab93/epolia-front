import { createPinia } from 'pinia'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { createAppRouter } from '@/router'
import PublicStudentProfile from '@/domains/profile/views/PublicStudentProfile.vue'

const first = '00000000-0000-4000-8000-000000000001'
const second = '00000000-0000-4000-8000-000000000002'
const profile = {
  userId: first,
  description: 'Présentation publique.',
  status: 'VISIBLE',
  publicIdentity: { firstName: 'Léa', lastNameInitial: 'D', city: 'Grenoble', travelRadiusKm: 10 },
  services: [{ id: 'hors-cesu-192', label: 'Cours', pricingType: 'HOURLY', priceCents: 1850 }],
  email: 'hidden@example.test',
}
const read = vi.fn<typeof fetch>()
enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.stubGlobal('fetch', read.mockReset())
})
afterEach(() => {
  vi.unstubAllGlobals()
})

async function openProfile(id = first) {
  const pinia = createPinia()
  const router = createAppRouter(createMemoryHistory(), pinia)
  await router.push('/etudiants/' + id)
  expect(router.currentRoute.value.name).toBe('public-student')
  const view = mount(PublicStudentProfile, {
    props: { userId: id },
    global: { plugins: [pinia, router] },
  })
  await flushPromises()
  return { view, router }
}

it('reads a direct public link with one anonymous request and provides a link home', async () => {
  read.mockResolvedValueOnce(Response.json(profile))
  const { view } = await openProfile()
  expect(read).toHaveBeenCalledTimes(1)
  expect(read.mock.calls[0]![1]?.credentials).toBe('omit')
  expect(String(read.mock.calls[0]![0])).toContain('/api/users/' + first + '/student-profile')
  expect(view.get('h1').text()).toBe('Léa D.')
  expect(view.text()).toContain('Présentation publique.')
  expect(view.text()).toContain('Cours')
  expect(view.text()).not.toContain('hidden')
  expect(view.get('a').attributes('href')).toBe('/')
})

it('distinguishes a retired publication from a retryable failure and a legacy response', async () => {
  read
    .mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce(
      Response.json({ userId: first, status: 'VISIBLE', description: profile.description }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
  const { view } = await openProfile()
  expect(view.get('[role="alert"]').text()).toContain('Impossible de charger le profil.')
  await view.get('button').trigger('click')
  await flushPromises()
  expect(view.text()).toContain(profile.description)
  expect(view.text()).not.toContain('Grenoble')
  await view.setProps({ userId: second })
  await flushPromises()
  expect(view.text()).toContain('Ce profil n’est plus disponible.')
  expect(view.text()).not.toContain(profile.description)
})

it('ignores a late response from the previous profile', async () => {
  let finish!: (value: Response) => void
  read
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    .mockResolvedValueOnce(Response.json({ ...profile, userId: second, description: 'Second' }))
  const { view } = await openProfile()
  expect(view.text()).toContain('Chargement…')
  await view.setProps({ userId: second })
  finish(Response.json(profile))
  await flushPromises()
  expect(view.text()).toContain('Second')
  expect(view.text()).not.toContain(profile.description)
})

it('rejects a draft and mismatched or invalid identifiers', async () => {
  read
    .mockResolvedValueOnce(Response.json({ ...profile, status: 'DRAFT' }))
    .mockResolvedValueOnce(Response.json(profile))
  const { view } = await openProfile()
  expect(view.text()).not.toContain('Léa')
  await view.setProps({ userId: second })
  await flushPromises()
  expect(view.text()).not.toContain('Léa')
  await view.setProps({ userId: '00000000-0000-0000-0000-000000000000' })
  await flushPromises()
  expect(view.text()).toContain('Ce profil n’est plus disponible.')
  await view.setProps({ userId: 'me' })
  expect(read).toHaveBeenCalledTimes(2)
})
