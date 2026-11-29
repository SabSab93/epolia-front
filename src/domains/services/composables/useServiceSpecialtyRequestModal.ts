import {
  computed,
  nextTick,
  onBeforeUnmount,
  ref,
  useId,
  useTemplateRef,
  watch,
  type Ref,
} from 'vue'
import { sendSpecialtySuggestion } from '@/domains/services/api/serviceSpecialtySuggestionApi'
import { specialtySuggestionLimits } from '@/domains/services/models/dtos/serviceSpecialtySuggestion.dto'
import { ApiError } from '@/shared/api/apiClient'

function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'SPECIALTY_SUGGESTION_ALREADY_EXISTS') {
      return 'Vous avez déjà envoyé une demande pour cette spécialité.'
    }
    if (error.code === 'SPECIALTY_ALREADY_IN_CATALOG') {
      return 'Cette spécialité figure déjà dans ce domaine.'
    }
  }
  return 'L’envoi n’a pas pu être confirmé. Votre saisie est conservée pour réessayer.'
}

export function useServiceSpecialtyRequestModal(open: Ref<boolean>, props: { domainId?: string }) {
  const formId = useId()
  const confirmation = useTemplateRef<{ $el: HTMLElement }>('confirmation')
  const name = ref('')
  const description = ref('')
  const sending = ref(false)
  const sent = ref(false)
  const error = ref('')
  let request: AbortController | undefined

  const canSend = computed(
    () =>
      !!props.domainId &&
      !!name.value.trim() &&
      name.value.length <= specialtySuggestionLimits.name &&
      !!description.value.trim() &&
      description.value.length <= specialtySuggestionLimits.description &&
      !sent.value,
  )

  function cancelRequest() {
    request?.abort()
    request = undefined
    sending.value = false
  }

  watch(
    open,
    (isOpen) => {
      if (!isOpen) {
        cancelRequest()
        return
      }
      name.value = ''
      description.value = ''
      error.value = ''
      sent.value = false
    },
    { flush: 'sync' },
  )

  onBeforeUnmount(cancelRequest)

  async function submit() {
    const { domainId } = props
    if (!open.value || !domainId || !canSend.value || sending.value) return
    const current = new AbortController()
    request = current
    sending.value = true
    error.value = ''

    try {
      await sendSpecialtySuggestion(
        { domainId, name: name.value.trim(), description: description.value.trim() },
        current.signal,
      )
      if (current.signal.aborted) return
      sent.value = true
      await nextTick()
      if (!current.signal.aborted) confirmation.value?.$el.focus()
    } catch (failure) {
      if (!current.signal.aborted) error.value = errorMessage(failure)
    } finally {
      if (request === current) {
        request = undefined
        sending.value = false
      }
    }
  }

  return { formId, name, description, sending, sent, error, canSend, submit }
}
