// Fixed zone so the daylight saving cases are reproducible on any machine.
process.env.TZ = 'Europe/Paris'

import { expect, it } from 'vitest'
import {
  addDays,
  atTime,
  dayKey,
  dayLabel,
  filledWeeks,
  slotTimes,
  startOfWeek,
  timeOf,
} from '@/domains/availability/availabilityDates'

it.each([
  ['2026-12-07T10:00:00', '2026-12-07'], // Monday
  ['2026-12-13T23:30:00', '2026-12-07'], // Sunday evening
  ['2027-01-01T08:00:00', '2026-12-28'], // week across two years
])('starts the week of %s on Monday %s at midnight', (date, monday) => {
  const start = startOfWeek(new Date(date))
  expect(dayKey(start)).toBe(monday)
  expect(timeOf(start)).toBe('00:00')
})

it('moves by calendar days across the switch to summer time', () => {
  const monday = startOfWeek(new Date('2030-03-28T12:00:00'))
  const nextMonday = addDays(monday, 7)
  expect(dayKey(nextMonday)).toBe('2030-04-01')
  expect(timeOf(nextMonday)).toBe('00:00')
  // That week lasts 167 hours, not 168.
  expect((nextMonday.getTime() - monday.getTime()) / 3_600_000).toBe(167)
})

it('turns a local day and time into the right instant, winter and summer', () => {
  expect(atTime(new Date(2026, 11, 7), '14:00')?.toISOString()).toBe('2026-12-07T13:00:00.000Z')
  expect(atTime(new Date(2027, 5, 7), '14:00')?.toISOString()).toBe('2027-06-07T12:00:00.000Z')
})

it('rejects a time skipped by the switch to summer time, and invalid times', () => {
  const switchDay = new Date(2030, 2, 31)
  expect(atTime(switchDay, '02:30')).toBeNull()
  expect(atTime(switchDay, '03:00')?.toISOString()).toBe('2030-03-31T01:00:00.000Z')
  expect(atTime(switchDay, '24:00')).toBeNull()
  expect(atTime(switchDay, '9:00')).toBeNull()
  expect(atTime(switchDay, '')).toBeNull()
})

it('reads an instant from the API as a local time', () => {
  expect(timeOf(new Date('2026-12-07T13:00:00.000Z'))).toBe('14:00')
  expect(dayKey(new Date('2026-12-07T23:30:00.000Z'))).toBe('2026-12-08')
})

const now = new Date('2026-12-01T10:00:00')

it('builds a slot on the chosen day', () => {
  expect(slotTimes(new Date('2026-12-02T00:00:00'), '09:00', '12:30', now)).toEqual({
    startsAt: new Date('2026-12-02T09:00:00'),
    endsAt: new Date('2026-12-02T12:30:00'),
  })
})

it('ends at midnight when the end is 00:00', () => {
  expect(slotTimes(new Date('2026-12-31T00:00:00'), '20:00', '00:00', now)).toEqual({
    startsAt: new Date('2026-12-31T20:00:00'),
    endsAt: new Date('2027-01-01T00:00:00'),
  })
})

it.each([
  ['', '12:00', 'Indiquez l’heure de début et l’heure de fin.'],
  ['09:00', '09:00', 'L’heure de fin doit être différente de l’heure de début.'],
  ['16:00', '14:00', 'L’heure de fin doit être après l’heure de début.'],
])('refuses %s → %s', (start, end, error) => {
  expect(slotTimes(new Date('2026-12-02T00:00:00'), start, end, now)).toEqual({ error })
})

it('refuses a time skipped by the switch to summer time', () => {
  expect(slotTimes(new Date('2027-03-28T00:00:00'), '02:30', '05:00', now)).toEqual({
    error: 'Cette heure n’existe pas ce jour-là (passage à l’heure d’été).',
  })
})

it('refuses a night longer than 24 hours when the clocks go back', () => {
  // 2027-10-31 at 03:00 the clocks go back to 02:00: 00:30 → midnight lasts 24 h 30.
  expect(slotTimes(new Date('2027-10-31T00:00:00'), '00:30', '00:00', now)).toEqual({
    error: 'Un créneau dure au plus 24 heures.',
  })
})

it('refuses a slot that is already over', () => {
  expect(slotTimes(new Date('2026-12-01T00:00:00'), '08:00', '10:00', now)).toEqual({
    error: 'Ce créneau est déjà passé.',
  })
})

it('names the day in French', () => {
  expect(dayLabel(new Date('2026-12-02T00:00:00'))).toBe('mercredi 2 décembre')
})

function slot(startsAt: string, endsAt: string) {
  return {
    id: startsAt,
    startsAt: new Date(startsAt).toISOString(),
    endsAt: new Date(endsAt).toISOString(),
  }
}

it('counts the weeks holding an upcoming slot among this week and the next three', () => {
  const now = new Date('2026-12-09T12:00:00')
  const slots = [
    slot('2026-12-08T09:00:00', '2026-12-08T11:00:00'),
    slot('2026-12-09T10:00:00', '2026-12-09T14:00:00'),
    slot('2026-12-11T09:00:00', '2026-12-11T12:00:00'),
    slot('2026-12-15T09:00:00', '2026-12-15T12:00:00'),
    slot('2026-12-16T09:00:00', '2026-12-16T12:00:00'),
    slot('2027-01-03T22:00:00', '2027-01-04T02:00:00'),
    slot('2027-01-04T09:00:00', '2027-01-04T12:00:00'),
  ]

  expect(filledWeeks(slots, now)).toBe(3)
  expect(filledWeeks(slots.slice(0, 1), now)).toBe(0)
  expect(filledWeeks([], now)).toBe(0)
})
