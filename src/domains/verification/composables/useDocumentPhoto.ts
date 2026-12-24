import { computed, ref, shallowRef, watch, type Ref } from 'vue'

// Read dimensions before asking a phone to decode the pixels. The server
// checks the uploaded file independently of this local memory guard.
async function checkPhoto(file: File) {
  const header = new DataView(await file.slice(0, 512 * 1024).arrayBuffer())
  if (file.type === 'image/png') {
    if (
      header.byteLength < 24 ||
      header.getUint32(0) !== 0x89504e47 ||
      header.getUint32(4) !== 0x0d0a1a0a ||
      header.getUint32(12) !== 0x49484452
    )
      return false
    const pixels = header.getUint32(16) * header.getUint32(20)
    return pixels > 0 && pixels <= 50_000_000
  }
  if (header.byteLength < 4 || header.getUint16(0) !== 0xffd8) return false
  let offset = 2
  for (let count = 0; offset + 9 <= header.byteLength; count++) {
    if (count >= 4096) return false
    if (header.getUint8(offset++) !== 0xff) return false
    while (offset + 8 <= header.byteLength && header.getUint8(offset) === 0xff) offset++
    if (offset + 8 > header.byteLength) return false
    const marker = header.getUint8(offset++)
    const length = header.getUint16(offset)
    if (length < 2 || marker === 0xda) return false
    if (marker >= 0xc0 && marker <= 0xc3) {
      const pixels = header.getUint16(offset + 3) * header.getUint16(offset + 5)
      return pixels > 0 && pixels <= 50_000_000
    }
    offset += length
  }
  // An unusually long metadata section should not force a full local decode.
  return file.size > header.byteLength ? null : false
}

// Keep full resolution for PNG text and never upscale camera images.
async function reducePhoto(file: File, image: ImageBitmap) {
  const canvas = document.createElement('canvas')
  try {
    const edge = Math.max(image.width, image.height)
    const scale = file.type === 'image/jpeg' ? Math.min(1, 2400 / edge) : 1
    const width = Math.max(1, Math.round(image.width * scale))
    const height = Math.max(1, Math.round(image.height * scale))
    if (width * height > 16_000_000) return null
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas unavailable')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    // Export only rendered pixels. Do not copy EXIF, GPS or the original filename.
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, file.type, 0.85),
    )
    if (!blob?.size || blob.type !== file.type) throw new Error('Cannot encode image')
    if (blob.size >= file.size) return null
    return new File([blob], file.type === 'image/jpeg' ? 'document.jpg' : 'document.png', {
      type: blob.type,
    })
  } finally {
    canvas.width = canvas.height = 0
  }
}

export function useDocumentPhoto(file: Ref<File | null>, maxBytes: number) {
  const reduced = shallowRef<File | null>(null)
  const useReduced = ref(false)
  const preparing = ref(false)
  const previewOpen = ref(false)
  const zoomed = ref(false)
  const previewUrl = ref('')
  const notice = ref('')
  const photoError = ref('')
  const canPreview = ref(false)
  const selectedFile = computed(() => (useReduced.value ? reduced.value : file.value))
  const isPhoto = computed(() => ['image/jpeg', 'image/png'].includes(file.value?.type ?? ''))
  const photoStatus = computed(() => {
    if (!isPhoto.value || photoError.value) return ''
    if (preparing.value) return 'Préparation de l’image sur cet appareil…'
    if (useReduced.value) return 'La copie allégée sera envoyée sans les données de localisation.'
    const option = reduced.value ? 'Version allégée disponible.' : notice.value
    return [option, 'L’original est sélectionné. Il peut contenir des données de localisation.']
      .filter(Boolean)
      .join(' ')
  })

  function invalidPhoto() {
    previewOpen.value = false
    canPreview.value = false
    photoError.value = useReduced.value
      ? 'Copie illisible. Vous pouvez choisir l’original, qui peut contenir des données de localisation, ou un autre fichier.'
      : 'Image illisible ou trop grande. Choisissez une image fixe de 50 mégapixels maximum ou un PDF.'
  }

  function useOriginal() {
    useReduced.value = false
    reduced.value = null
    photoError.value = ''
    canPreview.value = true
  }

  watch(previewOpen, () => {
    zoomed.value = false
  })

  watch(
    file,
    async (source, _, onCleanup) => {
      let active = true
      onCleanup(() => {
        active = false
      })
      previewOpen.value = false
      useReduced.value = false
      reduced.value = null
      notice.value = ''
      photoError.value = ''
      canPreview.value = false
      preparing.value = false
      if (!source?.size || source.size > maxBytes || !isPhoto.value) return
      preparing.value = true
      let image: ImageBitmap | undefined
      try {
        const supported = await checkPhoto(source)
        if (!active) return
        if (supported === false) return invalidPhoto()
        if (supported === null || typeof URL.createObjectURL !== 'function') {
          notice.value = 'Aperçu indisponible sur cet appareil.'
          return
        }
        canPreview.value = true
        if (typeof createImageBitmap !== 'function') {
          notice.value = 'Réduction indisponible sur cet appareil.'
          return
        }
        image = await createImageBitmap(source, { imageOrientation: 'from-image' })
        if (!active) return
        const copy = await reducePhoto(source, image)
        if (active) reduced.value = copy
      } catch {
        if (active) {
          if (image) notice.value = 'Réduction indisponible sur cet appareil.'
          else invalidPhoto()
        }
      } finally {
        image?.close()
        if (active) preparing.value = false
      }
    },
    { immediate: true, flush: 'sync' },
  )

  watch(
    [selectedFile, preparing, canPreview],
    ([photo, pending, available], _, onCleanup) => {
      previewUrl.value = ''
      if (!photo || pending || !available) return
      const url = URL.createObjectURL(photo)
      previewUrl.value = url
      onCleanup(() => URL.revokeObjectURL(url))
    },
    { immediate: true },
  )

  return {
    selectedFile,
    reduced,
    useReduced,
    preparing,
    previewOpen,
    previewUrl,
    photoStatus,
    photoError,
    invalidPhoto,
    useOriginal,
    zoomed,
  }
}
