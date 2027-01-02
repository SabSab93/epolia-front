import { createPinia } from 'pinia'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import App from '@/App.vue'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { createAppRouter } from '@/router'
import { ApiError } from '@/shared/api/apiClient'
import { inboxDate } from '@/domains/messaging/lib/inboxDate'
import { deferred } from '@/tests/deferred'

enableAutoUnmount(afterEach)
afterEach(() => {
  vi.restoreAllMocks()
  sessionStorage.clear()
})

const { Customer, Student } = AccountRoleEnum
const activity = '2027-01-02T08:30:00.000Z'
const first = '00000000-0000-4000-8000-000000000003'
const second = '00000000-0000-4000-8000-000000000002'
const cursor = activity + '_' + first
function row(id = first, firstName = 'Léa', role = Student) {
  return {
    id,
    updatedAt: activity,
    status: 'OPEN',
    counterpart: { firstName, role, photoUrl: 'https://example.test/unapproved.jpg' },
    content: 'privé',
  }
}
function page(items: unknown[] = [], nextCursor: string | null = null) {
  return Response.json({ items, nextCursor })
}
function threadPage(conversation: unknown, items: unknown[] = []) {
  return Response.json({ conversation, items, nextCursor: null })
}
async function setup(name = 'customer-messages', roles = [Customer, Student]) {
  const pinia = createPinia()
  const auth = useAuthStore(pinia)
  auth.user = { id: 'alice', email: null, emailVerified: true, roles }
  vi.spyOn(auth, 'restore').mockResolvedValue()
  const request = vi.spyOn(auth, 'authenticatedFetch').mockImplementation(async () => page())
  const router = createAppRouter(createMemoryHistory(), pinia)
  await router.push({ name })
  const view = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
  const button = (text: string) => view.findAll('button').find((b) => b.text() === text)!
  const links = () => view.findAll('main li a')
  return { auth, request, router, view, button, links }
}

it.each([
  ['customer', Customer, Student, 'particulier'],
  ['student', Student, Customer, 'étudiant'],
] as const)(
  'opens the %s thread and restores focus on return',
  async (space, role, other, label) => {
    const { request, view, router, links, button } = await setup(space + '-messages')
    await flushPromises()
    expect(view.get('[role="radio"][aria-checked="true"]').text().toLowerCase()).toBe(label)
    expect(view.get('header').text()).not.toMatch(/Espace|Passer à/i)
    const layout = view.get('.epolia-browse-layout')
    expect(layout.get(':scope > nav [aria-current=page]').text()).toBe('Messages')
    expect(layout.get(':scope > main').classes()).toContain('overscroll-y-contain')
    expect(view.text()).toContain('Aucune conversation')
    expect(request.mock.calls[0]?.[0]).toBe('/api/conversations?role=' + role)
    const otherProfile = view.get<HTMLButtonElement>('[role="radio"][aria-checked="false"]')
    otherProfile.element.focus()
    await otherProfile.trigger('click')
    await vi.waitFor(() =>
      expect(router.currentRoute.value.name).toBe(
        space === 'customer' ? 'student-messages' : 'customer-messages',
      ),
    )
    await flushPromises()
    expect(document.activeElement).toBe(view.get('[role="radio"][aria-checked="true"]').element)
    const conversation = row(first, 'Léa', other)
    request
      .mockResolvedValueOnce(page([conversation]))
      .mockResolvedValueOnce(threadPage(conversation))
    await router.push({ name: space + '-messages' })
    await flushPromises()
    expect(links()[0]!.text()).toContain('Léa')
    expect(links()[0]!.get('.base-avatar').text()).toBe('L')
    expect(links()[0]!.find('img').exists()).toBe(false)
    expect(view.get('time').attributes('datetime')).toBe(activity)
    expect(view.text()).not.toContain('privé')
    await links()[0]!.trigger('click')
    await vi.waitFor(() => expect(view.get('h1').text()).toBe('Léa'))
    expect(view.get('header .base-avatar').text()).toBe('L')
    expect(view.get('header .base-avatar-portrait').attributes('aria-hidden')).toBe('true')
    expect(view.find('header img').exists()).toBe(false)
    expect(request.mock.calls.at(-1)?.[0]).toBe(
      '/api/conversations/' + first + '/messages?role=' + role,
    )
    await button('Retour aux messages').trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe(space + '-messages'))
    expect(document.activeElement).toBe(links()[0]!.element)
    expect(request).toHaveBeenCalledTimes(4)
  },
)

it('keeps pages on error and appends each conversation once on retry', async () => {
  const { request, view, router, button, links } = await setup('student-messages')
  const slow = deferred<Response>()
  request
    .mockReturnValueOnce(slow.promise)
    .mockRejectedValueOnce(new Error('private details'))
    .mockResolvedValueOnce(page([row(), row(second, 'Lou')]))
  await router.push({ name: 'customer-messages' })
  expect(view.text()).toContain('Chargement')
  expect(view.text()).not.toContain('Aucune conversation')
  slow.resolve(page([row()], cursor))
  await flushPromises()
  await button('Voir plus de conversations').trigger('click')
  await flushPromises()
  expect(view.text()).toContain('Léa')
  expect(view.text()).not.toContain('private details')
  expect(view.get('[role=alert]').text()).toContain('Réessayez')
  expect(document.activeElement?.textContent).toContain('Réessayez')
  await button('Réessayer').trigger('click')
  await flushPromises()
  expect(request.mock.calls.slice(-2).map(([url]) => url)).toEqual(
    Array(2).fill('/api/conversations?role=CUSTOMER&cursor=' + encodeURIComponent(cursor)),
  )
  expect(links()).toHaveLength(2)
  expect(document.activeElement).toBe(links()[1]!.element)
  expect(button('Voir plus de conversations')).toBeUndefined()
  request.mockResolvedValueOnce(threadPage(row(second, 'Lou')))
  await links()[1]!.trigger('click')
  await vi.waitFor(() => expect(view.get('h1').text()).toBe('Lou'))
  await button('Retour aux messages').trigger('click')
  await vi.waitFor(() => expect(links()).toHaveLength(2))
  expect(document.activeElement).toBe(links()[1]!.element)
})

it.each([
  ['UNAVAILABLE', 'Compte indisponible'],
  ['EXCHANGES_SUSPENDED', 'Échanges indisponibles'],
  ['ACCOUNT_SUSPENDED', 'Compte indisponible'],
  ['OPEN', 'Conversation'],
])(
  'replaces a cached name and initial with the permitted %s detail on a second page',
  async (status, label) => {
    const { request, view, router, button, links } = await setup('student-messages')
    request
      .mockResolvedValueOnce(page([row()], cursor))
      .mockResolvedValueOnce(
        page([
          {
            ...row(second, 'Manon'),
            preview: { withdrawn: false, mine: true, text: 'ancien aperçu' },
          },
        ]),
      )
      .mockResolvedValueOnce(
        threadPage({
          ...row(second, 'Manon'),
          status,
          counterpart: { role: Student, firstName: status === 'OPEN' ? null : 'Manon' },
        }),
      )
    await router.push({ name: 'customer-messages' })
    await flushPromises()
    await button('Voir plus de conversations').trigger('click')
    await flushPromises()
    expect(links()[1]!.text()).toContain('Manon')
    await links()[1]!.trigger('click')
    await vi.waitFor(() => expect(view.get('h1').text()).toBe('Conversation'))
    await flushPromises()
    expect(view.get('header .base-avatar').text()).toBe('?')
    expect(view.find('header img').exists()).toBe(false)
    await button('Retour aux messages').trigger('click')
    await vi.waitFor(() => expect(links()).toHaveLength(2))
    expect(links()[1]!.text()).not.toMatch(/Manon|ancien aperçu/)
    expect(links()[1]!.text()).toContain(label)
    expect(links()[1]!.get('.base-avatar').text()).toBe('?')
    expect(document.activeElement).toBe(links()[1]!.element)
  },
)

it.each(['page', 'thread'])(
  'clears cached conversations on a denied %s and starts again without a cursor',
  async (source) => {
    const { request, view, router, button, links } = await setup('student-messages')
    request
      .mockResolvedValueOnce(page([row()], cursor))
      .mockRejectedValueOnce(new ApiError(403, 'private'))
    await router.push({ name: 'customer-messages' })
    await flushPromises()
    expect(view.text()).toContain('Léa')
    if (source === 'page') {
      await button('Voir plus de conversations').trigger('click')
      await flushPromises()
      expect(view.get('[role=alert]').text()).toContain('Réessayez')
      expect(view.text()).not.toContain('Léa')
      await button('Réessayer').trigger('click')
    } else {
      await links()[0]!.trigger('click')
      await vi.waitFor(() =>
        expect(view.text()).toContain('Cette conversation n’est plus disponible.'),
      )
      await button('Retour aux messages').trigger('click')
      await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('customer-messages'))
    }
    await flushPromises()
    expect(view.text()).not.toMatch(/Léa|private/)
    expect(request.mock.calls.at(-1)?.[0]).toBe('/api/conversations?role=CUSTOMER')
  },
)

it('rejects a page for another role, a malformed date or an invalid cursor before rendering it', async () => {
  const { request, view, router, button } = await setup('student-messages')
  request
    .mockResolvedValueOnce(page([row(first, 'Privé', Customer)]))
    .mockResolvedValueOnce(page([{ ...row(), updatedAt: 'invalide' }]))
    .mockResolvedValueOnce(page([row()], 'invalid'))
    .mockResolvedValueOnce(page([{ ...row(), status: 'UNAVAILABLE' }]))
  await router.push({ name: 'customer-messages' })
  for (let i = 0; i < 3; i++) {
    await flushPromises()
    expect(view.get('[role=alert]').text()).toContain('Réessayez')
    expect(view.text()).not.toMatch(/Privé|Léa|Aucune conversation/)
    await button('Réessayer').trigger('click')
  }
  await flushPromises()
  expect(view.text()).toContain('Compte indisponible')
  expect(view.text()).not.toContain('Léa')
})

it('cancels the old inbox on a role change and forgets the list when the account changes', async () => {
  const { request, view, router, auth } = await setup()
  const slow = deferred<Response>()
  request.mockReturnValueOnce(slow.promise).mockResolvedValueOnce(page([row()]))
  await router.push({ name: 'student-messages' })
  const signal = request.mock.calls.at(-1)?.[1]?.signal
  await router.push({ name: 'customer-messages' })
  expect(signal?.aborted).toBe(true)
  slow.resolve(page([row(second, 'Autre espace', Customer)]))
  await flushPromises()
  expect(view.text()).toContain('Léa')
  expect(view.text()).not.toContain('Autre espace')
  auth.user = { ...auth.user!, id: 'bob' }
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-messages'))
  await flushPromises()
  expect(view.text()).not.toContain('Léa')
  expect(view.text()).toContain('Aucune conversation')
  auth.user = null
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('login'))
  expect(view.find('main li a').exists()).toBe(false)
})

it.each([
  ['student-messages', Student],
  ['customer-messages', Customer],
] as const)('shows only the inbox title for %s with one role', async (name, role) => {
  const { view } = await setup(name, [role])
  await flushPromises()
  expect(view.find('[role="radiogroup"]').exists()).toBe(false)
  expect(view.get('header').text()).toBe('Messages')
})

it('prevents a customer-only account from opening student messages', async () => {
  const { router, request } = await setup('student-messages', [Customer])
  expect(router.currentRoute.value.name).toBe('home')
  expect(request.mock.calls.some(([url]) => url.startsWith('/api/conversations'))).toBe(false)
})

it('shows only server-confirmed outgoing checks and plain text in the active inbox', async () => {
  const { request, view, router, links, button } = await setup('student-messages')
  const mine = { withdrawn: false, mine: true, text: 'Merci, à demain !' }
  const received = { withdrawn: false, mine: false, text: '<b>Bonjour</b>', readAt: activity }
  request
    .mockResolvedValueOnce(
      page([
        { ...row(), preview: mine },
        { ...row(second, 'Zoé'), preview: received },
      ]),
    )
    .mockResolvedValueOnce(
      threadPage({ ...row(), preview: { withdrawn: true } }, [
        { id: second, mine: true, createdAt: activity, deletedAt: activity, content: 'privé' },
      ]),
    )
  await router.push({ name: 'customer-messages' })
  await flushPromises()
  expect(links()[0]!.text()).toContain(mine.text)
  expect(links()[0]!.find('[aria-label="Envoyé"]').exists()).toBe(true)
  expect(links()[1]!.text()).toContain(received.text)
  expect(links()[1]!.find('b').exists()).toBe(false)
  expect(links()[1]!.find('[aria-label="Envoyé"]').exists()).toBe(false)
  expect(view.text()).not.toMatch(/Vous|Vu|Distribué|privé/)
  await links()[0]!.trigger('click')
  await vi.waitFor(() => expect(view.get('h1').text()).toBe('Léa'))
  await button('Retour aux messages').trigger('click')
  await vi.waitFor(() => expect(links()).toHaveLength(2))
  expect(links()[0]!.text()).toContain('Message retiré')
  expect(links()[0]!.find('[aria-label="Envoyé"]').exists()).toBe(false)
  expect(view.text()).not.toContain(mine.text)
  expect(view.text()).not.toContain('privé')
  expect(request).toHaveBeenCalledTimes(3)
})

it('ignores malformed previews, private names, withdrawn bodies and unconfirmed states', async () => {
  const { request, router, view, links } = await setup('student-messages')
  const preview = { withdrawn: false, mine: true, text: 'privé' }
  request.mockResolvedValueOnce(
    page([
      { ...row(), preview: { ...preview, withdrawn: true } },
      { ...row(second), preview, status: 'UNAVAILABLE' },
      {
        ...row('00000000-0000-4000-8000-000000000004'),
        preview,
        counterpart: { role: Student, firstName: null },
      },
      {
        ...row('00000000-0000-4000-8000-000000000005'),
        preview: { ...preview, withdrawn: undefined },
      },
      { ...row('00000000-0000-4000-8000-000000000006'), preview: { ...preview, mine: 1 } },
      {
        ...row('00000000-0000-4000-8000-000000000007'),
        preview: { ...preview, text: 'privé'.repeat(30) },
      },
    ]),
  )
  await router.push({ name: 'customer-messages' })
  await flushPromises()
  expect(links()).toHaveLength(6)
  expect(links()[0]!.text()).toContain('Message retiré')
  expect(view.text()).not.toContain('privé')
  expect(view.find('[aria-label="Envoyé"]').exists()).toBe(false)
})

it('replaces a stale preview after a withdrawal followed by a new outgoing message', async () => {
  const { request, router, links, view, button } = await setup('student-messages')
  request
    .mockResolvedValueOnce(
      page([{ ...row(), preview: { withdrawn: false, mine: false, text: 'Old' } }]),
    )
    .mockResolvedValueOnce(
      threadPage(
        {
          ...row(),
          preview: { withdrawn: false, mine: true, text: '🙂'.repeat(119) + '…' },
        },
        [
          { id: first, mine: false, createdAt: activity, deletedAt: activity, content: 'Old' },
          {
            id: second,
            mine: true,
            createdAt: activity,
            deletedAt: null,
            content: '🙂'.repeat(119) + '👩🏽‍💻private end',
          },
        ],
      ),
    )
  await router.push({ name: 'customer-messages' })
  await flushPromises()
  await links()[0]!.trigger('click')
  await vi.waitFor(() => expect(view.get('h1').text()).toBe('Léa'))
  await button('Retour aux messages').trigger('click')
  await vi.waitFor(() => expect(links()).toHaveLength(1))
  expect(links()[0]!.text()).toContain('🙂'.repeat(119) + '…')
  expect(links()[0]!.text()).not.toMatch(/Old|private end/)
  expect(links()[0]!.find('[aria-label="Envoyé"]').exists()).toBe(true)
})

it('uses local calendar days and always supplies a full accessible date', () => {
  const now = new Date(2027, 0, 2, 0, 5)
  const at = (day: number) => inboxDate(new Date(2027, 0, day, 0, 1).toISOString(), now)
  expect(at(2).short).toBe('00:01')
  expect(at(1).short).toBe('Hier')
  expect(at(0).short).toBe('jeudi')
  expect(at(-5).short).toBe('26/12/2026')
  expect(at(1).full).toContain('1 janvier 2027')
})

it.each([true, false])(
  'rejects a conflicting preview and thread before showing either text (withdrawn %s)',
  async (withdrawn) => {
    const { request, router, view, links, button } = await setup('student-messages')
    const preview = withdrawn
      ? { withdrawn: true }
      : { withdrawn: false, mine: true, text: 'private' }
    request.mockResolvedValueOnce(page([row()])).mockResolvedValueOnce(
      threadPage({ ...row(), preview }, [
        {
          id: first,
          mine: true,
          createdAt: activity,
          deletedAt: withdrawn ? null : activity,
          content: 'private',
        },
      ]),
    )
    await router.push({ name: 'customer-messages' })
    await flushPromises()
    await links()[0]!.trigger('click')
    await vi.waitFor(() => expect(view.text()).toContain('Impossible de charger la conversation'))
    expect(view.text()).not.toContain('private')
    await button('Retour aux messages').trigger('click')
    await vi.waitFor(() => expect(view.text()).toContain('Aucune conversation'))
    expect(view.text()).not.toContain('private')
  },
)
