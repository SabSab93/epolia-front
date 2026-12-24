import { onMounted, onScopeDispose, ref } from 'vue'
import { prepareStudentVerification } from '@/domains/verification/api/studentVerificationApi'
import { ApiError } from '@/shared/api/apiClient'

export const closedMessage =
  'Le dépôt est ouvert de 8 h à 21 h, heure de Paris. Réessayez pendant cette plage horaire.'

export function useDocumentScanner() {
  const waiting = ref(false)
  const notice = ref('')
  const retry = ref(false)
  let request: AbortController | undefined
  let poll: ReturnType<typeof setTimeout> | undefined
  let deadline: ReturnType<typeof setTimeout> | undefined

  function cancel() {
    request?.abort()
    clearTimeout(poll)
    clearTimeout(deadline)
    waiting.value = false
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
        notice.value = notice.value ? 'Le contrôle est prêt. Vous pouvez confirmer l’envoi.' : ''
        return true
      }
      notice.value =
        'Le démarrage de l’antivirus peut prendre un moment. Votre fichier reste sur cet appareil. Vous devrez confirmer l’envoi une fois l’antivirus prêt.'
      // Polling never wakes the scanner or submits a file.
      poll = setTimeout(() => void check(false, signal), 5000)
    } catch (cause) {
      if (!signal.aborted) {
        fail(
          cause instanceof ApiError && cause.code === 'STUDENT_DOCUMENT_CLOSED'
            ? closedMessage
            : 'Le dépôt est temporairement indisponible. Réessayez dans quelques instants.',
        )
      }
    }
    return false
  }

  function prepare(initial = false) {
    cancel()
    notice.value = initial || retry.value ? 'Vérification de la disponibilité du dépôt…' : ''
    retry.value = false
    waiting.value = true
    request = new AbortController()
    deadline = setTimeout(
      () => fail('Le démarrage prend plus de temps que prévu. Votre fichier n’a pas été envoyé.'),
      180_000,
    )
    return check(true, request.signal)
  }

  onMounted(() => void prepare(true))
  onScopeDispose(cancel)
  return { waiting, notice, retry, prepare }
}
