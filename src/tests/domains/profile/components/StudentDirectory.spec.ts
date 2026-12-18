import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import StudentDirectory from '@/domains/profile/components/StudentDirectory.vue'
import { useAuthStore } from '@/domains/auth/stores/authStore'

import { createMemoryHistory } from 'vue-router'
import { createAppRouter } from '@/router'

function mountDirectory() {
  return mount(StudentDirectory, {
    attachTo: document.body,
    global: { plugins: [createAppRouter(createMemoryHistory())] },
  })
}

const read = vi.fn<typeof fetch>()
function student(index: number) {
  return {
    userId: 'ade1710b-9fec-42c6-961c-be8bb1f6b25' + index,
    publicIdentity: {
      firstName: index ? 'Léa' : 'Noé',
      lastNameInitial: 'D',
      city: 'Grenoble',
      travelRadiusKm: 10,
    },
    services: [
      {
        id: 'hors-cesu-192',
        label: index ? 'Dépannage' : 'Installation',
        pricingType: 'HOURLY',
        priceCents: 1850,
      },
    ],
  }
}
function page(items = [student(0), student(1)], nextCursor: string | null = null) {
  return Response.json({ items, nextCursor })
}

beforeEach(() => {
  setActivePinia(createPinia())
  vi.stubGlobal('fetch', read.mockReset())
})
afterEach(() => {
  vi.unstubAllGlobals()
})

it.each([true, false])(
  'lists the right services with or without a signed-in student (%s)',
  async (member) => {
    if (member)
      useAuthStore().user = {
        id: 'student',
        roles: [AccountRoleEnum.Student],
        email: null,
        emailVerified: true,
      }
    read.mockResolvedValueOnce(page())
    const view = mountDirectory()
    expect(view.get('[role="status"]').text()).toContain('Chargement…')
    await flushPromises()
    expect(view.get('h1').text()).toBe('Liste des étudiants')
    const rows = view.findAll('section > ul > li')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.get('a').attributes('href')).toBe('/etudiants/' + student(0).userId)
    expect(rows[0]!.text()).toContain('Noé D.')
    expect(rows[0]!.text()).toContain('Installation')
    expect(rows[0]!.text()).not.toContain('Dépannage')
    expect(rows[1]!.text()).toContain('Dépannage')
    view.unmount()
  },
)

it('allows retry and only announces a final empty response', async () => {
  read.mockRejectedValueOnce(new Error()).mockResolvedValueOnce(page([]))
  const view = mountDirectory()
  await flushPromises()
  expect(view.get('[role="alert"]').text()).toContain('Impossible de charger la liste.')
  expect(view.get('button').text()).toBe('Réessayer')
  view.get('button').element.focus()
  await view.get('button').trigger('click')
  await flushPromises()
  expect(document.activeElement).toBe(view.get('[role="status"]').element)
  expect(view.get('[role="status"]').text()).toBe('Aucun étudiant pour le moment.')
  view.unmount()
})

it('does not announce an empty directory when more candidates remain', async () => {
  read.mockResolvedValueOnce(page([], '40'))
  const view = mountDirectory()
  await flushPromises()
  expect(view.text()).not.toContain('Aucun étudiant')
  view.unmount()
})

it('prevents double activation and moves focus to the first new result', async () => {
  read
    .mockResolvedValueOnce(page([student(0)], 'a+b'))
    .mockResolvedValueOnce(page([student(0), student(1)]))
  const view = mountDirectory()
  await flushPromises()
  const button = view.get('button')
  expect(button.text()).toBe('Voir plus')
  button.element.focus()
  button.element.click()
  button.element.click()
  await flushPromises()
  expect(read).toHaveBeenCalledTimes(2)
  expect(String(read.mock.calls[1]![0])).toContain('cursor=a%2Bb')
  expect(view.find('button').exists()).toBe(false)
  const rows = view.findAll('section > ul > li')
  expect(rows).toHaveLength(2)
  expect(document.activeElement).toBe(rows[1]!.get('a').element)
  view.unmount()
})

it('preserves results and retries the failed page, even across a hidden batch', async () => {
  read
    .mockResolvedValueOnce(page([student(0)], 'one'))
    .mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce(page([], 'two'))
    .mockResolvedValueOnce(page([]))
  const view = mountDirectory()
  await flushPromises()
  view.get('button').element.focus()
  await view.get('button').trigger('click')
  await flushPromises()
  expect(view.text()).toContain('Noé D.')
  expect(view.get('button').text()).toBe('Réessayer')
  await view.get('button').trigger('click')
  await flushPromises()
  expect(view.get('button').text()).toBe('Voir plus')
  expect(document.activeElement).toBe(view.get('button').element)
  await view.get('button').trigger('click')
  await flushPromises()
  expect(document.activeElement).toBe(view.get('section > ul > li > a').element)
  expect(read.mock.calls.map(([url]) => new URL(String(url)).searchParams.get('cursor'))).toEqual([
    null,
    'one',
    'one',
    'two',
  ])
  view.unmount()
})

it('restarts on retry after an invalid cursor while retaining the last successful page until then', async () => {
  read
    .mockResolvedValueOnce(page([student(0)], 'expired'))
    .mockResolvedValueOnce(new Response(null, { status: 400 }))
    .mockResolvedValueOnce(page([student(1)]))
  const view = mountDirectory()
  await flushPromises()
  view.get('button').element.focus()
  await view.get('button').trigger('click')
  await flushPromises()
  expect(view.text()).toContain('Noé D.')
  expect(view.get('button').text()).toBe('Réessayer')
  await view.get('button').trigger('click')
  await flushPromises()
  expect(new URL(String(read.mock.calls[2]![0])).search).toBe('')
  expect(view.text()).not.toContain('Noé D.')
  expect(view.text()).toContain('Léa D.')
  expect(document.activeElement).toBe(view.get('section > ul > li > a').element)
  view.unmount()
})
