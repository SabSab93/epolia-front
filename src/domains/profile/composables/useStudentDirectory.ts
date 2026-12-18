import { onScopeDispose, ref, watch } from 'vue'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { loadStudentPage } from '@/domains/profile/api/studentDirectoryApi'
import type { IStudentResultDto } from '@/domains/profile/models/dtos/studentDirectory.dto'

export function useStudentDirectory() {
  const auth = useAuthStore()
  const students = ref<IStudentResultDto[]>([])
  const nextCursor = ref<string | null>(null)
  const loading = ref(false)
  const failed = ref(false)
  let request: AbortController | undefined

  async function reload() {
    request?.abort()
    request = new AbortController()
    const { signal } = request
    students.value = []
    nextCursor.value = null
    failed.value = false
    loading.value = true
    try {
      const page = await loadStudentPage(signal)
      if (signal.aborted) return
      students.value = page.items
      nextCursor.value = page.nextCursor
    } catch {
      if (!signal.aborted) failed.value = true
    } finally {
      if (!signal.aborted) loading.value = false
    }
  }

  watch(() => auth.user?.id, reload, { immediate: true, flush: 'sync' })
  onScopeDispose(() => request?.abort())
  return { students, nextCursor, loading, failed, reload }
}
