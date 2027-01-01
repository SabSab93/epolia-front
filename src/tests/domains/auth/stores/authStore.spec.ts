import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { readAccessToken, writeAccessToken } from '@/domains/auth/stores/sessionStorage'
import { deferred } from '@/tests/deferred'

vi.mock('@/domains/auth/stores/sessionStorage', () => ({
  readAccessToken: vi.fn(),
  writeAccessToken: vi.fn(),
}))

const user = {
  id: 'user-id',
  email: 'test@example.com',
  emailVerified: false,
  roles: [AccountRoleEnum.Student],
}
const loginInput = { email: user.email, password: 'test-password' }
const registerInput = {
  ...loginInput,
  registrationToken: 'A'.repeat(43),
  role: AccountRoleEnum.Student,
  firstName: 'Camille',
  lastName: 'Exemple',
  birthDate: '2000-01-01',
  termsAccepted: true,
  termsVersion: 'test-v1',
}
const signedIn = { user: { ...user, status: 'ACTIVE' }, accessToken: 'test-token' }

const registered = { ...signedIn, user: { ...signedIn.user, emailVerified: true } }

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status })
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(readAccessToken).mockResolvedValue(null)
  vi.mocked(writeAccessToken).mockResolvedValue()
})

afterEach(() => vi.unstubAllGlobals())

describe('auth session', () => {
  it('shares the server session returned by both registration and login', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json(registered, 201))
      .mockResolvedValueOnce(json(signedIn))
    vi.stubGlobal('fetch', fetchMock)
    const auth = useAuthStore(createPinia())

    await auth.register(registerInput)
    expect(auth.user).toEqual(registered.user)
    await auth.logout()
    await auth.login(loginInput)

    expect(auth.user).toEqual(signedIn.user)
    expect(auth.isAuthenticated).toBe(true)
    expect(fetchMock.mock.calls.map(([url]) => new URL(String(url)).pathname)).toEqual([
      '/api/auth/register',
      '/api/auth/login',
    ])
    expect(fetchMock.mock.calls.map(([, options]) => JSON.parse(String(options?.body)))).toEqual([
      registerInput,
      loginInput,
    ])
    expect(vi.mocked(writeAccessToken).mock.calls).toEqual([['test-token'], [null], ['test-token']])
  })

  it('checks the stored token once when startup and private navigation restore together', async () => {
    vi.mocked(readAccessToken).mockResolvedValue('restored-token')
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(json(user))
    vi.stubGlobal('fetch', fetchMock)
    const auth = useAuthStore(createPinia())

    const verification = auth.restore()
    expect(auth.isAuthenticated).toBe(false)
    await Promise.all([verification, auth.restore()])

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, options] = fetchMock.mock.calls[0]!
    expect(new URL(String(url)).pathname).toBe('/api/auth/me')
    expect(new Headers(options?.headers).get('Authorization')).toBe('Bearer restored-token')
    expect(auth.user).toEqual(user)
  })

  it.each([
    [401, 'expired'],
    [403, 'forbidden'],
  ])('removes a stored session on HTTP %i', async (status, result) => {
    vi.mocked(readAccessToken).mockResolvedValue('restored-token')
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(json({ code: 'TEST' }, status))
    vi.stubGlobal('fetch', fetchMock)
    const auth = useAuthStore(createPinia())

    await auth.restore()
    await auth.restore()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(auth.status).toBe(result)
    expect(auth.user).toBeNull()
    expect(writeAccessToken).toHaveBeenCalledWith(null)
  })

  it('retains the token for retry when the API is unavailable or returns invalid data', async () => {
    vi.mocked(readAccessToken).mockResolvedValue('restored-token')
    vi.stubGlobal(
      'fetch',
      vi
        .fn<typeof fetch>()
        .mockRejectedValueOnce(new TypeError('Network offline'))
        .mockResolvedValueOnce(json({ ...user, roles: ['UNKNOWN'] }))
        .mockResolvedValueOnce(json(user)),
    )
    const auth = useAuthStore(createPinia())

    await auth.restore()
    expect(auth.status).toBe('unavailable')
    await auth.restore()
    expect(auth.status).toBe('unavailable')
    expect(auth.user).toBeNull()
    expect(writeAccessToken).not.toHaveBeenCalled()

    await auth.restore()
    expect(auth.user).toEqual(user)
  })

  it.each([
    { status: 401, code: 'UNAUTHORIZED', reason: 'expired' },
    { status: 403, code: 'ACCOUNT_NOT_ACTIVE', reason: 'forbidden' },
  ])(
    'keeps the session $reason after a stale verification during role activation',
    async ({ status, code, reason }) => {
      const verification = deferred<Response>()
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(json(signedIn))
        .mockReturnValueOnce(verification.promise)
        .mockResolvedValueOnce(json({ code }, status))
      vi.stubGlobal('fetch', fetchMock)
      const auth = useAuthStore(createPinia())
      await auth.login(loginInput)

      const restoration = auth.restore()
      await expect(auth.activateRole(AccountRoleEnum.Customer)).rejects.toMatchObject({ status })
      expect(writeAccessToken).toHaveBeenLastCalledWith(null)

      verification.resolve(json(user))
      await restoration
      expect(auth.status).toBe(reason)
      expect(auth.isAuthenticated).toBe(false)
      expect(auth.user).toBeNull()
    },
  )

  it('returns to the anonymous state when a retry finds an empty storage', async () => {
    vi.mocked(readAccessToken).mockRejectedValueOnce(new Error('Storage unavailable'))
    const auth = useAuthStore(createPinia())

    await auth.restore()
    expect(auth.status).toBe('unavailable')
    await auth.restore()

    expect(auth.status).toBe('anonymous')
    expect(auth.user).toBeNull()
  })

  it('keeps a successful registration in memory when saving the token fails', async () => {
    vi.mocked(writeAccessToken).mockRejectedValueOnce(new Error('Storage unavailable'))
    vi.stubGlobal(
      'fetch',
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(json(registered, 201))
        .mockResolvedValueOnce(json(registered.user)),
    )
    const auth = useAuthStore(createPinia())

    await expect(auth.register(registerInput)).resolves.toEqual(registered.user)
    expect(auth.isAuthenticated).toBe(true)
    expect(auth.persistenceFailed).toBe(true)
    expect(vi.mocked(writeAccessToken).mock.calls).toEqual([['test-token'], [null]])

    await auth.restore()
    expect(auth.user).toEqual({ ...user, emailVerified: true })
    await auth.logout()
    expect(auth.persistenceFailed).toBe(false)
  })

  it.each([
    [201, signedIn.user],
    [201, { ...registered.user, email: 'other@example.fr' }],
    [201, { ...registered.user, roles: [AccountRoleEnum.Customer] }],
    [200, registered.user],
  ])(
    'does not store an inconsistent registration session (HTTP %i, %j)',
    async (status, account) => {
      vi.stubGlobal(
        'fetch',
        vi
          .fn<typeof fetch>()
          .mockResolvedValueOnce(json({ user: account, accessToken: 'bad-token' }, status)),
      )
      const auth = useAuthStore(createPinia())

      await expect(auth.register(registerInput)).rejects.toThrow()
      expect(auth.user).toBeNull()
      expect(writeAccessToken).not.toHaveBeenCalled()
    },
  )

  it('rejects an invalid success response without persisting a token', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValueOnce(json({ ...signedIn, accessToken: null })),
    )
    const auth = useAuthStore(createPinia())

    await expect(auth.login(loginInput)).rejects.toThrow('Unexpected authentication response')
    expect(auth.user).toBeNull()
    expect(writeAccessToken).not.toHaveBeenCalled()
  })

  it('cancels restoration on logout and ignores an API response that arrives anyway', async () => {
    vi.mocked(readAccessToken).mockResolvedValue('restored-token')
    const reply = deferred<Response>()
    const fetchMock = vi.fn<typeof fetch>().mockReturnValue(reply.promise)
    vi.stubGlobal('fetch', fetchMock)
    const auth = useAuthStore(createPinia())
    const restoration = auth.restore()
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled())

    await auth.logout()
    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true)
    reply.resolve(json(user))
    await restoration

    expect(auth.status).toBe('anonymous')
    expect(auth.user).toBeNull()
    expect(writeAccessToken).toHaveBeenCalledWith(null)
  })

  it('does not restore the session again when local token removal fails', async () => {
    vi.mocked(readAccessToken).mockResolvedValue('stored-token')
    vi.mocked(writeAccessToken).mockRejectedValueOnce(new Error('Storage unavailable'))
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(json(user))
    vi.stubGlobal('fetch', fetchMock)
    const auth = useAuthStore(createPinia())

    await auth.restore()
    expect(auth.user).toEqual(user)
    await auth.logout()
    await auth.restore()

    expect(auth.user).toBeNull()
    expect(auth.removalFailed).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await auth.logout()
    expect(auth.removalFailed).toBe(false)
  })

  it('verifies the new token if navigation starts during a storage write', async () => {
    const write = deferred<void>()
    vi.mocked(writeAccessToken).mockReturnValueOnce(write.promise)
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json(signedIn))
      .mockResolvedValueOnce(json(user))
    vi.stubGlobal('fetch', fetchMock)
    const auth = useAuthStore(createPinia())
    const login = auth.login(loginInput)
    await vi.waitFor(() => expect(writeAccessToken).toHaveBeenCalledWith('test-token'))

    const verification = auth.restore()
    write.resolve()
    await Promise.all([login, verification])

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(new Headers(fetchMock.mock.calls[1]?.[1]?.headers).get('Authorization')).toBe(
      'Bearer test-token',
    )
    expect(auth.user).toEqual(user)
  })

  it('removes a token whose native write was in progress when the user logged out', async () => {
    const write = deferred<void>()
    vi.mocked(writeAccessToken).mockReturnValueOnce(write.promise)
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValueOnce(json(signedIn)))
    const auth = useAuthStore(createPinia())
    const login = auth.login(loginInput)
    const abortedLogin = expect(login).rejects.toMatchObject({ name: 'AbortError' })
    await vi.waitFor(() => expect(writeAccessToken).toHaveBeenCalledWith('test-token'))

    const logout = auth.logout()
    expect(auth.user).toBeNull()
    write.resolve()
    await logout
    await abortedLogin

    expect(vi.mocked(writeAccessToken).mock.calls).toEqual([['test-token'], [null]])
    expect(auth.user).toBeNull()
  })
})

it.each([401, 429])(
  'ignores a late verification error from another session (%s)',
  async (status) => {
    const reply = deferred<Response>()
    const newer = {
      ...signedIn,
      user: { ...signedIn.user, id: 'different-user' },
      accessToken: 'different-token',
    }
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json(signedIn))
      .mockReturnValueOnce(reply.promise)
      .mockResolvedValueOnce(json(newer))
    vi.stubGlobal('fetch', fetchMock)
    const auth = useAuthStore(createPinia())
    await auth.login(loginInput)
    const pending = auth.resendVerificationCode()
    await auth.logout()
    await auth.login(loginInput)
    reply.resolve(
      json(
        {
          code: status === 401 ? 'UNAUTHORIZED' : 'EMAIL_VERIFICATION_RATE_LIMITED',
          retryAfterSeconds: 30,
        },
        status,
      ),
    )
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    expect(auth.user?.id).toBe('different-user')
    expect(auth.verificationRetryAt).toBe(0)
  },
)

describe('active profile', () => {
  const { Student, Customer } = AccountRoleEnum
  const dual = { ...user, emailVerified: true, roles: [Customer, Student] }
  afterEach(() => sessionStorage.clear())

  it('restores a choice in the same tab only for the same verified account', async () => {
    vi.mocked(readAccessToken).mockResolvedValue('stored-token')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async () => json(dual)),
    )
    const auth = useAuthStore(createPinia())
    await auth.restore()
    expect(auth.activeProfile).toBe(Student)
    auth.selectProfile(Customer)
    const reloaded = useAuthStore(createPinia())
    await reloaded.restore()
    expect(reloaded.activeProfile).toBe(Customer)
    reloaded.user = { ...dual, id: 'another' }
    expect(reloaded.activeProfile).toBe(Student)
    reloaded.user = dual
    expect(reloaded.activeProfile).toBe(Student)
    reloaded.selectProfile(Customer)
    await reloaded.logout()
    expect(reloaded.activeProfile).toBeUndefined()
    const fresh = useAuthStore(createPinia())
    await fresh.restore()
    expect(fresh.activeProfile).toBe(Student)
  })

  it('drops the previous choice on a fresh login, role removal or loss of verification', async () => {
    const auth = useAuthStore(createPinia())
    auth.user = dual
    auth.selectProfile(Customer)
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json({ ...signedIn, user: { ...dual, status: 'ACTIVE' } })),
    )
    await auth.login(loginInput)
    expect(auth.activeProfile).toBe(Student)
    auth.selectProfile(Customer)
    auth.user = { ...dual, roles: [Student] }
    auth.selectProfile(Customer)
    expect(auth.activeProfile).toBe(Student)
    auth.user = dual
    expect(auth.activeProfile).toBe(Student)
    auth.selectProfile(Customer)
    auth.user = { ...dual, emailVerified: false }
    expect(auth.activeProfile).toBeUndefined()
    auth.user = dual
    expect(auth.activeProfile).toBe(Student)
  })
  it('keeps switching available when session storage is disabled', () => {
    const storage = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Blocked')
    })
    try {
      const auth = useAuthStore(createPinia())
      auth.user = dual
      auth.selectProfile(Customer)
      expect(auth.activeProfile).toBe(Customer)
      auth.selectProfile(Student)
      expect(auth.activeProfile).toBe(Student)
    } finally {
      storage.mockRestore()
    }
  })
})
