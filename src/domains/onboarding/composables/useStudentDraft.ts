import { isDraftConflict } from '@/domains/onboarding/studentDraftRequest'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { loadStudentPublication } from '@/domains/profile/api/studentPublicationApi'
import {
  computed,
  inject,
  onScopeDispose,
  provide,
  ref,
  shallowRef,
  watch,
  type InjectionKey,
} from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import type { IStudentDraft } from '@/domains/onboarding/models/types/studentDraft.type'

const draftKey: InjectionKey<(draft: IStudentDraft) => () => void> = Symbol('student-draft')
const time = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' })

export function useDraftGuard() {
  return !!inject(draftKey, null)
}

export function useStepDraft(draft: IStudentDraft) {
  const register = inject(draftKey, null)
  if (register) onScopeDispose(register(draft))
  return !!register
}

export function useStudentDraft(mode: 'onboarding' | 'manual' = 'onboarding') {
  const auth = useAuthStore()
  const ownerId = auth.user?.id
  const current = shallowRef<IStudentDraft>()
  const request = new AbortController()
  const draftOnly = ref<boolean>()
  watch(
    () => current.value?.isDraft?.(),
    (value) => {
      if (value !== undefined) draftOnly.value = value
    },
  )
  const pending = ref(false)
  const failed = ref(false)
  const failureMessage = ref('')
  const savedAt = ref('')
  const confirmExit = ref(false)
  const online = ref(navigator.onLine)
  const busy = computed(() => pending.value || !!current.value?.busy())
  const changes = computed(() => current.value?.changes() ?? null)
  const submissionFailed = computed(() => !!current.value?.submissionFailed?.())
  const pauseAutosave = computed(() => submissionFailed.value || !!current.value?.editing?.())
  const canSave = computed(
    () => mode === 'onboarding' && !!current.value?.save && !!current.value.canSave?.(),
  )
  let timer: ReturnType<typeof setTimeout> | undefined
  let resolveExit: ((leave: boolean) => void) | undefined
  let completed = false
  let explicitExit = false
  let lastSaveWasExplicit = false

  const sameAccount = computed(() => !!ownerId && auth.user?.id === ownerId)
  watch(
    sameAccount,
    (same) => {
      if (!same) {
        request.abort()
        clearTimeout(timer)
        answerExit(false)
      }
    },
    { flush: 'sync' },
  )

  provide(draftKey, (draft) => {
    completed = false
    savedAt.value = ''
    failed.value = false
    current.value = draft
    return () => {
      if (current.value !== draft) return
      clearTimeout(timer)
      current.value = undefined
      savedAt.value = ''
      failed.value = false
    }
  })

  function markSaved() {
    completed = true
    clearTimeout(timer)
  }

  async function saveDraft(explicit = false, background = false) {
    clearTimeout(timer)
    const draft = current.value
    const key = changes.value
    if (
      !draft?.save ||
      completed ||
      busy.value ||
      !canSave.value ||
      !online.value ||
      key === null ||
      !sameAccount.value ||
      request.signal.aborted
    )
      return false
    lastSaveWasExplicit = explicit
    let attemptedWrite = false
    failureMessage.value = ''
    pending.value = true
    failed.value = false
    try {
      if (!explicit) {
        const profile = await loadStudentPublication(request.signal)
        if (completed || draft !== current.value || request.signal.aborted) return false
        draftOnly.value = !profile || profile.status === 'DRAFT'
        if (
          !draftOnly.value ||
          draft.busy() ||
          !canSave.value ||
          !online.value ||
          (background && pauseAutosave.value) ||
          key !== changes.value
        )
          return false
      }
      attemptedWrite = true
      const ok = await draft.save(!explicit)
      // A newly created education remounts its form with the assigned record ID.
      if (draft !== current.value && !(ok && changes.value === null)) return false
      failed.value = !ok
      if (ok && changes.value === null) savedAt.value = time.format(new Date()).replace(':', ' h ')
      return ok
    } catch (error) {
      if (isDraftConflict(error)) draftOnly.value = false
      else if (draft === current.value && (!draft.failureMessage || key === changes.value)) {
        // A failed publication check tells us nothing about the form values.
        failureMessage.value = draft.failureMessage?.(attemptedWrite ? error : undefined) ?? ''
        failed.value = true
      }
      return false
    } finally {
      pending.value = false
    }
  }

  watch(
    [changes, canSave, online, busy, draftOnly, failed, confirmExit, pauseAutosave],
    ([key, valid, connected], [previous]) => {
      clearTimeout(timer)
      // Show only the current submission error until the person edits or retries.
      if (submissionFailed.value) {
        failed.value = false
        savedAt.value = ''
        return
      }
      if (key !== previous) {
        failed.value = false
        if (key !== null) savedAt.value = ''
      }
      if (
        completed ||
        pauseAutosave.value ||
        busy.value ||
        !sameAccount.value ||
        draftOnly.value === false ||
        key === null ||
        !valid ||
        !connected ||
        failed.value ||
        confirmExit.value
      )
        return
      timer = setTimeout(() => void saveDraft(false, true), 1200)
    },
  )

  function answerExit(leave: boolean) {
    confirmExit.value = false
    resolveExit?.(leave)
    resolveExit = undefined
  }
  watch(confirmExit, (open) => {
    if (!open) answerExit(false)
  })

  async function finishLater(leave: () => Promise<unknown>) {
    if (busy.value) return
    explicitExit = true
    try {
      await leave()
    } finally {
      explicitExit = false
    }
  }

  async function guard() {
    if (completed || !current.value || !sameAccount.value) return true
    if (busy.value || confirmExit.value) return false
    if (changes.value === null) return true
    clearTimeout(timer)
    if (
      canSave.value &&
      online.value &&
      !failed.value &&
      (explicitExit || (!submissionFailed.value && draftOnly.value !== false))
    ) {
      const ok = await saveDraft(explicitExit)
      if (!ok && failed.value) return false
      if (changes.value === null) return true
    }
    return new Promise<boolean>((resolve) => {
      resolveExit = resolve
      confirmExit.value = true
    })
  }
  onBeforeRouteLeave(guard)
  onBeforeRouteUpdate(
    (to, from) =>
      (to.path === from.path && to.query.recommencer === from.query.recommencer) || guard(),
  )

  function updateConnection() {
    online.value = navigator.onLine
  }
  function beforeUnload(event: globalThis.BeforeUnloadEvent) {
    if (!completed && (busy.value || changes.value !== null)) event.preventDefault()
  }
  window.addEventListener('beforeunload', beforeUnload)
  window.addEventListener('online', updateConnection)
  window.addEventListener('offline', updateConnection)
  onScopeDispose(() => {
    clearTimeout(timer)
    request.abort()
    answerExit(false)
    window.removeEventListener('beforeunload', beforeUnload)
    window.removeEventListener('online', updateConnection)
    window.removeEventListener('offline', updateConnection)
  })

  return {
    busy,
    pending,
    failed,
    failureMessage,
    savedAt,
    online,
    confirmExit,
    answerExit,
    guard,
    retrySave: () => saveDraft(lastSaveWasExplicit),
    markSaved,
    finishLater,
    unsaved: computed(
      () =>
        !submissionFailed.value &&
        changes.value !== null &&
        (!canSave.value || draftOnly.value !== true),
    ),
    automatic: computed(
      () => !submissionFailed.value && !!current.value?.save && draftOnly.value === true,
    ),
  }
}
