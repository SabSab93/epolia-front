import { computed, onScopeDispose, ref } from 'vue'
import {
  loadStudentPublication,
  publishStudentProfile,
  unpublishStudentProfile,
} from '@/domains/profile/api/studentPublicationApi'
import type { IStudentPublicationDto } from '@/domains/profile/models/dtos/studentPublication.dto'
import { ApiError } from '@/shared/api/apiClient'

const loadError = 'Impossible de charger l’état de votre profil. Réessayez.'

// The API decides whether the profile can be published: this only shows its answer.
export function useStudentPublication() {
  const publication = ref<IStudentPublicationDto | null>(null)
  const loading = ref(true)
  const error = ref('')
  const saving = ref(false)
  const actionError = ref('')
  let request = new AbortController()
  onScopeDispose(() => request.abort())

  async function load() {
    request.abort()
    request = new AbortController()
    const { signal } = request
    loading.value = true
    error.value = ''
    try {
      const result = await loadStudentPublication(signal)
      if (signal.aborted) return
      if (result?.status === 'DRAFT' && !result.missing.length && !result.publicationPreview) {
        error.value = loadError
        return
      }
      publication.value = result
    } catch {
      if (!signal.aborted) error.value = loadError
    } finally {
      if (!signal.aborted) loading.value = false
    }
  }

  const publicValues = computed(() => {
    const preview = publication.value?.publicationPreview
    if (!preview) return ''
    return `${preview.firstName} ${preview.lastNameInitial}. · ${preview.city} · ${preview.travelRadiusKm} km`
  })

  async function publish() {
    const current = publication.value
    if (current?.status !== 'DRAFT' || current.missing.length || !current.publicationPreview) return
    const preview = current.publicationPreview
    await change(
      (signal) => publishStudentProfile(signal, preview),
      'La publication a échoué. Réessayez.',
    )
  }

  async function change(action: (signal: AbortSignal) => Promise<void>, failure: string) {
    if (saving.value || loading.value || error.value) return
    saving.value = true
    actionError.value = ''
    const { signal } = request
    try {
      await action(signal)
    } catch (cause) {
      if (signal.aborted) return
      if (cause instanceof ApiError && cause.code === 'PUBLIC_IDENTITY_CHANGED') {
        actionError.value = 'Vos informations ont changé. Vérifiez-les avant de publier.'
      } else if (cause instanceof ApiError && cause.code === 'PROFILE_NOT_PUBLISHABLE') {
        actionError.value = 'Votre profil ne peut pas encore être publié : il manque des éléments.'
      } else if (cause instanceof ApiError && cause.code === 'PROFILE_SUSPENDED') {
        actionError.value = 'Votre profil est suspendu par l’équipe Epolia.'
      } else {
        actionError.value = failure
      }
    } finally {
      if (!signal.aborted) saving.value = false
    }
    // Shows the server state, whether the action worked or not.
    if (!signal.aborted) await load()
  }

  void load()

  return {
    publication,
    loading,
    error,
    saving,
    actionError,
    reload: load,
    publicValues,
    publish,
    unpublish: () => change(unpublishStudentProfile, 'Le retrait a échoué. Réessayez.'),
  }
}
