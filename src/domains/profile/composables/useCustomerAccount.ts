import { computed, ref, watch } from 'vue'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { loadAccountIdentity } from '@/domains/profile/api/accountIdentityApi'
import type { IAccountIdentityDto } from '@/domains/profile/models/dtos/accountIdentity.dto'

export function useCustomerAccount() {
  const auth = useAuthStore()
  const identity = ref<IAccountIdentityDto | null>(null)
  const loading = ref(false)
  const failed = ref(false)
  const attempt = ref(0)
  const customerId = computed(() => {
    const user = auth.user
    return user?.emailVerified && user.roles.includes(AccountRoleEnum.Customer) ? user.id : null
  })
  const isStudent = computed(() => auth.user?.roles.includes(AccountRoleEnum.Student))

  watch(
    [customerId, attempt],
    async ([id], _, onCleanup) => {
      identity.value = null
      failed.value = false
      loading.value = Boolean(id)
      if (!id) return

      const request = new AbortController()
      onCleanup(() => request.abort())
      try {
        const result = await loadAccountIdentity(id, request.signal)
        if (!request.signal.aborted) identity.value = result
      } catch {
        if (!request.signal.aborted) failed.value = true
      } finally {
        if (!request.signal.aborted) loading.value = false
      }
    },
    { immediate: true },
  )

  const names = computed(() => [identity.value?.firstName, identity.value?.lastName])
  const fullName = computed(() => names.value.filter(Boolean).join(' '))
  const initials = computed(() =>
    names.value
      .map((name) => Array.from(name ?? '')[0])
      .join('')
      .toUpperCase(),
  )

  return {
    fullName,
    initials,
    isStudent,
    loading,
    failed,
    retry: () => {
      attempt.value++
    },
  }
}
