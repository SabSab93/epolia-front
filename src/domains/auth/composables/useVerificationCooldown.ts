import { computed, onScopeDispose, ref, watch } from 'vue'
import { isVerificationDelay } from '@/domains/auth/api/authApi'
import { useAuthStore } from '@/domains/auth/stores/authStore'

export function useVerificationCooldown() {
  const auth = useAuthStore()
  const secondsLeft = ref(0)
  let timer: ReturnType<typeof setInterval> | undefined

  // Use elapsed time even after the app has spent time in the background.
  function tick() {
    secondsLeft.value = Math.max(0, Math.ceil((auth.verificationRetryAt - Date.now()) / 1000))
    if (!secondsLeft.value) clearInterval(timer)
  }
  watch(
    () => auth.verificationRetryAt,
    () => {
      clearInterval(timer)
      tick()
      if (secondsLeft.value) timer = setInterval(tick, 1000)
    },
    { immediate: true, flush: 'sync' },
  )
  onScopeDispose(() => clearInterval(timer))

  function applyRetryDelay(body: unknown) {
    if (typeof body !== 'object' || !body || !('retryAfterSeconds' in body)) return
    if (isVerificationDelay(body.retryAfterSeconds))
      auth.setVerificationDelay(body.retryAfterSeconds)
  }

  const countdown = computed(() => {
    const minutes = Math.floor(secondsLeft.value / 60)
    const seconds = String(secondsLeft.value % 60).padStart(2, '0')
    return `${minutes}:${seconds}`
  })

  return { secondsLeft, countdown, applyRetryDelay }
}
