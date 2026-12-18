import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { isStudentId } from '@/domains/profile/api/studentDirectoryApi'

// Only a public student UUID may cross the authentication flow, never a URL.
export function useContactReturn() {
  const route = useRoute()
  const studentId = computed(() =>
    isStudentId(route.query.contact) ? route.query.contact : undefined,
  )
  const contactQuery = computed(() => (studentId.value ? { contact: studentId.value } : {}))
  const returnProfile = computed(() =>
    studentId.value ? { name: 'public-student', params: { userId: studentId.value } } : undefined,
  )
  return { contactQuery, returnProfile }
}
