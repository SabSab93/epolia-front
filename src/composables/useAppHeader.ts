import type { AccountMenuLinkTypes } from '@/domains/auth/models/types/accountMenuLink.type'
import { computed } from 'vue'
import { customerEntry, studentEntry } from '@/domains/auth/accountRole'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { firstStudentStepDestination } from '@/domains/onboarding/studentSteps'

function replayLink(label: string): AccountMenuLinkTypes {
  return { label, to: { ...firstStudentStepDestination(), query: { recommencer: '1' } } }
}

export function useAppHeader(onStudentDashboard: () => boolean | undefined) {
  const auth = useAuthStore()
  const links = computed(() => {
    const user = auth.user
    const links: AccountMenuLinkTypes[] = []
    if (!user) return links
    if (!user.emailVerified) {
      links.push({ label: 'Confirmer mon adresse e-mail', to: { name: 'email-verification' } })
      return links
    }

    if (!user.roles.includes(AccountRoleEnum.Student)) return links
    if (auth.activeProfile === AccountRoleEnum.Customer) {
      links.push({ label: 'Passer au profil étudiant', to: studentEntry })
      return links
    }
    const dashboard = onStudentDashboard()
    if (!dashboard) {
      links.push({ label: 'Mon tableau de bord', to: { name: 'student-dashboard' } })
      links.push({ label: 'Mon parcours étudiant', to: { name: 'student-resume' } })
      if (import.meta.env.DEV) links.push(replayLink('Refaire le parcours étudiant (dev)'))
    }
    if (user.roles.includes(AccountRoleEnum.Customer)) {
      links.push({ label: 'Passer au profil particulier', to: customerEntry })
    } else {
      links.push({
        label: 'M’inscrire comme particulier',
        to: { name: 'additional-role', params: { role: AccountRoleEnum.Customer } },
      })
    }
    if (import.meta.env.DEV && dashboard) links.push(replayLink('Refaire le parcours (dev)'))
    return links
  })

  return { links }
}
