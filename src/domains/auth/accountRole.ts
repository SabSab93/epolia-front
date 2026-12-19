import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'

export function parseAccountRole(value: unknown): AccountRoleEnum | undefined {
  return value === AccountRoleEnum.Customer || value === AccountRoleEnum.Student ? value : undefined
}

export const studentEntry = { name: 'student-resume', query: { entry: 'account' } }
export const customerEntry = { name: 'home', query: { profile: AccountRoleEnum.Customer } }

export function sessionDestination(profile: AccountRoleEnum | undefined, hasBothProfiles: boolean) {
  if (profile !== AccountRoleEnum.Student) return { name: 'home' }
  return hasBothProfiles ? studentEntry : { name: 'student-resume' }
}
