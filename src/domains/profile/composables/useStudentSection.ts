import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthLayout } from '@/domains/auth/composables/useAuthLayout'
import { useStudentDraft } from '@/domains/onboarding/composables/useStudentDraft'
import { studentSectionLink, studentSectionOrigin } from '@/domains/profile/studentSections'

export function useStudentSection() {
  const route = useRoute()
  const { goBack } = useAuthLayout()
  const { markSaved, confirmExit, answerExit, guard } = useStudentDraft('manual')
  const origin = computed(() => {
    const fromProfile = route.query.from === 'profile'
    const { returnTo } = route.query
    if (route.name === 'student-edit-services' && returnTo === 'pricing') {
      return {
        to: studentSectionLink('student-edit-pricing', fromProfile),
        label: 'Retour aux tarifs',
      }
    }
    if (
      route.name === 'student-edit-studies' &&
      (returnTo === 'verification' || returnTo === 'deposit')
    ) {
      return {
        to: studentSectionLink(
          returnTo === 'deposit' ? 'student-deposit' : 'student-verification-status',
          fromProfile,
        ),
        label: 'Retour au justificatif',
      }
    }
    return studentSectionOrigin(route.query)
  })

  function finish() {
    markSaved()
    goBack(origin.value.to)
  }

  return { origin, finish, confirmExit, answerExit, guard }
}
