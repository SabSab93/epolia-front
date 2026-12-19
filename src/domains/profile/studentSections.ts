import type { LocationQuery } from 'vue-router'

export function studentSectionLink(name: string, fromProfile = false) {
  return fromProfile ? { name, query: { from: 'profile' } } : { name }
}

export function studentSectionOrigin(query: LocationQuery) {
  return query.from === 'profile'
    ? { to: { name: 'student-profile' }, label: 'Retour à mon profil' }
    : { to: { name: 'student-dashboard' }, label: 'Retour au tableau de bord' }
}
