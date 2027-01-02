const clock = new Intl.DateTimeFormat('fr-FR', { timeStyle: 'short' })
const weekday = new Intl.DateTimeFormat('fr-FR', { weekday: 'long' })
const calendar = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short' })
const full = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' })

// Compare local calendar days even across a daylight-saving transition.
function day(date: Date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
}
export function inboxDate(activity: string, now = new Date()) {
  const date = new Date(activity)
  const days = (day(now) - day(date)) / 86400000
  let short = calendar.format(date)
  if (days === 0) short = clock.format(date)
  else if (days === 1) short = 'Hier'
  else if (days > 1 && days < 7) short = weekday.format(date)
  return { short, full: full.format(date) }
}
