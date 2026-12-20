import type {
  IAvailabilityTimes,
  IStudentAvailabilityDto,
} from '@/domains/availability/models/dtos/studentAvailability.dto'

// Dates in the device's time zone: the student enters local times for a
// chosen day; the API receives and returns instants.

/** Monday at 00:00 of the week containing `date`, local time. */
export function startOfWeek(date: Date): Date {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
  return monday
}

/** Same local time, `days` calendar days later (a DST day is not 24 h long). */
export function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

/** Local calendar day, as YYYY-MM-DD. */
export function dayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/** Local time, as HH:MM (24 h). */
export function timeOf(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${hours}:${minutes}`
}

/**
 * The instant at `time` (HH:MM) on the local `day`, or null if that time
 * does not exist that day (skipped by the switch to summer time).
 */
export function atTime(day: Date, time: string): Date | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time)
  if (!match) return null
  const instant = new Date(
    day.getFullYear(),
    day.getMonth(),
    day.getDate(),
    Number(match[1]),
    Number(match[2]),
  )
  return timeOf(instant) === time ? instant : null
}

/** "mardi 2 décembre", in French, local time. */
export function dayLabel(date: Date): string {
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date)
}

/**
 * The slot entered on `day` from `start` to `end` (HH:MM), or the reason it
 * cannot be saved. An end at 00:00 is midnight. The API refuses the same
 * cases; checking here keeps the message next to the fields.
 */
export function slotTimes(
  day: Date,
  start: string,
  end: string,
  now: Date,
): IAvailabilityTimes | { error: string } {
  if (!start || !end) return { error: 'Indiquez l’heure de début et l’heure de fin.' }
  if (start === end) return { error: 'L’heure de fin doit être différente de l’heure de début.' }
  if (end < start && end !== '00:00') {
    return { error: 'L’heure de fin doit être après l’heure de début.' }
  }
  const startsAt = atTime(day, start)
  const endsAt = atTime(end === '00:00' ? addDays(day, 1) : day, end)
  if (!startsAt || !endsAt) {
    return { error: 'Cette heure n’existe pas ce jour-là (passage à l’heure d’été).' }
  }
  if (endsAt.getTime() - startsAt.getTime() > 24 * 3_600_000) {
    return { error: 'Un créneau dure au plus 24 heures.' }
  }
  if (endsAt <= now) return { error: 'Ce créneau est déjà passé.' }
  return { startsAt, endsAt }
}

export const countedWeeks = 4

export function filledWeeks(slots: IStudentAvailabilityDto[], now: Date): number {
  const end = addDays(startOfWeek(now), countedWeeks * 7)
  const weeks = new Set<string>()
  for (const slot of slots) {
    const startsAt = new Date(slot.startsAt)
    if (new Date(slot.endsAt) <= now || startsAt >= end) continue
    weeks.add(dayKey(startOfWeek(startsAt < now ? now : startsAt)))
  }
  return weeks.size
}
