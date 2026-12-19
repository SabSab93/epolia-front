import { computed, nextTick, provide, ref, useTemplateRef, watch } from 'vue'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import type BaseTitle from '@/shared/components/BaseTitle.vue'
import { useRoute, useRouter } from 'vue-router'
import type { IStudentSummaryRow } from '@/domains/onboarding/models/types/studentSummary.type'
import { useStudentDraft } from '@/domains/onboarding/composables/useStudentDraft'
import {
  educationKey,
  readEducationId,
  savedStepRecordsKey,
  studentSteps,
  stepDestination,
  isStudentReplay,
} from '@/domains/onboarding/studentSteps'

export function useStudentOnboarding() {
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()
  const draft = useStudentDraft()
  const heading = useTemplateRef<InstanceType<typeof BaseTitle>>('heading')
  const replay = computed(() => isStudentReplay(route.query))
  const completed = ref<Record<string, boolean | undefined>>({})
  const savedRecords = ref<Record<string, string>>({})
  provide(savedStepRecordsKey, savedRecords)
  const index = computed(() => studentSteps.findIndex((step) => step.id === route.meta.studentStep))
  const active = computed(() => studentSteps[index.value])
  const previous = computed(() => studentSteps[index.value - 1])
  // Remember the active education across refreshes in this tab. Its ownership and
  // current dates are rechecked against the student's private education list.
  function resumeEducation(restarting: boolean) {
    savedRecords.value = {}
    if (!auth.user) return
    if (restarting && active.value?.id === 'studies') {
      try {
        sessionStorage.removeItem(educationKey(auth.user.id, restarting))
      } catch {
        // A replay still starts empty when storage is disabled.
      }
      return
    }
    const id = readEducationId(auth.user.id, restarting)
    if (id) savedRecords.value.studies = id
  }
  function destinationForStep(id: string) {
    const destination = stepDestination(id)
    return replay.value ? { ...destination, query: { recommencer: '1' } } : destination
  }
  const returnToVerification = computed(
    () => active.value?.id === 'studies' && route.query.retour === 'justificatif',
  )
  const verificationDestination = { name: 'student-verification-status' }
  const editingFromSummary = computed(
    () => active.value?.id !== 'summary' && route.query.returnTo === 'summary',
  )
  function canGoBackToSummary() {
    return editingFromSummary.value && router.options.history.state.fromStudentSummary === true
  }
  function onBackClick(event: MouseEvent) {
    if (!canGoBackToSummary()) return
    event.preventDefault()
    router.back()
  }
  const backTo = computed(() => {
    if (returnToVerification.value) return verificationDestination
    if (editingFromSummary.value) return destinationForStep('summary')
    return previous.value ? destinationForStep(previous.value.id) : null
  })
  const backLabel = computed(() => {
    if (returnToVerification.value) return 'Retour au justificatif'
    if (editingFromSummary.value) return 'Retour au récapitulatif'
    return previous.value ? 'Retour à ' + previous.value.title : undefined
  })
  const progress = computed(() =>
    studentSteps.map((step, position) => ({
      id: step.id,
      label: step.title,
      completed: completed.value[step.id] ?? (position < index.value ? null : undefined),
    })),
  )

  const statusLabels = computed(() =>
    active.value && completed.value[active.value.id] ? { current: 'Terminée' } : undefined,
  )

  // The active form loads its own draft. On direct entry, check only earlier
  // steps whose state we have not already heard from a form.
  watch(
    [index, replay],
    ([position, restarting], [, wasRestarting], onCleanup) => {
      if (restarting !== wasRestarting) {
        completed.value = {}
        resumeEducation(restarting)
      }
      // The summary reads all five steps together, including after an edit.
      if (restarting || active.value?.id === 'summary') return
      const request = new AbortController()
      onCleanup(() => request.abort())
      for (const step of studentSteps.slice(0, Math.max(0, position))) {
        if (completed.value[step.id] !== undefined || !('hasSavedData' in step)) continue
        void step.hasSavedData(request.signal).then(
          (saved) => {
            if (!request.signal.aborted) completed.value[step.id] = saved
          },
          () => {
            /* An unavailable draft has unknown completion. */
          },
        )
      }
    },
    { immediate: true },
  )

  function restoreStep(saved: boolean, recordId?: string) {
    if (!active.value) return
    completed.value[active.value.id] = saved
    if (recordId) {
      savedRecords.value[active.value.id] = recordId
      if (auth.user && active.value.id === 'studies') {
        const key = educationKey(auth.user.id, replay.value)
        try {
          sessionStorage.setItem(key, recordId)
        } catch {
          // Storage may be disabled. Continue with this visit's saved record.
        }
      }
    }
  }
  let editedStep: string | undefined
  watch([active, editingFromSummary], ([step], [previousStep, wasEditing]) => {
    editedStep = step?.id === 'summary' && wasEditing ? previousStep?.id : undefined
  })
  async function restoreSummary(rows: IStudentSummaryRow[]) {
    for (const row of rows) completed.value[row.id] = row.complete
    if (!editedStep) return
    await nextTick()
    if (document.activeElement === heading.value?.$el) {
      document.querySelector<HTMLElement>(`[data-summary-step="${editedStep}"]`)?.focus()
    }
  }
  function advanceAfterSave(recordId?: string, complete = true) {
    if (!active.value) return
    draft.markSaved()
    restoreStep(complete, recordId)
    if (editingFromSummary.value) {
      // A direct edit URL has no summary entry to return to.
      if (canGoBackToSummary()) router.back()
      else void router.replace(destinationForStep('summary'))
      return
    }
    if (returnToVerification.value) {
      void router.replace(verificationDestination)
      return
    }
    const next = studentSteps[index.value + 1]
    if (next) void router.push(destinationForStep(next.id))
  }
  const focusHeading = () => heading.value?.$el.focus()
  watch([active, replay, heading], focusHeading, { flush: 'post' })
  const stepListeners = computed(() =>
    active.value?.id === 'summary'
      ? { summaryLoaded: restoreSummary, retry: focusHeading }
      : { restored: restoreStep, saved: advanceAfterSave },
  )

  return {
    ...draft,
    finishLater: () => draft.finishLater(() => router.replace({ name: 'student-dashboard' })),
    active,
    replay,
    backTo,
    onBackClick,
    backLabel,
    stepCounter: computed(
      () => `Étape ${index.value + 1} sur ${studentSteps.length} · ${active.value?.label}`,
    ),
    progress,
    savedRecords,
    statusLabels,
    editingFromSummary,
    stepListeners,
  }
}
