import { computed, ref, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { studentSectionLink } from '@/domains/profile/studentSections'
import { useStudentSection } from '@/domains/profile/composables/useStudentSection'
import { useAuthLayout } from '@/domains/auth/composables/useAuthLayout'
import { listEducations } from '@/domains/studies/api/studiesApi'
import { useStudentVerificationHistory } from '@/domains/verification/composables/useStudentVerificationHistory'
import type { SelectOption } from '@/shared/models/types/selectOption.type'

export function useStudentVerificationStatus() {
  const router = useRouter()
  const route = useRoute()
  const { goBack } = useAuthLayout()
  const { origin, finish, confirmExit, answerExit, guard } = useStudentSection()
  const {
    verification,
    hasSubmitted,
    education,
    futureStart,
    renewalLabel,
    previousRequests,
    validUntil,
    allowsPublicProfile,
    loading,
    error,
    reload,
  } = useStudentVerificationHistory()
  const replacing = ref(false)
  const content = useTemplateRef<HTMLElement>('content')
  const educationOptions = ref<SelectOption[]>([])
  const educationState = ref<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const selectedEducationId = ref('')
  const educationAttempt = ref(0)
  const rejected = computed(() =>
    verification.value?.status === 'REJECTED' ? verification.value : null,
  )
  const educationId = computed(() => {
    if (education.value) return education.value.id
    if (rejected.value?.educationId) return rejected.value.educationId
    return educationOptions.value.some(({ value }) => value === selectedEducationId.value)
      ? selectedEducationId.value
      : ''
  })
  const firstDeposit = computed(
    () => route.name === 'student-deposit' && !loading.value && !error.value && !hasSubmitted.value,
  )
  const depositing = computed(() => firstDeposit.value || replacing.value)
  const showForm = computed(
    () =>
      depositing.value &&
      (!!education.value || !!rejected.value?.educationId || educationOptions.value.length > 0),
  )

  watch([depositing, rejected, educationAttempt], async ([active, refusal], _, onCleanup) => {
    educationOptions.value = []
    selectedEducationId.value = ''
    educationState.value = 'idle'
    if (!active || refusal?.educationId || education.value) return

    const request = new AbortController()
    onCleanup(() => request.abort())
    educationState.value = 'loading'
    try {
      const educations = await listEducations(request.signal)
      if (request.signal.aborted) return
      educationOptions.value = educations.map(({ id, title, school, startDate }) => ({
        value: id,
        label: [title, school, startDate?.slice(0, 4)].filter(Boolean).join(' — '),
      }))
      if (firstDeposit.value && educations.length === 1)
        selectedEducationId.value = educations[0]!.id
      educationState.value = 'ready'
    } catch {
      if (!request.signal.aborted) educationState.value = 'error'
    }
  })

  watch(
    [content, educationState],
    ([element]) => element?.querySelector<HTMLElement>('[data-verification-heading]')?.focus(),
    { flush: 'post' },
  )

  function openSection(name: string) {
    void router.push(studentSectionLink(name, route.query.from === 'profile'))
  }

  function afterSubmission() {
    if (education.value?.changing) {
      replacing.value = false
      reload()
    } else finish()
  }

  function back() {
    goBack(origin.value.to)
  }

  async function closeForm() {
    if (firstDeposit.value) back()
    else if (await guard()) replacing.value = false
  }

  function refreshAfterConflict() {
    replacing.value = false
    reload()
  }

  function goToStudies() {
    void router.push({
      name: 'student-edit-studies',
      query: { from: route.query.from, returnTo: firstDeposit.value ? 'deposit' : 'verification' },
    })
  }

  return {
    verification,
    education,
    futureStart,
    renewalLabel,
    previousRequests,
    validUntil,
    allowsPublicProfile,
    loading,
    error,
    reload,
    replacing,
    educationId,
    educationOptions,
    educationState,
    selectedEducationId,
    showForm,
    depositing,
    firstDeposit,
    origin,
    openSection,
    afterSubmission,
    confirmExit,
    answerExit,
    refreshAfterConflict,
    closeForm,
    finish,
    back,
    goToStudies,
    retryEducations: () => {
      educationAttempt.value += 1
    },
  }
}
