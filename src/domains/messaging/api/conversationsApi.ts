import { useAuthStore } from '@/domains/auth/stores/authStore'
import type { IConversationDto } from '@/domains/messaging/models/dtos/conversation.dto'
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
  return readConversation(await response.json())
}

function readConversation(data: unknown): IConversationDto {
  if (!data || typeof data !== 'object') throw new Error('Invalid conversation')
  const { id, status, counterpart } = data as Partial<IConversationDto>
  if (
    !isUuid(id) ||
    (status !== 'OPEN' &&
      status !== 'ACCOUNT_SUSPENDED' &&
      status !== 'EXCHANGES_SUSPENDED' &&
      status !== 'UNAVAILABLE') ||
    counterpart?.role !== 'STUDENT'
  )
    throw new Error('Invalid conversation')

  // Never reuse the public profile's name for an unavailable participant.
  const firstName = status === 'OPEN' ? counterpart.firstName : null
  if (firstName !== null && (typeof firstName !== 'string' || !firstName.trim())) {
    throw new Error('Invalid recipient')
  }
  return { id, status, counterpart: { role: 'STUDENT', firstName } }
}

function readMessage(value: unknown): IMessageDto {
  if (!value || typeof value !== 'object') throw new Error('Invalid message')
  const { id, createdAt, mine, deletedAt, content } = value as Record<string, unknown>
  if (
    !isUuid(id) ||
    typeof mine !== 'boolean' ||
    typeof createdAt !== 'string' ||
    !Number.isFinite(Date.parse(createdAt))
  )
    throw new Error('Invalid message')
  // Only an explicit null means that a message is still visible.
  if (deletedAt !== null) return { id, createdAt, mine, content: null }
  if (typeof content !== 'string' || !content.trim()) throw new Error('Missing message')
  // A read receipt is optional. Never infer one from activity or delivery.
  const readAt = 'readAt' in value ? value.readAt : undefined
  if (
    mine &&
    typeof readAt === 'string' &&
    Date.parse(readAt) >= Date.parse(createdAt) &&
    new Date(readAt).toISOString() === readAt
  ) {
    return { id, createdAt, mine, content, readAt }
  }
  return { id, createdAt, mine, content }
}

export async function loadConversation(id: string, signal: AbortSignal) {
  if (!isUuid(id)) throw new Error('Invalid conversation ID')
  const auth = useAuthStore()
  const conversationId = id.toLowerCase()
  const path = `/api/conversations/${conversationId}` as const
  const [detail, messages] = await Promise.all([
    auth.authenticatedFetch(`${path}?role=CUSTOMER`, { signal }),
    auth.authenticatedFetch(`${path}/messages?role=CUSTOMER`, { signal }),
  ])
  const conversation = readConversation(await detail.json())
  const page: unknown = await messages.json()
  if (conversation.id !== conversationId || !page || typeof page !== 'object')
    throw new Error('Unexpected conversation')
  const { items, nextCursor } = page as Record<string, unknown>
  if (!Array.isArray(items) || items.length > 20 || (nextCursor !== null && !isUuid(nextCursor))) {
    throw new Error('Invalid messages')
  }
  const recent = items.map(readMessage)
  if (new Set(recent.map((message) => message.id)).size !== recent.length)
    throw new Error('Duplicate message')
  return { conversation, messages: recent, hasEarlier: nextCursor !== null }
}
