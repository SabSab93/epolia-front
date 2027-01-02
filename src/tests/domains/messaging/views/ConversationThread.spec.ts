import { createPinia } from 'pinia'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import App from '@/App.vue'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { createAppRouter } from '@/router'
import { ApiError } from '@/shared/api/apiClient'
import { deferred } from '@/tests/deferred'

enableAutoUnmount(afterEach)
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  sessionStorage.clear()
})

const { Customer, Student } = AccountRoleEnum
const id = '00000000-0000-4000-8000-000000000001'
const old = '00000000-0000-4000-8000-000000000002'
const last = '00000000-0000-4000-8000-000000000003'
const path = '/api/conversations/' + id + '/messages'
const date = '2026-01-01T10:00:00.000Z'
const received = { id: last, createdAt: date, mine: false, deletedAt: null, content: 'Réponse' }
const outgoing = (id: string, content = 'Bonjour') => ({
  ...received,
  id,
  mine: true,
  content,
  createdAt: new Date().toISOString(),
  withdrawUntil: new Date(Date.now() + 900000).toISOString(),
})

async function setup(
  items: unknown[] = [received],
  nextCursor: string | null = null,
  role = Customer,
  status = 'OPEN',
) {
  const pinia = createPinia()
  const auth = useAuthStore(pinia)
  auth.user = { id: 'alice', email: null, emailVerified: true, roles: [role] }
  vi.spyOn(auth, 'restore').mockResolvedValue()
  const conversation = {
    id,
    status,
    updatedAt: date,
    counterpart: { role: role === Customer ? Student : Customer, firstName: 'Léa' },
  }
  const request = vi
    .spyOn(auth, 'authenticatedFetch')
    .mockResolvedValueOnce(Response.json({ items, nextCursor, conversation }))
  const router = createAppRouter(createMemoryHistory(), pinia)
  await router.push({
    name: role === Customer ? 'customer-conversation' : 'student-conversation',
    params: { conversationId: id },
  })
  const view = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
  await flushPromises()
  const button = (text: string) => view.findAll('button').find((b) => b.text() === text)!
  const field = () => view.get<HTMLTextAreaElement>('textarea')
  const submit = async () => {
    await view.get('form').trigger('submit')
    await flushPromises()
  }
  const key = () => new Headers(request.mock.calls.at(-1)?.[1]?.headers).get('Idempotency-Key')!
  const bubble = (messageId = old) => view.get<HTMLButtonElement>('#body-' + messageId)
  const openActions = async (messageId = old) => {
    bubble(messageId).element.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    await flushPromises()
  }
  const askToWithdraw = async () => {
    await openActions()
    action('Retirer')!.click()
    await flushPromises()
  }
  return {
    view,
    field,
    button,
    auth,
    request,
    router,
    submit,
    key,
    bubble,
    openActions,
    askToWithdraw,
  }
}

function action(label: string) {
  return Array.from(document.querySelectorAll<HTMLElement>('[role=menuitem]')).find(
    (item) => item.textContent?.trim() === label,
  )
}

it('opens an empty thread for the first message without a clock', async () => {
  const { view, field } = await setup([])
  expect(view.text()).toContain('Aucun message')
  expect(view.get('header').findAll('button')).toHaveLength(1)
  expect(field().attributes('placeholder')).toBe('Écrire un message')
})

it.each([Customer, Student])(
  'keeps the draft and retries the same %s message once after a lost response',
  async (role) => {
    const { field, submit, request, key, view } = await setup([received], null, role)
    await field().setValue('  Bonjour  ')
    request.mockRejectedValueOnce(new Error('private data'))
    await submit()
    const attempt = key()
    expect(attempt).toMatch(/^[a-f0-9-]{36}$/)
    expect(field().element.value).toBe('  Bonjour  ')
    expect(view.get('[role=alert]').text()).toMatch(/Réessayez/)
    expect(view.text()).not.toContain('private data')
    const pending = deferred<Response>()
    request.mockReturnValueOnce(pending.promise)
    await submit()
    await submit()
    expect(request).toHaveBeenCalledTimes(3)
    expect(request.mock.calls.at(-1)).toEqual([
      path + '?role=' + role,
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ content: 'Bonjour' }) }),
    ])
    expect(key()).toBe(attempt)
    pending.resolve(Response.json(outgoing(attempt)))
    await flushPromises()
    expect(field().element.value).toBe('')
    expect(
      view
        .get('ol')
        .text()
        .match(/Bonjour/g),
    ).toHaveLength(1)
    expect(view.find('[role=alert]').exists()).toBe(false)
  },
)

it('prepends older messages, masks withdrawals, and preserves the draft on page failure', async () => {
  const { button, request, view, field } = await setup([received], last)
  await field().setValue('Brouillon')
  request.mockRejectedValueOnce(new Error('private')).mockResolvedValueOnce(
    Response.json({
      items: [{ ...received, id: old, deletedAt: date, content: 'masqué' }],
      nextCursor: null,
    }),
  )
  await button('Messages précédents').trigger('click')
  await flushPromises()
  expect(view.text()).toContain('Réponse')
  expect(view.text()).not.toContain('private')
  await button('Messages précédents').trigger('click')
  await flushPromises()
  expect(request.mock.calls.at(-1)?.[0]).toBe(path + '?role=CUSTOMER&cursor=' + last)
  const rows = view.findAll('ol li')
  expect(rows).toHaveLength(2)
  expect(rows[0]!.text()).toContain('Message retiré')
  expect(rows[1]!.text()).toContain('Réponse')
  expect(view.text()).not.toContain('masqué')
  expect(field().element.value).toBe('Brouillon')
  expect(button('Messages précédents')).toBeUndefined()
})

it('constrains an unbroken draft to the composer and keeps the send action in its row', async () => {
  const { field, view } = await setup()
  const draft = 'a'.repeat(2000)
  await field().setValue(draft)
  const form = view.get('form')
  expect(form.classes()).toContain('grid-cols-1')
  expect(field().classes()).toContain('wrap-anywhere')
  const send = form.get<HTMLButtonElement>('button[type=submit]')
  expect(send.element.disabled).toBe(false)
  await field().setValue(draft + 'a')
  expect(send.element.disabled).toBe(true)
  expect(form.text()).toContain('Raccourcissez')
  expect(field().element.value).toBe(draft + 'a')
})

it('counts code points, preserves line breaks and sends using the keyboard outside composition', async () => {
  const { request, field, view, submit, key } = await setup([])
  for (const text of ['   ', '🙂'.repeat(2001)]) {
    await field().setValue(text)
    await submit()
    expect(request).toHaveBeenCalledTimes(1)
  }
  expect(view.text()).toContain('Raccourcissez')
  const content = '🙂'.repeat(1998) + '\n!'
  await field().setValue(content)
  request.mockImplementationOnce(async () => Response.json(outgoing(key(), content)))
  await field().trigger('keydown', { key: 'Enter' })
  await field().trigger('keydown', { key: 'Enter', metaKey: true, isComposing: true })
  expect(request).toHaveBeenCalledTimes(1)
  await field().trigger('keydown', { key: 'Enter', ctrlKey: true })
  await flushPromises()
  expect(request).toHaveBeenCalledTimes(2)
  expect(view.get('ol button[aria-haspopup=menu]').element.textContent).toBe(content)
  expect(document.activeElement).toBe(field().element)
})

it('rejects another response and changes keys only for a new draft', async () => {
  const { request, field, view, submit, key } = await setup()
  request
    .mockResolvedValueOnce(Response.json(outgoing(old, 'autre texte')))
    .mockRejectedValueOnce(new ApiError(429, 'private'))
  await field().setValue('Bonjour')
  await submit()
  const first = key()
  expect(view.text()).not.toContain('autre texte')
  expect(field().element.value).toBe('Bonjour')
  await field().setValue('Bonsoir')
  await submit()
  expect(key()).not.toBe(first)
  expect(field().element.value).toBe('Bonsoir')
  expect(view.get('[role=alert]').text()).toContain('dans un instant')
})

it('never restores draft text on an already withdrawn retry', async () => {
  const { request, field, submit, view, key } = await setup()
  await field().setValue('secret')
  request.mockImplementationOnce(async () =>
    Response.json({ ...outgoing(key(), 'secret'), deletedAt: date }),
  )
  await submit()
  expect(view.text()).not.toContain('secret')
  expect(view.get('ol').text()).toContain('Message retiré')
  expect(view.find('ol li:last-child [aria-haspopup=menu]').exists()).toBe(false)
  expect(field().element.value).toBe('')
})

it.each(['UNAVAILABLE', 'EXCHANGES_SUSPENDED', 'ACCOUNT_SUSPENDED'])(
  'keeps %s threads read-only for sending',
  async (status) => {
    const { view } = await setup([received], null, Customer, status)
    expect(view.find('textarea').exists()).toBe(false)
    expect(view.text()).toContain('Réponse')
  },
)

it.each([
  [403, 'FIRST_MESSAGE_REQUIRED'],
  [403, 'MESSAGING_UNAVAILABLE'],
  [404, 'STUDENT_PROFILE_NOT_FOUND'],
] as const)('keeps the draft on a business refusal %s %s', async (status, code) => {
  const { request, field, submit, view } = await setup()
  await field().setValue('Brouillon')
  request.mockRejectedValueOnce(new ApiError(status, 'private', code))
  await submit()
  expect(field().element.value).toBe('Brouillon')
  expect(view.get('[role=alert]').text()).toMatch(/Attendez|Réessayez/)
  expect(view.text()).not.toMatch(/private|FIRST_MESSAGE|STUDENT_PROFILE|MESSAGING/)
})

it('does not show a late response or carry over a draft to another conversation', async () => {
  const { request, field, submit, view, router, key } = await setup()
  const pending = deferred<Response>()
  request.mockReturnValueOnce(pending.promise)
  await field().setValue('privé')
  await submit()
  const first = key()
  const signal = request.mock.calls.at(-1)?.[1]?.signal
  request.mockResolvedValueOnce(
    Response.json({
      items: [],
      nextCursor: null,
      conversation: {
        id: old,
        status: 'OPEN',
        updatedAt: date,
        counterpart: { role: Student, firstName: 'Lou' },
      },
    }),
  )
  await router.push({ name: 'customer-conversation', params: { conversationId: old } })
  pending.resolve(Response.json(outgoing(first, 'privé')))
  await flushPromises()
  expect(signal?.aborted).toBe(true)
  expect(view.get('h1').text()).toBe('Lou')
  expect(field().element.value).toBe('')
  expect(view.text()).not.toMatch(/privé|Léa|Réponse/)
})

it('aborts sending on logout and never stores the draft', async () => {
  const { request, field, submit, view, auth, key } = await setup()
  const pending = deferred<Response>()
  request.mockReturnValueOnce(pending.promise)
  await field().setValue('brouillon privé')
  await submit()
  const first = key()
  const signal = request.mock.calls.at(-1)?.[1]?.signal
  expect(JSON.stringify([sessionStorage, localStorage])).not.toContain('brouillon privé')
  auth.user = null
  await flushPromises()
  expect(signal?.aborted).toBe(true)
  pending.resolve(Response.json(outgoing(first, 'brouillon privé')))
  await flushPromises()
  expect(view.text()).not.toMatch(/privé|Léa|Réponse/)
  expect(view.find('textarea').exists()).toBe(false)
})

it('refuses overlapping history and clears the thread when access is denied', async () => {
  const { request, view, button } = await setup([received], last)
  request
    .mockResolvedValueOnce(Response.json({ items: [received], nextCursor: null }))
    .mockRejectedValueOnce(new ApiError(403, 'private'))
  await button('Messages précédents').trigger('click')
  await flushPromises()
  expect(view.findAll('ol li')).toHaveLength(1)
  expect(view.get('[role=alert]').text()).toContain('Réessayez')
  await button('Messages précédents').trigger('click')
  await flushPromises()
  expect(view.find('textarea').exists()).toBe(false)
  expect(view.text()).not.toMatch(/Léa|Réponse|private/)
})

it('opens only on a held touch, never on a tap, scroll or cancelled gesture', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const { bubble, request } = await setup([outgoing(old)])
  const target = bubble()
  const touch = { pointerType: 'touch', pointerId: 7 }
  await target.trigger('pointerdown', touch)
  await target.trigger('pointerup', touch)
  target.element.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
  await flushPromises()
  expect(document.querySelector('[role=menu]')).toBeNull()
  for (const type of ['pointermove', 'pointercancel']) {
    await target.trigger('pointerdown', touch)
    await target.trigger(type, touch)
    await vi.advanceTimersByTimeAsync(800)
    expect(document.querySelector('[role=menu]')).toBeNull()
  }
  await target.trigger('pointerdown', touch)
  await vi.advanceTimersByTimeAsync(800)
  expect(action('Copier')).toBeDefined()
  await target.trigger('pointerup', touch)
  target.element.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
  await flushPromises()
  expect(action('Copier')).toBeDefined()
  expect(action('Retirer')).toBeDefined()
  expect(request).toHaveBeenCalledTimes(1)
})

it('closes the menu on logout and leaves no private action behind', async () => {
  const { openActions, auth, view } = await setup([outgoing(old)])
  await openActions()
  expect(action('Copier')).toBeDefined()
  auth.user = null
  await flushPromises()
  expect(document.querySelector('[role=menu]')).toBeNull()
  expect(view.text()).not.toContain('Bonjour')
})

it('offers copy on a received message, without a permanent action, and copies only on request', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', Object.create(navigator, { clipboard: { value: { writeText } } }))
  const { view, bubble, openActions, field, request } = await setup([
    { ...received, withdrawUntil: new Date(Date.now() + 900000).toISOString() },
    outgoing(old),
  ])
  await field().setValue('Brouillon')
  expect(view.find('[title="Retirer ce message"]').exists()).toBe(false)
  await bubble(last).trigger('pointerenter', { pointerType: 'mouse' })
  expect(document.querySelector('[role=menu]')).toBeNull()
  await bubble(last).trigger('pointerdown', { pointerType: 'mouse' })
  await openActions(last)
  expect(action('Retirer')).toBeUndefined()
  expect(writeText).not.toHaveBeenCalled()
  action('Copier')!.click()
  await flushPromises()
  expect(writeText).toHaveBeenCalledExactlyOnceWith('Réponse')
  expect(view.text()).toContain('Message copié')
  expect(field().element.value).toBe('Brouillon')
  expect(request).toHaveBeenCalledTimes(1)
  expect(document.querySelector('[role=menu]')).toBeNull()
})

it('allows keyboard activation and handles denied clipboard access privately', async () => {
  const writeText = vi.fn().mockRejectedValue(new Error('private'))
  vi.stubGlobal('navigator', Object.create(navigator, { clipboard: { value: { writeText } } }))
  const { view, bubble } = await setup([outgoing(old)])
  const target = bubble()
  target.element.focus()
  target.element.click()
  await flushPromises()
  expect(target.attributes('aria-expanded')).toBe('true')
  action('Copier')!.click()
  await flushPromises()
  expect(view.text()).toContain('Copie impossible')
  expect(view.text()).not.toContain('private')
  expect(target.attributes('aria-expanded')).toBe('false')
})

it('removes withdrawal from the open menu at the deadline, keeping copy available', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  const { openActions } = await setup([outgoing(old)])
  await openActions()
  action('Retirer')!.focus()
  await flushPromises()
  expect(document.activeElement).toBe(action('Retirer'))
  await vi.advanceTimersByTimeAsync(900001)
  expect(action('Retirer')).toBeUndefined()
  expect(action('Copier')).toBeDefined()
  expect(document.activeElement).toBe(action('Copier'))
})

it('keeps only the first menu when two bubbles are held at once', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const { bubble, request } = await setup([received, outgoing(old)])
  await bubble(last).trigger('pointerdown', { pointerType: 'touch', pointerId: 1 })
  await bubble(old).trigger('pointerdown', { pointerType: 'touch', pointerId: 2 })
  await vi.advanceTimersByTimeAsync(800)
  await flushPromises()
  expect(document.querySelectorAll('[role=menu]')).toHaveLength(1)
  expect(bubble(last).attributes('aria-expanded')).toBe('true')
  expect(action('Retirer')).toBeUndefined()
  expect(request).toHaveBeenCalledTimes(1)
})

it('describes matching bubble texts with direction and time', async () => {
  const { bubble } = await setup([received, outgoing(old, received.content)])
  expect(bubble(last).element).toHaveAccessibleDescription(/Message reçu le .* à .*\d\d:\d\d/)
  expect(bubble(old).element).toHaveAccessibleDescription(/Message envoyé le .* à .*\d\d:\d\d/)
})

it.each([204, 409])(
  'confirms withdrawal, respects the API response %i and keeps a separate draft',
  async (status) => {
    const { view, field, request, askToWithdraw, openActions } = await setup(
      [outgoing(old)],
      null,
      Student,
    )
    await field().setValue('autre brouillon')
    const dialogAction = (label: string) =>
      Array.from(document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')).find(
        (b) => b.textContent?.trim() === label,
      )!
    await askToWithdraw()
    dialogAction('Annuler').click()
    await flushPromises()
    expect(request).toHaveBeenCalledTimes(1)
    await askToWithdraw()
    if (status === 204) request.mockResolvedValueOnce(new Response(null, { status }))
    else request.mockRejectedValueOnce(new ApiError(status, 'private', 'WITHDRAWAL_EXPIRED'))
    dialogAction('Retirer').click()
    await flushPromises()
    expect(request.mock.calls.at(-1)).toEqual([
      path + '/' + old + '?role=STUDENT',
      expect.objectContaining({ method: 'DELETE' }),
    ])
    if (status === 409) await openActions()
    else expect(view.find('ol [aria-haspopup=menu]').exists()).toBe(false)
    expect(action('Retirer')).toBeUndefined()
    expect(field().element.value).toBe('autre brouillon')
    if (status === 204) {
      expect(view.get('ol').text()).toContain('Message retiré')
      expect(view.text()).not.toContain('Bonjour')
    } else {
      expect(view.get('ol').text()).toContain('Bonjour')
      expect(view.get('[role=alert]').text()).toContain('délai')
    }
  },
)

it('refuses an out-of-order page or a cursor outside the page', async () => {
  for (const cursor of [null, old]) {
    const { view } = await setup(cursor ? [received] : [outgoing(old), received], cursor)
    expect(view.text()).toContain('Impossible de charger')
    expect(view.find('ol').exists()).toBe(false)
    view.unmount()
  }
})

it.each([undefined, 'invalid'])(
  'keeps the draft and key on an ambiguous withdrawal flag %s',
  async (deletedAt) => {
    const { request, field, submit, view, key } = await setup()
    await field().setValue('Bonjour')
    request.mockImplementationOnce(async () => Response.json({ ...outgoing(key()), deletedAt }))
    await submit()
    const retryKey = key()
    expect(field().element.value).toBe('Bonjour')
    expect(view.text()).not.toContain('Message retiré')
    request.mockImplementationOnce(async () => Response.json(outgoing(key())))
    await submit()
    expect(key()).toBe(retryKey)
    expect(field().element.value).toBe('')
  },
)

it.each([
  [57, '1 minute'],
  [61, '2 minutes'],
  ['private', 'un instant'],
] as const)('shows a safe retry delay for %s', async (retryAfterSeconds, label) => {
  const { request, field, submit, view } = await setup()
  await field().setValue('Bonjour')
  request.mockRejectedValueOnce(new ApiError(429, 'private', undefined, { retryAfterSeconds }))
  await submit()
  expect(view.get('[role=alert]').text()).toContain('dans ' + label)
  expect(view.text()).not.toContain('private')
  expect(field().element.value).toBe('Bonjour')
})

it('does not steal focus when history arrives while drafting', async () => {
  const { request, field, button } = await setup([received], last)
  const pending = deferred<Response>()
  request.mockReturnValueOnce(pending.promise)
  await button('Messages précédents').trigger('click')
  field().element.focus()
  await field().setValue('Bonjour')
  pending.resolve(Response.json({ items: [{ ...received, id: old }], nextCursor: null }))
  await flushPromises()
  expect(document.activeElement).toBe(field().element)
  expect(field().element.value).toBe('Bonjour')
})

it('preserves the withdrawal warning while editing and sending another message', async () => {
  const { view, request, field, submit, key, askToWithdraw } = await setup([outgoing(old)])
  request.mockRejectedValueOnce(new Error('private'))
  await askToWithdraw()
  const dialog = document.querySelector('[role=alertdialog]')!
  expect(dialog.textContent).toContain('Epolia conserve le texte')
  Array.from(dialog.querySelectorAll('button'))
    .find((b) => b.textContent?.trim() === 'Retirer')!
    .click()
  await flushPromises()
  await field().setValue('Autre')
  expect(view.text()).toContain('Retrait non confirmé')
  request.mockImplementationOnce(async () => Response.json(outgoing(key(), 'Autre')))
  await submit()
  expect(view.text()).toContain('Retrait non confirmé')
  expect(view.text()).not.toContain('private')
})

it('closes the withdrawal confirmation on expiry without requesting a removal', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  const { view, request, askToWithdraw } = await setup([outgoing(old)])
  await askToWithdraw()
  expect(document.querySelector('[role=alertdialog]')).toBeTruthy()
  await vi.advanceTimersByTimeAsync(900001)
  await flushPromises()
  expect(document.querySelector('[role=alertdialog]')).toBeNull()
  expect(view.text()).toContain('Le délai pour retirer ce message est passé.')
  expect(view.get('ol').text()).toContain('Bonjour')
  expect(request).toHaveBeenCalledTimes(1)
})
