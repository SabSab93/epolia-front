import { ref } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useActiveProfile } from '@/domains/auth/composables/useActiveProfile'

afterEach(() => {
  vi.unstubAllEnvs()
  sessionStorage.clear()
})

it('isolates the selected profile when the API changes in the same tab', async () => {
  const { Student, Customer } = AccountRoleEnum
  const user = ref({ id: 'same-id', email: null, emailVerified: true, roles: [Student, Customer] })
  useActiveProfile(user).selectProfile(Customer)
  vi.stubEnv('EPOLIA_SHARED_DEV', 'true')
  vi.resetModules()
  const dev = await import('@/domains/auth/composables/useActiveProfile')
  expect(dev.useActiveProfile(user).activeProfile.value).toBe(Student)
  expect(useActiveProfile(user).activeProfile.value).toBe(Customer)
})
