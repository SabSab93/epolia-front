import { deferred } from '@/tests/deferred'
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
    education: index ? undefined : 'BTS métiers de l’audiovisuel',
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
    expect(view.get('#student-directory-title').text()).toBe('Liste des étudiants')
    const rows = view.findAll('section > ul > li')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.get('a').attributes('href')).toBe('/etudiants/' + student(0).userId)
    expect(rows[0]!.text()).toContain('Noé D.')
    expect(rows[0]!.text()).toContain('BTS métiers de l’audiovisuel')
    expect(rows[0]!.text()).not.toContain('Formation non renseignée')
    expect(rows[1]!.text()).toContain('Formation non renseignée')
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
  expect(view.get<HTMLButtonElement>('section > button').text()).toBe('Réessayer')
  view.get<HTMLButtonElement>('section > button').element.focus()
  await view.get<HTMLButtonElement>('section > button').trigger('click')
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
  const button = view.get<HTMLButtonElement>('section > button')
  expect(button.text()).toBe('Voir plus')
  button.element.focus()
  button.element.click()
  button.element.click()
  await flushPromises()
  expect(read).toHaveBeenCalledTimes(2)
  expect(String(read.mock.calls[1]![0])).toContain('cursor=a%2Bb')
  expect(view.find('section > button').exists()).toBe(false)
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
  view.get<HTMLButtonElement>('section > button').element.focus()
  await view.get<HTMLButtonElement>('section > button').trigger('click')
  await flushPromises()
  expect(view.text()).toContain('Noé D.')
  expect(view.get<HTMLButtonElement>('section > button').text()).toBe('Réessayer')
  await view.get<HTMLButtonElement>('section > button').trigger('click')
  await flushPromises()
  expect(view.get<HTMLButtonElement>('section > button').text()).toBe('Voir plus')
  expect(document.activeElement).toBe(view.get<HTMLButtonElement>('section > button').element)
  await view.get<HTMLButtonElement>('section > button').trigger('click')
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
  view.get<HTMLButtonElement>('section > button').element.focus()
  await view.get<HTMLButtonElement>('section > button').trigger('click')
  await flushPromises()
  expect(view.text()).toContain('Noé D.')
  expect(view.get<HTMLButtonElement>('section > button').text()).toBe('Réessayer')
  await view.get<HTMLButtonElement>('section > button').trigger('click')
  await flushPromises()
  expect(new URL(String(read.mock.calls[2]![0])).search).toBe('')
  expect(view.text()).not.toContain('Noé D.')
  expect(view.text()).toContain('Léa D.')
  expect(document.activeElement).toBe(view.get('section > ul > li > a').element)
  view.unmount()
})

it('validates only on submit, keeps the previous results and clears the filter', async () => {
  read
    .mockResolvedValueOnce(page())
    .mockResolvedValueOnce(page([student(1)], 'next'))
    .mockResolvedValueOnce(page())
  const view = mountDirectory()
  await flushPromises()
  const input = view.get('input[name="q"]')
  const form = view.get('form[role="search"]')
  expect(input.attributes('maxlength')).toBe('100')
  await input.setValue(' de ')
  expect(view.text()).not.toContain('3 caractères')
  await form.trigger('submit')
  expect(view.text()).toContain('Saisissez au moins 3 caractères.')
  expect(view.text()).toContain('Noé')
  await input.setValue('  DÉP  ')
  expect(read).toHaveBeenCalledTimes(1)
  await view.get('button[type="submit"]').trigger('click')
  await flushPromises()
  expect(view.text()).not.toContain('3 caractères')
  expect(view.text()).not.toContain('Noé')
  expect(view.text()).toContain('Léa')
  await view.get('button[aria-label^="Effacer"]').trigger('click')
  await flushPromises()
  expect(view.text()).toContain('Noé')
  expect(read.mock.calls.map(([url]) => new URL(String(url)).searchParams.get('q'))).toEqual([
    null,
    'DÉP',
    null,
  ])
  expect(view.find('section > button').exists()).toBe(false)
  view.unmount()
})

it.each(['toggle', 'all', 'clear'] as const)(
  'switches quick searches immediately and resets once via %s',
  async (action) => {
    read.mockImplementation(async () => page())
    const view = mountDirectory()
    await flushPromises()
    const choices = view.findAll('fieldset button')
    const selected = () =>
      view.findAll('button[aria-pressed="true"]').map((button) => button.text())
    const input = view.get<HTMLInputElement>('input[name="q"]')
    expect(view.get('legend').text()).toBe('Accès rapide par besoin')
    expect(selected()).toEqual([])
    await choices[0]!.trigger('click')
    expect(selected()).toEqual(['Photographie'])
    await choices[1]!.trigger('click')
    await flushPromises()
    expect(input.element.value).toBe('Montage vidéo')
    expect(selected()).toEqual(['Montage vidéo'])
    const reset = {
      toggle: choices[1]!,
      all: view.findAll('button').find((button) => button.text() === 'Tout voir')!,
      clear: view.get('button[aria-label^="Effacer"]'),
    }
    await reset[action].trigger('click')
    await flushPromises()
    expect(input.element.value).toBe('')
    expect(selected()).toEqual([])
    expect(read.mock.calls.map(([url]) => new URL(String(url)).searchParams.get('q'))).toEqual([
      null,
      'Photographie',
      'Montage vidéo',
      null,
    ])
    view.unmount()
  },
)

it('replaces a quick search only when a valid manual query is submitted', async () => {
  read.mockImplementation(async () => page())
  const view = mountDirectory()
  await flushPromises()
  const choice = view.get('fieldset button')
  await choice.trigger('click')
  expect(view.get('.base-tag').text()).toBe('Photographie')
  await view.get('input').setValue('ab')
  await view.get('form').trigger('submit')
  expect(view.text()).toContain('Saisissez au moins 3 caractères.')
  expect(view.get('.base-tag').text()).toBe('Photographie')
  await view.get('input').setValue('retouche')
  expect(choice.attributes('aria-pressed')).toBe('true')
  expect(read).toHaveBeenCalledTimes(2)
  await view.get('form').trigger('submit')
  await flushPromises()
  expect(choice.attributes('aria-pressed')).toBe('false')
  expect(view.get('.base-tag').text()).toBe('retouche')
  expect(new URL(String(read.mock.calls.at(-1)![0])).searchParams.get('q')).toBe('retouche')
  view.unmount()
})

it('keeps the submitted search for more results and retries despite new input', async () => {
  read
    .mockResolvedValueOnce(page())
    .mockResolvedValueOnce(page([student(0)], 'second'))
    .mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce(page([student(1)]))
  const view = mountDirectory()
  await flushPromises()
  await view.get('input').setValue('test &   photo')
  await view.get('form').trigger('submit')
  await flushPromises()
  await view.get('input').setValue('draft')
  await view.get<HTMLButtonElement>('section > button').trigger('click')
  await flushPromises()
  expect(view.text()).toContain('Impossible de charger la liste.')
  await view.get<HTMLButtonElement>('section > button').trigger('click')
  await flushPromises()
  expect(view.findAll('li > a')).toHaveLength(2)
  expect(
    read.mock.calls.slice(1).map(([url]) => Object.fromEntries(new URL(String(url)).searchParams)),
  ).toEqual([
    { q: 'test & photo' },
    { q: 'test & photo', cursor: 'second' },
    { q: 'test & photo', cursor: 'second' },
  ])
  view.unmount()
})

it('ignores a late result and distinguishes an empty search from an empty directory', async () => {
  const delayed = deferred<Response>()
  read
    .mockResolvedValueOnce(page())
    .mockReturnValueOnce(delayed.promise)
    .mockResolvedValueOnce(page([]))
    .mockResolvedValueOnce(page([]))
  const view = mountDirectory()
  await flushPromises()
  const input = view.get('input')
  for (const term of ['photo', 'missing']) {
    await input.setValue(term)
    await view.get('form').trigger('submit')
  }
  expect(read.mock.calls[1]![1]?.signal?.aborted).toBe(true)
  delayed.resolve(page())
  await flushPromises()
  expect(view.text()).toContain('Aucune prestation trouvée.')
  expect(view.text()).not.toContain('Léa')
  await input.setValue('')
  await flushPromises()
  expect(view.text()).toContain('Aucun étudiant pour le moment.')
  view.unmount()
})

it('chooses a single rate using the submitted query, not the next draft', async () => {
  const result = student(0)
  result.services.push({
    id: 'hors-cesu-193',
    label: 'Installation vidéo',
    pricingType: 'FIXED',
    priceCents: 4000,
  })
  result.services[0]!.label = 'Aide installation vidéo'
  read.mockResolvedValueOnce(page([result])).mockResolvedValueOnce(page([result]))
  const view = mountDirectory()
  await flushPromises()
  expect(view.text()).toContain('Aide installation vidéo')
  await view.get('input').setValue('installation')
  await view.get('form').trigger('submit')
  await flushPromises()
  await view.get('input').setValue('vidéo')
  const card = view.get('[data-student-id]')
  expect(card.text()).toContain('Installation vidéo')
  expect(card.text()).toContain('40\u00a0€')
  expect(card.text()).not.toContain('Aide')
  expect(card.text()).not.toContain('18,50')
  view.unmount()
})

it('previews ten cards, reveals the cached remainder, then requests the next page', async () => {
  const results = Array.from({ length: 20 }, (_, index) => ({
    ...student(1),
    userId: 'ade1710b-9fec-42c6-961c-be8bb1f6b2' + (10 + index),
  }))
  read.mockResolvedValueOnce(page(results, 'next')).mockResolvedValueOnce(page([student(0)]))
  const view = mountDirectory()
  await flushPromises()
  const cards = () => view.findAll('[data-student-id]')
  expect(cards()).toHaveLength(10)
  expect(view.text()).toContain('20+ étudiants trouvés')
  const more = view.get<HTMLButtonElement>('section > button')
  more.element.focus()
  await more.trigger('click')
  await flushPromises()
  expect(read).toHaveBeenCalledTimes(1)
  expect(cards()).toHaveLength(20)
  expect(document.activeElement).toBe(cards()[10]!.element)
  await more.trigger('click')
  await flushPromises()
  expect(read).toHaveBeenCalledTimes(2)
  expect(cards()).toHaveLength(21)
  expect(view.text()).toContain('21 étudiants trouvés')
  view.unmount()
})

it('removes the active search with the all-results button and restores input focus', async () => {
  read
    .mockResolvedValueOnce(page())
    .mockResolvedValueOnce(page([student(1)]))
    .mockResolvedValueOnce(page())
  const view = mountDirectory()
  await flushPromises()
  await view.get('input').setValue('Dépannage')
  await view.get('form').trigger('submit')
  await flushPromises()
  expect(view.text()).toContain('1 étudiant trouvé')
  expect(view.get('#student-directory-title').text()).toBe('Résultat de la recherche')
  const clear = view.findAll('button').find((button) => button.text() === 'Tout voir')!
  await clear.trigger('click')
  await flushPromises()
  expect(document.activeElement).toBe(view.get('input').element)
  expect(view.text()).not.toContain('Tout voir')
  expect(view.text()).toContain('2 étudiants trouvés')
  expect(new URL(String(read.mock.calls.at(-1)![0])).search).toBe('')
  view.unmount()
})

it('shows and focuses the next result after exactly ten cards with a cursor', async () => {
  read
    .mockResolvedValueOnce(
      page(
        Array.from({ length: 10 }, (_, index) => student(index)),
        'next',
      ),
    )
    .mockResolvedValueOnce(
      page([{ ...student(1), userId: 'ade1710b-9fec-42c6-961c-be8bb1f6b260' }]),
    )
  const view = mountDirectory()
  await flushPromises()
  const more = view.get<HTMLButtonElement>('section > button')
  more.element.focus()
  await more.trigger('click')
  await flushPromises()
  const cards = view.findAll('[data-student-id]')
  expect(cards).toHaveLength(11)
  expect(document.activeElement).toBe(cards[10]!.element)
  expect(view.find('section > button').exists()).toBe(false)
  view.unmount()
})
