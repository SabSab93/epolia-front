import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthLayout } from '@/domains/auth/composables/useAuthLayout'
import { useStudentDraft } from '@/domains/onboarding/composables/useStudentDraft'
import { studentSectionLink } from '@/domains/profile/studentSections'
import type {
  IEducationChangeDto,
  IEducationDto,
} from '@/domains/studies/models/dtos/education.dto'
import { useStudentVerificationHistory } from '@/domains/verification/composables/useStudentVerificationHistory'

export function useStudentEducationChange() {
  const route = useRoute()
  const router = useRouter()
  const { goBack } = useAuthLayout()
  const { confirmExit, answerExit, markSaved, guard } = useStudentDraft('manual')
  const { education, loading, error, reload } = useStudentVerificationHistory()
  const proposal = ref<IEducationChangeDto>()
  const preparedStudy = ref<IEducationDto>()
  function prepare(next: IEducationChangeDto, study: IEducationDto) {
    preparedStudy.value = study
    proposal.value = next
  }
  const fromProfile = route.query.from === 'profile'
  const status = studentSectionLink('student-verification-status', fromProfile)
  const previous = computed(() =>
    education.value?.changing ? status : studentSectionLink('student-edit-studies', fromProfile),
  )
  watch(education, () => {
    preparedStudy.value = undefined
    proposal.value = undefined
  })

  // Checking a bookmarked link can reveal a pending review or a decision on another device.
  watch(loading, (busy) => {
    if (!busy && !error.value && !education.value?.canChange) followRequest()
  })

  function back() {
    goBack(previous.value)
  }
  async function edit() {
    if (await guard()) proposal.value = undefined
  }
  function followRequest() {
    markSaved()
    void router.replace(status)
  }
  return {
    education,
    loading,
    error,
    reload,
    proposal,
    preparedStudy,
    prepare,
    confirmExit,
    answerExit,
    back,
    edit,
    followRequest,
  }
}
