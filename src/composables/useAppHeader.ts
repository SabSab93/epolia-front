import type { AccountMenuLinkTypes } from '@/domains/auth/models/types/accountMenuLink.type'
import { computed } from 'vue'
import { customerEntry } from '@/domains/auth/accountRole'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { firstStudentStepDestination } from '@/domains/onboarding/studentSteps'

export function useAppHeader() {
  const auth = useAuthStore()
  const links = computed(() => {
    const links: AccountMenuLinkTypes[] = []
    if (auth.activeProfile !== AccountRoleEnum.Student) return links
    if (auth.hasBothProfiles) {
      links.push({ label: 'Passer au profil particulier', to: customerEntry })
    } else {
      links.push({
        label: 'M’inscrire comme particulier',
        to: { name: 'additional-role', params: { role: AccountRoleEnum.Customer } },
      })
    }
    if (import.meta.env.DEV) {
      links.push({
        label: 'Refaire le parcours (dev)',
        to: { ...firstStudentStepDestination(), query: { recommencer: '1' } },
      })
    }
    return links
  })

  return { links }
}
