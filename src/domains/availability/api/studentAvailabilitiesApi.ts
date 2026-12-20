import { useAuthStore } from '@/domains/auth/stores/authStore'
import {
  addDays,
  countedWeeks,
  filledWeeks,
  startOfWeek,
} from '@/domains/availability/availabilityDates'
import type {
  IAvailabilityTimes,
  IStudentAvailabilityDto,
} from '@/domains/availability/models/dtos/studentAvailability.dto'

const ownPath = '/api/student-availabilities/me'

function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

function availability(value: unknown): IStudentAvailabilityDto {
  if (
    !value ||
    typeof value !== 'object' ||
    !('id' in value) ||
    typeof value.id !== 'string' ||
    !('startsAt' in value) ||
    !isIsoDate(value.startsAt) ||
    !('endsAt' in value) ||
    !isIsoDate(value.endsAt)
  ) {
    throw new Error('Créneau inattendu.')
  }
  return { id: value.id, startsAt: value.startsAt, endsAt: value.endsAt }
}

// Instants are sent in UTC: the API accepts Z and the moment stays the same.
function timesBody({ startsAt, endsAt }: IAvailabilityTimes) {
  return JSON.stringify({ startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() })
}

const jsonHeaders = { 'Content-Type': 'application/json' }

/** Slots that overlap [from, to). The API accepts at most 31 days. */
export async function loadAvailabilities(
  from: Date,
  to: Date,
  signal: AbortSignal,
): Promise<IStudentAvailabilityDto[]> {
  const query = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() })
  const response = await useAuthStore().authenticatedFetch(`${ownPath}?${query}`, { signal })
  const body: unknown = await response.json()
  if (!Array.isArray(body)) throw new Error('Créneaux inattendus.')
  return body.map(availability)
}

export async function loadFilledWeeks(signal: AbortSignal, now = new Date()): Promise<number> {
  const end = addDays(startOfWeek(now), countedWeeks * 7)
  return filledWeeks(await loadAvailabilities(now, end, signal), now)
}

export async function createAvailability(
  times: IAvailabilityTimes,
  signal?: AbortSignal,
): Promise<IStudentAvailabilityDto> {
  const response = await useAuthStore().authenticatedFetch(ownPath, {
    method: 'POST',
    headers: jsonHeaders,
    body: timesBody(times),
    signal,
  })
  return availability(await response.json())
}

export async function updateAvailability(
  id: string,
  times: IAvailabilityTimes,
  signal?: AbortSignal,
): Promise<IStudentAvailabilityDto> {
  const response = await useAuthStore().authenticatedFetch(
    `/api/student-availabilities/${encodeURIComponent(id)}`,
    { method: 'PATCH', headers: jsonHeaders, body: timesBody(times), signal },
  )
  return availability(await response.json())
}

export async function deleteAvailability(id: string, signal?: AbortSignal): Promise<void> {
  await useAuthStore().authenticatedFetch(`/api/student-availabilities/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    signal,
  })
}
