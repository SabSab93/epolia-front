import type { IEducationChangeDto } from '@/domains/studies/models/dtos/education.dto'
import { useStepDraft } from '@/domains/onboarding/composables/useStudentDraft'
import {
  computed,
  nextTick,
  onMounted,
  onScopeDispose,
  ref,
  useId,
  useTemplateRef,
  watch,
  type Ref,
} from 'vue'
import { submitStudentVerification } from '@/domains/verification/api/studentVerificationApi'
import { useDocumentPhoto } from '@/domains/verification/composables/useDocumentPhoto'
import {
  closedMessage,
  useDocumentScanner,
} from '@/domains/verification/composables/useDocumentScanner'
import type { IStudentVerificationDto } from '@/domains/verification/models/dtos/studentVerification.dto'
import { documentMessages } from '@/domains/verification/documentMessages'
import { ApiError } from '@/shared/api/apiClient'
import type { StepperStep } from '@/shared/components/BaseStepper.vue'
import type BaseTitle from '@/shared/components/BaseTitle.vue'
import { formatFileSize } from '@/shared/lib/formatFileSize'

const formats = [
  { mimeType: 'application/pdf', label: 'PDF' },
  { mimeType: 'image/jpeg', label: 'JPG' },
  { mimeType: 'image/png', label: 'PNG' },
]
const photoFormats = formats.filter(({ mimeType }) => mimeType.startsWith('image/'))
const maxSizeBytes = 10_000_000
const criteria = [
  'Certificat de scolarité de l’année 2026-2027',
  'ou carte étudiante 2026-2027',
  'Votre nom, l’établissement et l’année doivent être lisibles',
  `PDF, JPG ou PNG, ${formatFileSize(maxSizeBytes)} maximum`,
  'Images fixes uniquement, jusqu’à 50 mégapixels',
]

const parisDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

function validDate(value: string) {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

const serverMessages = new Map([
  ['STUDENT_DOCUMENT_CLOSED', closedMessage],
  ['STUDENT_DOCUMENT_UNAVAILABLE', documentMessages.unavailable],
  ['STUDENT_DOCUMENT_REJECTED', documentMessages.rejected],
  // Accept the previous API codes while the two applications are updated.
  ['STUDENT_DOCUMENT_SCAN_STARTING', documentMessages.unavailable],
  ['STUDENT_DOCUMENT_SCAN_UNAVAILABLE', documentMessages.unavailable],
  ['STUDENT_DOCUMENT_STORAGE_UNAVAILABLE', documentMessages.unavailable],
  ['STUDENT_DOCUMENT_BUSY', documentMessages.unavailable],
  ['STUDENT_DOCUMENT_DETECTED', documentMessages.rejected],
  [
    'STUDENT_DOCUMENT_TYPE_UNSUPPORTED',
    'Choisissez un PDF valide ou une image JPG ou PNG fixe de 50 mégapixels maximum.',
  ],
  ['PAYLOAD_TOO_LARGE', `Choisissez un fichier de ${formatFileSize(maxSizeBytes)} maximum.`],
  ['STUDENT_VERIFICATION_ALREADY_PENDING', 'Un justificatif est déjà en cours de vérification.'],
  [
    'STUDENT_VERIFICATION_RENEWAL_TOO_EARLY',
    'Il est encore trop tôt pour renouveler votre justificatif.',
  ],
  [
    'STUDENT_VERIFICATION_NOT_EXTENDED',
    'Le nouveau justificatif doit prolonger la date de validité.',
  ],
  ['STUDENT_EDUCATION_NOT_FOUND', 'La formation est introuvable. Revenez à l’étape Études.'],
])

export function useStudentVerificationForm(
  file: Ref<File | null>,
  props: { replacement?: IEducationChangeDto; educationId: string; steps: readonly StepperStep[] },
  onSubmitted: (verification: IStudentVerificationDto) => void,
  onAlreadyPending: () => void,
) {
  const form = useTemplateRef<HTMLFormElement>('form')
  const heading = useTemplateRef<InstanceType<typeof BaseTitle>>('heading')
  const uploadOptions = useTemplateRef<HTMLDivElement>('uploadOptions')
  const selectedDocument = useTemplateRef<HTMLDivElement>('selectedDocument')
  const fileErrorId = useId()
  const selectionId = ref(0)
  const validFrom = ref('')
  const validUntil = ref('')
  const confirming = ref(false)
  async function editDocument() {
    if (submitting.value) return
    confirming.value = false
    await nextTick()
    heading.value?.$el.focus()
  }
  const attempted = ref(false)
  const submitting = ref(false)
  const photo = useDocumentPhoto(file, maxSizeBytes)
  // The document stays local until the student explicitly submits it.
  useStepDraft({
    changes: () => (file.value || validFrom.value || validUntil.value ? 'unsent' : null),
    busy: () => submitting.value,
  })
  const error = ref('')
  const expiredError = ref(false)
  let request: AbortController | undefined
  onMounted(() => heading.value?.$el.focus())
  onScopeDispose(() => request?.abort())

  const currentStepId = 'verification'
  const stepCounter = computed(() => {
    const index = props.steps.findIndex(({ id }) => id === currentStepId)
    return index < 0 ? undefined : `${index + 1}/${props.steps.length}`
  })

  const fileLabel = computed(() => {
    if (!file.value) return ''
    const type = formats.find(({ mimeType }) => mimeType === file.value?.type)?.label
    return [type, formatFileSize(file.value.size)].filter(Boolean).join(' ')
  })
  const fileError = computed(() => {
    const selected = file.value
    if (!selected) return attempted.value ? 'Choisissez un justificatif.' : undefined
    if (photo.photoError.value) return photo.photoError.value
    if (
      selected.size === 0 ||
      selected.size > maxSizeBytes ||
      !formats.some(({ mimeType }) => mimeType === selected.type)
    )
      return `Choisissez un fichier PDF, JPG ou PNG non vide de ${formatFileSize(maxSizeBytes)} maximum.`
    return undefined
  })
  const startDateValid = computed(() => validDate(validFrom.value))
  const endDateValid = computed(() => validDate(validUntil.value))
  const startError = computed(() =>
    (attempted.value || validFrom.value) && !startDateValid.value
      ? 'Saisissez une date de début valide.'
      : undefined,
  )
  const endError = computed(() => {
    if (!endDateValid.value) {
      return attempted.value || validUntil.value ? 'Saisissez une date de fin valide.' : undefined
    }
    if (startDateValid.value && validUntil.value < validFrom.value)
      return 'La date de fin doit être égale ou postérieure à la date de début.'
    if (expiredError.value || validUntil.value < parisDate.format(new Date()))
      return 'La date de fin de validité est passée.'
    return undefined
  })
  const canSubmit = computed(
    () =>
      !!props.educationId &&
      !!photo.selectedFile.value &&
      !photo.preparing.value &&
      !fileError.value &&
      startDateValid.value &&
      endDateValid.value &&
      !endError.value,
  )

  const scanner = useDocumentScanner(canSubmit)

  watch([photo.selectedFile, validFrom, validUntil, () => props.educationId], () => {
    error.value = ''
  })
  watch(validUntil, () => {
    expiredError.value = false
  })
  watch(photo.photoError, async (message) => {
    await nextTick()
    if (message) uploadOptions.value?.querySelector('button')?.focus()
    else selectedDocument.value?.focus()
  })

  async function selectFile(selection: File) {
    selectionId.value++
    file.value = selection
    await nextTick()
    selectedDocument.value?.focus()
  }

  async function removeFile() {
    file.value = null
    await nextTick()
    uploadOptions.value?.querySelector('button')?.focus()
  }

  async function submit() {
    if (submitting.value || scanner.waiting.value || scanner.retry.value) return
    attempted.value = true
    const document = photo.selectedFile.value
    if (!document || !canSubmit.value) {
      if (!props.educationId) {
        error.value = 'Choisissez la formation concernée.'
      }
      await nextTick()
      if (!props.educationId) form.value?.querySelector<HTMLElement>('[role="combobox"]')?.focus()
      else if (!document || fileError.value) uploadOptions.value?.querySelector('button')?.focus()
      else form.value?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')?.focus()
      return
    }

    if (props.replacement && !confirming.value) {
      confirming.value = true
      return
    }
    request = new AbortController()
    const { signal } = request
    error.value = ''
    submitting.value = true
    try {
      const submission = {
        educationId: props.educationId,
        validFrom: validFrom.value,
        validUntil: validUntil.value,
      }
      if (!(await scanner.prepare()) || signal.aborted) return
      if (
        document !== photo.selectedFile.value ||
        !canSubmit.value ||
        submission.educationId !== props.educationId ||
        submission.validFrom !== validFrom.value ||
        submission.validUntil !== validUntil.value
      )
        return
      const verification = await submitStudentVerification(document, submission, signal)
      if (!signal.aborted) onSubmitted(verification)
    } catch (cause) {
      if (signal.aborted) return
      if (props.replacement) {
        submitting.value = false
        await editDocument()
        if (
          cause instanceof ApiError &&
          ['STUDENT_EDUCATION_CHANGED', 'STUDENT_EDUCATION_NOT_FOUND'].includes(cause.code ?? '')
        ) {
          onAlreadyPending()
          return
        }
      }
      if (cause instanceof ApiError && cause.code === 'STUDENT_DOCUMENT_ALREADY_EXPIRED') {
        expiredError.value = true
        submitting.value = false
        await nextTick()
        form.value?.querySelector<HTMLInputElement>('input[name="validUntil"]')?.focus()
      } else {
        const message = cause instanceof ApiError ? serverMessages.get(cause.code ?? '') : undefined
        if (
          cause instanceof ApiError &&
          (cause.code === 'STUDENT_DOCUMENT_REJECTED' || cause.code === 'STUDENT_DOCUMENT_DETECTED')
        ) {
          attempted.value = false
          submitting.value = false
          await removeFile()
        }
        error.value = message ?? 'Impossible de déposer le justificatif. Réessayez.'
        if (cause instanceof ApiError && cause.code === 'STUDENT_VERIFICATION_ALREADY_PENDING') {
          onAlreadyPending()
        }
      }
    } finally {
      if (!signal.aborted) submitting.value = false
    }
  }

  return {
    ...photo,
    scannerNotice: scanner.notice,
    scannerWaiting: scanner.waiting,
    scannerRetry: scanner.retry,
    prepareScanner: scanner.prepare,
    confirming,
    editDocument,
    currentStepId,
    stepCounter,
    formats,
    photoFormats,
    maxSizeBytes,
    criteria,
    validFrom,
    validUntil,
    fileLabel,
    fileError,
    fileErrorId,
    selectionId,
    startError,
    endError,
    canSubmit,
    submitting,
    error,
    selectFile,
    removeFile,
    submit,
  }
}
