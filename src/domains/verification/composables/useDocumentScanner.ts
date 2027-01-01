import { computed, onMounted, onScopeDispose, ref, type Ref } from 'vue'
import { prepareStudentVerification } from '@/domains/verification/api/studentVerificationApi'
import { documentMessages } from '@/domains/verification/documentMessages'
import { ApiError } from '@/shared/api/apiClient'

export const closedMessage =
  'Le dépôt est ouvert de 8 h à 21 h, heure de Paris. Réessayez pendant cette plage horaire.'

export function useDocumentScanner(canSubmit: Readonly<Ref<boolean>>) {
  const waiting = ref(false)
  const notice = ref('')
  const announceReady = ref(false)
  const retry = ref(false)
  let request: AbortController | undefined
  let poll: ReturnType<typeof setTimeout> | undefined
  let deadline: ReturnType<typeof setTimeout> | undefined

  function cancel() {
    request?.abort()
    clearTimeout(poll)
    clearTimeout(deadline)
    waiting.value = false
    announceReady.value = false
  }

  function fail(message: string) {
    cancel()
    notice.value = message
    retry.value = true
  }

  async function check(activity: boolean, signal: AbortSignal): Promise<boolean> {
    try {
      const ready = await prepareStudentVerification(activity, signal)
      if (signal.aborted) return false
      if (ready) {
        clearTimeout(deadline)
        waiting.value = false
        announceReady.value = !!notice.value
        notice.value = ''
        return true
      }
      notice.value = documentMessages.preparing
      // Polling never wakes the scanner or submits a file.
      poll = setTimeout(() => void check(false, signal), 5000)
    } catch (cause) {
      if (!signal.aborted) {
        fail(
          cause instanceof ApiError && cause.code === 'STUDENT_DOCUMENT_CLOSED'
            ? closedMessage
            : documentMessages.unavailable,
        )
      }
    }
    return false
  }

  function prepare(initial = false) {
    cancel()
    notice.value = initial || retry.value ? documentMessages.preparing : ''
    retry.value = false
    waiting.value = true
    request = new AbortController()
    deadline = setTimeout(() => fail(documentMessages.unavailable), 180_000)
    return check(true, request.signal)
  }

  onMounted(() => void prepare(true))
  onScopeDispose(cancel)
  return {
    waiting,
    retry,
    prepare,
    notice: computed(() =>
      announceReady.value && canSubmit.value ? documentMessages.ready : notice.value,
    ),
  }
}
