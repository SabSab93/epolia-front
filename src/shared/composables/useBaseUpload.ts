import { computed, ref, useId, useTemplateRef } from 'vue'
import { formatFileSize } from '@/shared/lib/formatFileSize'

export function useBaseUpload(
  options: {
    formats: readonly { mimeType: string; label: string }[]
    maxSizeBytes: number
    disabled?: boolean
  },
  onSelect: (file: File) => void,
  onInvalid?: () => void,
) {
  const input = useTemplateRef<HTMLInputElement>('fileInput')
  const error = ref('')
  const errorId = useId()
  const accept = computed(() => options.formats.map(({ mimeType }) => mimeType).join(','))

  function openPicker() {
    if (!options.disabled) input.value?.click()
  }

  function selectFile(event: Event) {
    const control = event.currentTarget as HTMLInputElement
    const file = control.files?.[0]
    control.value = ''
    if (!file || options.disabled) return

    if (!options.formats.some(({ mimeType }) => mimeType === file.type)) {
      error.value = `Choisissez un fichier au format ${options.formats.map(({ label }) => label).join(', ')}.`
    } else if (file.size === 0) {
      error.value = 'Ce fichier est vide. Choisissez un autre fichier.'
    } else if (file.size > options.maxSizeBytes) {
      error.value = `Choisissez un fichier de ${formatFileSize(options.maxSizeBytes)} maximum.`
    } else {
      error.value = ''
      onSelect(file)
      return
    }
    onInvalid?.()
  }

  return { accept, error, errorId, openPicker, selectFile }
}
