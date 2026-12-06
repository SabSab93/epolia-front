import { onScopeDispose, ref } from 'vue'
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
      publication.value = await loadStudentPublication(signal)
    } catch {
      if (!signal.aborted) error.value = loadError
    } finally {
      if (!signal.aborted) loading.value = false
    }
  }

  async function change(action: typeof publishStudentProfile, failure: string) {
    saving.value = true
    actionError.value = ''
    const { signal } = request
    try {
      await action(signal)
    } catch (cause) {
      if (signal.aborted) return
      if (cause instanceof ApiError && cause.code === 'PROFILE_NOT_PUBLISHABLE') {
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
    publish: () => change(publishStudentProfile, 'La publication a échoué. Réessayez.'),
    unpublish: () => change(unpublishStudentProfile, 'Le retrait a échoué. Réessayez.'),
  }
}
