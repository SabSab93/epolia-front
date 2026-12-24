import { computed, ref, watch, type Ref } from 'vue'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import type { AuthUserType } from '@/domains/auth/models/types/authUser.type'

// Only the non-default choice needs to survive a reload of this tab.
const customerKey = import.meta.env.EPOLIA_SHARED_DEV
  ? 'epolia.dev.customer-profile'
  : 'epolia.customer-profile'

function readCustomerId() {
  try {
    return sessionStorage.getItem(customerKey)
  } catch {
    return null
  }
}

export function useActiveProfile(user: Ref<AuthUserType | null>) {
  const hasStudent = computed(
    () => !!user.value?.emailVerified && user.value.roles.includes(AccountRoleEnum.Student),
  )
  const hasCustomer = computed(
    () => !!user.value?.emailVerified && user.value.roles.includes(AccountRoleEnum.Customer),
  )
  const hasBothProfiles = computed(() => hasStudent.value && hasCustomer.value)
  const customerId = ref(readCustomerId())

  const activeProfile = computed(() => {
    if (hasCustomer.value && (!hasStudent.value || customerId.value === user.value?.id))
      return AccountRoleEnum.Customer
    if (hasStudent.value) return AccountRoleEnum.Student
    return undefined
  })

  function resetProfile() {
    customerId.value = null
    try {
      sessionStorage.removeItem(customerKey)
    } catch {
      // The in-memory choice is already cleared.
    }
  }

  watch(
    [() => user.value?.id, hasBothProfiles],
    ([id, both]) => {
      if (customerId.value && (!both || customerId.value !== id)) resetProfile()
    },
    { flush: 'sync' },
  )

  function selectProfile(role: AccountRoleEnum) {
    if (!hasBothProfiles.value || !user.value || role === activeProfile.value) return
    if (role === AccountRoleEnum.Student) return resetProfile()
    if (role !== AccountRoleEnum.Customer) return
    customerId.value = user.value.id
    try {
      sessionStorage.setItem(customerKey, customerId.value)
    } catch {
      // Switching still works when storage is disabled.
    }
  }

  return { activeProfile, hasBothProfiles, selectProfile, resetProfile }
}
