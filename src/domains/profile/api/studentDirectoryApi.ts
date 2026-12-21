import { readPublicIdentity } from '@/domains/profile/api/publicIdentity'
import type {
  IPublicServiceDto,
  IPublicStudentDto,
  IStudentPageDto,
  IStudentResultDto,
} from '@/domains/profile/models/dtos/studentDirectory.dto'
import { apiFetch, ApiError } from '@/shared/api/apiClient'

export function isStudentId(id: unknown): id is string {
  return (
    typeof id === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
  )
}

function readService(value: unknown): IPublicServiceDto {
  if (!value || typeof value !== 'object') throw new Error('Invalid public service')
  const { id, label, pricingType, priceCents } = value as Record<string, unknown>
  if (
    typeof id !== 'string' ||
    !/^hors-cesu-[1-9]\d*$/.test(id) ||
    typeof label !== 'string' ||
    !label.trim() ||
    (pricingType !== 'HOURLY' && pricingType !== 'FIXED') ||
    typeof priceCents !== 'number' ||
    !Number.isSafeInteger(priceCents) ||
    priceCents < 1
  )
    throw new Error('Invalid public service')
  return { id, label, pricingType, priceCents }
}

function readStudent(value: unknown): IStudentResultDto {
  if (!value || typeof value !== 'object') throw new Error('Invalid student result')
  const { userId, publicIdentity, services } = value as Record<string, unknown>
  if (!isStudentId(userId) || !Array.isArray(services) || !services.length)
    throw new Error('Invalid student result')
  const prices = services.map(readService)
  if (new Set(prices.map((price) => price.id)).size !== prices.length)
    throw new Error('Duplicate service')
  return { userId, publicIdentity: readPublicIdentity(publicIdentity), services: prices }
}

export async function loadStudentPage(
  signal: AbortSignal,
  cursor: string | null = null,
  query = '',
  bounds?: string,
): Promise<IStudentPageDto> {
  const params = new URLSearchParams()
  if (query) params.set('q', query)
  if (bounds) params.set('bbox', bounds)
  if (cursor) params.set('cursor', cursor)
  const path = '/api/student-profiles' + (params.size ? '?' + params : '')
  const response = await apiFetch(path, {
    signal,
    cache: 'no-store',
    credentials: 'omit',
  })
  const value: unknown = await response.json()
  if (!value || typeof value !== 'object') throw new Error('Invalid student page')
  const { items, nextCursor } = value as Record<string, unknown>
  if (
    !Array.isArray(items) ||
    items.length > 20 ||
    (nextCursor !== null && (typeof nextCursor !== 'string' || !nextCursor.trim()))
  ) {
    throw new Error('Invalid student page')
  }
  const students = items.map((item: unknown) => {
    const student = readStudent(item)
    const { education, cityCenter } = item as Record<string, unknown>
    if (cityCenter && typeof cityCenter === 'object') {
      const { longitude, latitude } = cityCenter as Record<string, unknown>
      if (
        typeof longitude === 'number' &&
        Math.abs(longitude) <= 180 &&
        typeof latitude === 'number' &&
        Math.abs(latitude) <= 90
      )
        student.cityCenter = { longitude, latitude }
    }
    if (typeof education === 'string' && education.trim()) student.education = education.trim()
    return student
  })
  if (new Set(students.map((student) => student.userId)).size !== students.length)
    throw new Error('Duplicate student')
  return { items: students, nextCursor }
}

export async function loadPublicStudent(
  userId: string,
  signal: AbortSignal,
): Promise<IPublicStudentDto | null> {
  if (!isStudentId(userId)) return null
  try {
    const response = await apiFetch('/api/users/' + userId + '/student-profile', {
      signal,
      cache: 'no-store',
      credentials: 'omit',
    })
    const value: unknown = await response.json()
    if (!value || typeof value !== 'object') throw new Error('Invalid public profile')
    const data = value as Record<string, unknown>
    const { description } = data
    if (
      data.status !== 'VISIBLE' ||
      data.userId !== userId.toLowerCase() ||
      typeof description !== 'string' ||
      !description.trim()
    )
      throw new Error('Invalid public profile')
    if (!('publicIdentity' in data) && !('services' in data)) {
      return { userId: userId.toLowerCase(), publicIdentity: null, services: [], description }
    }
    return { ...readStudent(data), description }
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}
