import type { AccountMenuLinkTypes } from '@/domains/auth/models/types/accountMenuLink.type'
import { computed } from 'vue'
import { customerEntry, studentEntry } from '@/domains/auth/accountRole'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { firstStudentStepDestination } from '@/domains/onboarding/studentSteps'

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
    if (!onStudentDashboard()) {
      links.push({ label: 'Mon tableau de bord', to: { name: 'student-dashboard' } })
      links.push({ label: 'Mon parcours étudiant', to: { name: 'student-resume' } })
      if (import.meta.env.DEV) {
        links.push({
          label: 'Refaire le parcours étudiant (dev)',
          to: { ...firstStudentStepDestination(), query: { recommencer: '1' } },
        })
      }
    }
    if (user.roles.includes(AccountRoleEnum.Customer)) {
      links.push({ label: 'Passer au profil particulier', to: customerEntry })
    } else {
      links.push({
        label: 'M’inscrire comme particulier',
        to: { name: 'additional-role', params: { role: AccountRoleEnum.Customer } },
      })
    }
    return links
  })

  return { links }
}
