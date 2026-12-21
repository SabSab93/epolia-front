import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import {
  activateRole as activateRoleRequest,
  changePassword as changePasswordRequest,
  correctEmail as correctEmailRequest,
  fetchCurrentUser,
  login as loginRequest,
  register as registerRequest,
  requestVerificationCode,
  verifyEmailCode as verifyEmailCodeRequest,
} from '@/domains/auth/api/authApi'
import { useActiveProfile } from '@/domains/auth/composables/useActiveProfile'
import type { AuthSessionDto } from '@/domains/auth/models/dtos/authSession.dto'
import type { IChangePasswordInputDto } from '@/domains/auth/models/dtos/changePasswordInput.dto'
import type { LoginInputDto } from '@/domains/auth/models/dtos/loginInput.dto'
import type { RegisterInputDto } from '@/domains/auth/models/dtos/registerInput.dto'
import type { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import type { AuthUserType } from '@/domains/auth/models/types/authUser.type'
import type { SessionClearReasonType } from '@/domains/auth/models/types/sessionClearReason.type'
import type { SessionStatusType } from '@/domains/auth/models/types/sessionStatus.type'
import { readAccessToken, writeAccessToken } from '@/domains/auth/stores/sessionStorage'
import { ApiError, apiFetch } from '@/shared/api/apiClient'

// One rule for every account request: 401 ends the session, and a 403 means the account
// can no longer use it. A locked e-mail verification is a 403 too, but the session stays valid.
function sessionEndReason(error: unknown): SessionClearReasonType | undefined {
  if (!(error instanceof ApiError)) return undefined
  if (error.status === 401) return 'expired'
  if (error.status === 403 && error.code !== 'EMAIL_VERIFICATION_LOCKED') return 'forbidden'
  return undefined
}

function ensureNotAborted(signal: AbortSignal) {
  if (signal.aborted) throw new DOMException('Authentication cancelled', 'AbortError')
}

export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUserType | null>(null)
  const { activeProfile, hasBothProfiles, selectProfile, resetProfile } = useActiveProfile(user)
  const status = ref<SessionStatusType>('idle')
  const removalFailed = ref(false)
  const persistenceFailed = ref(false)
  // One-time prefill between public screens. Never write it to browser history.
  const recoveryEmail = ref('')
  const invalidResetLink = ref(false)
  const passwordReset = ref(false)
  // Result of the last confirmation e-mail request; undefined when unknown (e.g. after login).
  const verificationEmailSent = ref<boolean>()
  const verificationRetryAt = ref(0)

  function setVerificationDelay(seconds: number) {
    verificationRetryAt.value = seconds > 0 ? Date.now() + seconds * 1000 : 0
  }

  function updateUser(current: AuthUserType) {
    if (user.value?.email !== current.email || current.emailVerified) {
      verificationEmailSent.value = undefined
      setVerificationDelay(0)
    }
    if (current.verificationRetryAfterSeconds) {
      setVerificationDelay(current.verificationRetryAfterSeconds)
    }
    user.value = current
  }

  function recordDelivery(sent?: boolean) {
    verificationEmailSent.value = sent
    setVerificationDelay(sent ? 60 : 0)
  }

  const isAuthenticated = computed(() => user.value !== null)

  // Keep only the confirmed user in shared reactive state. The token stays private.
  let accessToken: string | null = null
  let storageRead = false
  let storageQueue = Promise.resolve()
  const restoration = shallowRef<{ controller: AbortController; result: Promise<void> }>()
  const isRestoring = computed(() => restoration.value !== undefined)
  let credentials: AbortController | undefined
  let sessionWrite: Promise<unknown> | undefined
  let passwordChanged = false

  function persistToken(token: string | null) {
    // A logout queued during a native write must remove what that write just saved.
    const write = storageQueue.then(() => writeAccessToken(token))
    storageQueue = write.catch(() => {})
    return write
  }

  function cancelRestoration() {
    restoration.value?.controller.abort()
    restoration.value = undefined
  }

  function clearSession(reason: SessionClearReasonType) {
    cancelRestoration()
    passwordChanged = false
    accessToken = null
    storageRead = true
    resetProfile()
    user.value = null
    persistenceFailed.value = false
    recordDelivery()
    status.value = reason
    return persistToken(null).then(
      () => {
        removalFailed.value = false
      },
      () => {
        removalFailed.value = true
      },
    )
  }

  async function verifySession(signal: AbortSignal) {
    try {
      if (!storageRead) {
        const storedToken = await readAccessToken()
        if (signal.aborted) return
        accessToken = storedToken
        storageRead = true
      }

      if (!accessToken) {
        if (status.value === 'idle' || status.value === 'unavailable') {
          status.value = 'anonymous'
        }
        return
      }

      const verifiedUser = await fetchCurrentUser(accessToken, signal)
      if (signal.aborted) return
      updateUser(verifiedUser)
      status.value = 'authenticated'
    } catch (error) {
      if (signal.aborted) return

      const reason = sessionEndReason(error)
      if (reason) {
        await clearSession(reason)
      } else if (user.value) {
        // A session the server already confirmed in this run stays usable during a network
        // failure (e.g. right after registration): the next request reports an invalid token.
        status.value = 'authenticated'
      } else {
        status.value = 'unavailable'
      }
    }
  }

  async function restore() {
    // Wait for the new session rather than validating the token it replaces.
    if (sessionWrite) await sessionWrite
    if (restoration.value) return restoration.value.result

    const controller = new AbortController()
    const result = verifySession(controller.signal).finally(() => {
      if (restoration.value?.controller === controller) restoration.value = undefined
    })
    restoration.value = { controller, result }
    return result
  }

  async function authenticate(
    request: (signal: AbortSignal) => Promise<AuthSessionDto>,
    action: 'sign-in' | 'change-password' = 'sign-in',
  ) {
    if (credentials) throw new Error('Authentication already in progress')

    const controller = new AbortController()
    credentials = controller
    try {
      const session = await request(controller.signal)
      ensureNotAborted(controller.signal)

      cancelRestoration()
      const write = persistToken(session.accessToken)
        .then(
          () => true,
          () => false,
        )
        .then(async (saved) => {
          ensureNotAborted(controller.signal)
          if (!saved) {
            // Avoid restoring a previous account after a failed token replacement.
            const removed = await persistToken(null).then(
              () => true,
              () => false,
            )
            ensureNotAborted(controller.signal)
            removalFailed.value = !removed
          } else {
            removalFailed.value = false
          }
          accessToken = session.accessToken
          storageRead = true
          passwordChanged = action === 'change-password'
          if (!passwordChanged) resetProfile()
          user.value = session.user
          recordDelivery(session.emailVerificationSent)
          status.value = 'authenticated'
          persistenceFailed.value = !saved
        })
      sessionWrite = write.catch(() => {})
      await write
      return session.user
    } finally {
      if (credentials === controller) {
        credentials = undefined
        sessionWrite = undefined
      }
    }
  }

  function login(input: LoginInputDto) {
    return authenticate((signal) => loginRequest(input, signal))
  }

  function register(input: RegisterInputDto) {
    return authenticate((signal) => registerRequest(input, signal))
  }

  async function changePassword(input: IChangePasswordInputDto) {
    const token = accessToken
    const owner = user.value?.id
    if (!token || !owner) throw new Error('Authentication required')
    if (credentials) throw new Error('Authentication already in progress')

    cancelRestoration()
    const change = authenticate(async (signal) => {
      const session = await changePasswordRequest(input, token, signal)
      if (
        session.user.id !== owner ||
        !session.user.emailVerified ||
        session.accessToken === token
      ) {
        throw new Error('Unexpected password change response')
      }
      return session
    }, 'change-password')
    // The server can invalidate the old token before its replacement reaches this tab.
    sessionWrite = change.catch(() => {})
    try {
      await change
    } catch (error) {
      if (token === accessToken) await handleSessionError(error, token)
      throw error
    }
  }

  function consumePasswordChange() {
    const confirmed = passwordChanged
    passwordChanged = false
    return confirmed
  }

  function activateRole(role: AccountRoleEnum) {
    const token = accessToken
    if (!token) throw new Error('Authentication required')

    return authenticate(async (signal) => {
      try {
        return await activateRoleRequest(role, token, signal)
      } catch (error) {
        // Narrower than sessionEndReason: a role can be refused (e.g. ADULT_REQUIRED) while the
        // session stays valid, so only an inactive account ends it.
        if (!signal.aborted && error instanceof ApiError) {
          if (error.status === 401) await clearSession('expired')
          if (error.code === 'ACCOUNT_NOT_ACTIVE') await clearSession('forbidden')
        }
        throw error
      }
    })
  }

  async function handleSessionError(error: unknown, token: string) {
    const reason = sessionEndReason(error)
    if (!reason) return
    if (sessionWrite) await sessionWrite
    if (accessToken !== token) throw new DOMException('Session changed', 'AbortError')
    await clearSession(reason)
  }

  async function authenticatedFetch(path: `/api/${string}`, options: RequestInit = {}) {
    const token = accessToken
    if (!token) throw new ApiError(401, 'Authentication required')
    const headers = new Headers(options.headers)
    headers.set('Authorization', 'Bearer ' + token)
    try {
      const response = await apiFetch(path, { ...options, headers, cache: 'no-store' })
      if (accessToken !== token) throw new DOMException('Session changed', 'AbortError')
      return response
    } catch (error) {
      if (accessToken !== token) throw new DOMException('Session changed', 'AbortError')
      if (
        error instanceof ApiError &&
        (error.status === 401 || error.code === 'ACCOUNT_NOT_ACTIVE')
      ) {
        await handleSessionError(error, token)
      }
      throw error
    }
  }

  // An old request must not change the account that signed in after it.
  async function accountRequest<T>(request: (token: string) => Promise<T>) {
    const token = accessToken
    if (!token) throw new Error('Authentication required')
    try {
      const result = await request(token)
      if (accessToken !== token) throw new DOMException('Session changed', 'AbortError')
      return result
    } catch (error) {
      if (accessToken !== token) throw new DOMException('Session changed', 'AbortError')
      await handleSessionError(error, token)
      throw error
    }
  }

  async function refreshUser() {
    updateUser(await accountRequest(fetchCurrentUser))
  }

  async function resendVerificationCode() {
    await accountRequest(requestVerificationCode)
    // The address may have been corrected on another device. The send
    // response alone does not say where the code went.
    recordDelivery()
    setVerificationDelay(60)
    await refreshUser()
    if (!user.value?.emailVerified) verificationEmailSent.value = true
  }

  async function correctEmail(email: string) {
    const previousEmail = user.value?.email
    if (previousEmail === undefined) throw new Error('Authentication required')
    const result = await accountRequest((token) =>
      correctEmailRequest({ previousEmail, email }, token),
    )
    if (!user.value) return
    cancelRestoration()
    user.value = { ...user.value, email: result.email, verificationRetryAfterSeconds: undefined }
    recordDelivery(result.emailVerificationSent)
  }

  async function verifyEmailCode(code: string) {
    const confirmed = await accountRequest((token) => verifyEmailCodeRequest(code, token))
    // The successful response remains authoritative if the follow-up read fails.
    if (confirmed && user.value) {
      cancelRestoration()
      user.value = { ...user.value, emailVerified: true }
    }
    await refreshUser().catch(() => {})
  }

  function logout() {
    credentials?.abort()
    credentials = undefined
    sessionWrite = undefined
    return clearSession('anonymous')
  }

  return {
    user,
    activeProfile,
    hasBothProfiles,
    selectProfile,
    status,
    removalFailed,
    persistenceFailed,
    recoveryEmail,
    invalidResetLink,
    passwordReset,
    verificationEmailSent,
    verificationRetryAt,
    setVerificationDelay,
    correctEmail,
    isAuthenticated,
    authenticatedFetch,
    isRestoring,
    restore,
    login,
    register,
    changePassword,
    consumePasswordChange,
    activateRole,
    refreshUser,
    resendVerificationCode,
    verifyEmailCode,
    logout,
  }
})
