import type { UserRoleType } from '@/domains/auth/models/types/userRole.type'

export interface AuthUserType {
  id: string
  email: string | null
  emailVerified: boolean
  verificationRetryAfterSeconds?: number
  roles: UserRoleType[]
}
