import type { RouteMeta, RouteLocationNormalized } from 'vue-router'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import type { AuthUserType } from '@/domains/auth/models/types/authUser.type'

export function privateRedirect(
  name: RouteLocationNormalized['name'],
  meta: RouteMeta,
  user: AuthUserType | null,
) {
  if (!meta.requiresAuth) return
  if (!user) return 'login'
  if (name !== 'email-verification' && !user.emailVerified) return 'email-verification'
  if (meta.studentOnly && !user.roles.includes(AccountRoleEnum.Student)) return 'home'
  if (meta.customerOnly && !user.roles.includes(AccountRoleEnum.Customer)) return 'home'
}
