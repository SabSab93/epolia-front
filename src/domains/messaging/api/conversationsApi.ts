import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import type { IConversationDto } from '@/domains/messaging/models/dtos/conversation.dto'
import type { IInboxConversationDto } from '@/domains/messaging/models/dtos/inboxConversation.dto'
import type { IMessageDto } from '@/domains/messaging/models/dtos/message.dto'
import { isUuid } from '@/shared/lib/isUuid'

export async function openConversation(
  studentId: string,
  signal: AbortSignal,
): Promise<IConversationDto> {
  if (!isUuid(studentId)) throw new Error('Invalid student')
  const response = await useAuthStore().authenticatedFetch('/api/conversations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ studentId }),
    signal,
  })
  return readConversation(await response.json(), AccountRoleEnum.Customer)
}

function isActivityDate(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value
  )
}

function readConversation(data: unknown, role: AccountRoleEnum): IConversationDto {
  if (!data || typeof data !== 'object') throw new Error('Invalid conversation')
  const { id, updatedAt, status, counterpart } = data as Partial<IConversationDto>
  const expected = role === AccountRoleEnum.Customer ? 'STUDENT' : 'CUSTOMER'
  if (
    !isUuid(id) ||
    (status !== 'OPEN' &&
      status !== 'ACCOUNT_SUSPENDED' &&
      status !== 'EXCHANGES_SUSPENDED' &&
      status !== 'UNAVAILABLE') ||
    !isActivityDate(updatedAt) ||
    counterpart?.role !== expected
  )
    throw new Error('Invalid conversation')

  // Never reuse the public profile's name for an unavailable participant.
  const firstName = status === 'OPEN' ? counterpart.firstName : null
  if (firstName !== null && (typeof firstName !== 'string' || !firstName.trim())) {
    throw new Error('Invalid recipient')
  }
  return { id, updatedAt, status, counterpart: { role: expected, firstName } }
}

function inboxItem(data: unknown, role: AccountRoleEnum): IInboxConversationDto {
  const item = readConversation(data, role)
  const { preview } = data as { preview?: unknown }
  if (!item.counterpart.firstName || !preview || typeof preview !== 'object') return item
  const { withdrawn, mine, text } = preview as Record<string, unknown>
  if (withdrawn === true) return { ...item, preview: { withdrawn: true } }
  if (
    withdrawn !== false ||
    typeof mine !== 'boolean' ||
    typeof text !== 'string' ||
    !text.trim() ||
    Array.from(text).length > 121
  )
    return item
  return { ...item, preview: { withdrawn: false, mine, text } }
}

export async function loadInbox(role: AccountRoleEnum, cursor: string | null, signal: AbortSignal) {
  const query = new URLSearchParams({ role })
  if (cursor) query.set('cursor', cursor)
  const response = await useAuthStore().authenticatedFetch(`/api/conversations?${query}`, {
    signal,
  })
  const page: unknown = await response.json()
  if (!page || typeof page !== 'object') throw new Error('Invalid inbox')
  const { items, nextCursor } = page as Record<string, unknown>
  if (!Array.isArray(items) || items.length > 20) throw new Error('Invalid inbox')
  const conversations = items.map((item) => inboxItem(item, role))
  const last = conversations.at(-1)
  if (
    nextCursor !== null &&
    (typeof nextCursor !== 'string' ||
      nextCursor === cursor ||
      !last ||
      nextCursor !== last.updatedAt + '_' + last.id)
  )
    throw new Error('Invalid cursor')
  return { items: conversations, nextCursor }
}

function readMessage(value: unknown): IMessageDto {
  if (!value || typeof value !== 'object') throw new Error('Invalid message')
  const { id, createdAt, mine, deletedAt, content, withdrawUntil } = value as Record<
    string,
    unknown
  >
  if (
    !isUuid(id) ||
    typeof mine !== 'boolean' ||
    typeof createdAt !== 'string' ||
    !Number.isFinite(Date.parse(createdAt))
  )
    throw new Error('Invalid message')
  // Only an explicit null means that a message is still visible.
  if (deletedAt !== null) {
    if (!isActivityDate(deletedAt)) throw new Error('Invalid withdrawal')
    return { id, createdAt, mine, content: null }
  }
  if (typeof content !== 'string' || !content.trim()) throw new Error('Missing message')
  const message: IMessageDto = { id, createdAt, mine, content }
  if (mine && isActivityDate(withdrawUntil)) message.withdrawUntil = withdrawUntil
  // A read receipt is optional. Never infer one from activity or delivery.
  if (
    'readAt' in value &&
    mine &&
    isActivityDate(value.readAt) &&
    Date.parse(value.readAt) >= Date.parse(createdAt)
  ) {
    message.readAt = value.readAt
  }
  return message
}

function messagePath(id: string) {
  if (!isUuid(id)) throw new Error('Invalid conversation ID')
  return `/api/conversations/${id.toLowerCase()}/messages` as const
}

function readPage(page: object) {
  const { items, nextCursor } = page as Record<string, unknown>
  if (!Array.isArray(items) || items.length > 20) throw new Error('Invalid messages')
  const messages = items.map(readMessage)
  if (nextCursor !== null && (!isUuid(nextCursor) || nextCursor !== messages[0]?.id))
    throw new Error('Invalid cursor')
  if (new Set(messages.map((message) => message.id)).size !== messages.length)
    throw new Error('Duplicate message')
  if (
    messages.some(
      (message, i) =>
        i > 0 && Date.parse(message.createdAt) < Date.parse(messages[i - 1]!.createdAt),
    )
  )
    throw new Error('Invalid message order')
  return { messages, nextCursor }
}

export async function loadPreviousMessages(
  id: string,
  role: AccountRoleEnum,
  cursor: string,
  signal: AbortSignal,
) {
  if (!isUuid(cursor)) throw new Error('Invalid message ID')
  const response = await useAuthStore().authenticatedFetch(
    `${messagePath(id)}?role=${role}&cursor=${cursor}`,
    { signal },
  )
  const page: unknown = await response.json()
  if (!page || typeof page !== 'object') throw new Error('Invalid message page')
  return readPage(page)
}

export async function sendMessage(
  id: string,
  role: AccountRoleEnum,
  key: string,
  content: string,
  signal: AbortSignal,
) {
  const response = await useAuthStore().authenticatedFetch(`${messagePath(id)}?role=${role}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify({ content }),
    signal,
  })
  const message = readMessage(await response.json())
  // A retry can return a withdrawal. The draft must never restore its text.
  if (
    !message.mine ||
    message.id !== key ||
    (message.content !== null && message.content !== content)
  )
    throw new Error('Unexpected message')
  return message
}

export async function withdrawMessage(
  id: string,
  role: AccountRoleEnum,
  messageId: string,
  signal: AbortSignal,
) {
  if (!isUuid(messageId)) throw new Error('Invalid message ID')
  const response = await useAuthStore().authenticatedFetch(
    `${messagePath(id)}/${messageId}?role=${role}`,
    {
      method: 'DELETE',
      signal,
    },
  )
  if (response.status !== 204) throw new Error('Unexpected withdrawal')
}

export async function loadConversation(id: string, role: AccountRoleEnum, signal: AbortSignal) {
  if (!isUuid(id)) throw new Error('Invalid conversation ID')
  const auth = useAuthStore()
  const conversationId = id.toLowerCase()
  const path = `/api/conversations/${conversationId}` as const
  const response = await auth.authenticatedFetch(`${path}/messages?role=${role}`, { signal })
  const page: unknown = await response.json()
  if (!page || typeof page !== 'object') throw new Error('Invalid messages')
  let conversation: IInboxConversationDto
  if ('conversation' in page) {
    conversation = inboxItem(page.conversation, role)
  } else {
    // Older servers only expose the identity in the detail, without a preview.
    const detail = await auth.authenticatedFetch(`${path}?role=${role}`, { signal })
    conversation = readConversation(await detail.json(), role)
  }
  if (conversation.id !== conversationId) throw new Error('Unexpected conversation')
  const { messages: recent, nextCursor } = readPage(page)
  // Never render conflicting data or put it back in the inbox.
  const last = recent.at(-1)
  const { preview } = conversation
  if (
    preview &&
    (!last ||
      preview.withdrawn !== (last.content === null) ||
      (!preview.withdrawn && preview.mine !== last.mine))
  )
    throw new Error('Inconsistent message preview')
  return { conversation, messages: recent, nextCursor }
}
