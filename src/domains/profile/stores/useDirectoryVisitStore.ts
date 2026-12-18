import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { useAuthStore } from '@/domains/auth/stores/authStore'

function initialVisit() {
  return { query: '', expanded: false, studentId: '', lastVisibleId: '', top: 0, pages: 1 }
}

// Only keep a reading position in memory. Public results are always fetched again.
export const useDirectoryVisitStore = defineStore('directory-visit', () => {
  const auth = useAuthStore()
  const visit = ref(initialVisit())

  function take() {
    const saved = visit.value
    visit.value = initialVisit()
    return saved
  }

  watch(
    () => auth.user?.id,
    (id, previous) => {
      if (!previous && id && auth.isRestoring) return
      visit.value = initialVisit()
    },
    { flush: 'sync' },
  )

  return { visit, take }
})
