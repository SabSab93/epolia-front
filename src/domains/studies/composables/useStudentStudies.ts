import { isCompleteCurrentEducation } from '@/domains/studies/currentEducation'
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useDraftGuard } from '@/domains/onboarding/composables/useStudentDraft'
import { isStudentReplay } from '@/domains/onboarding/studentSteps'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute } from 'vue-router'
import { getCampusOffers, listEducations } from '@/domains/studies/api/studiesApi'
import type { IEducationDto } from '@/domains/studies/models/dtos/education.dto'

export function useStudentStudies(
  emit: {
    (event: 'saved', recordId: string): void
    (event: 'restored', saved: boolean, recordId?: string): void
  },
  resumeRecordId?: string,
) {
  const route = useRoute()
  const current = ref<IEducationDto>()
  const page = ref<'loading' | 'error' | 'form' | 'saved'>('loading')
  const busy = ref(false)
  const dirty = ref(false)
  const savedPanel = useTemplateRef<HTMLElement>('savedPanel')
  const offerDetail = ref('')
  let request: AbortController | undefined
  watch(
    page,
    (screen) => {
      if (screen === 'saved') savedPanel.value?.focus()
    },
    { flush: 'post' },
  )
  function onDraftCreated(record: IEducationDto) {
    current.value = record
    dirty.value = false
    busy.value = false
    emit('restored', isCompleteCurrentEducation(record), record.id)
  }
  function canLeave() {
    return (
      !busy.value &&
      (!dirty.value ||
        window.confirm('Quitter sans enregistrer les modifications de cette formation ?'))
    )
  }
  const managed = useDraftGuard()
  if (!managed) onBeforeRouteLeave(canLeave)
  if (!managed)
    onBeforeRouteUpdate(
      (to, from) => isStudentReplay(to.query) === isStudentReplay(from.query) || canLeave(),
    )
  function onSaved(record: IEducationDto) {
    busy.value = false
    dirty.value = false
    current.value = record
    page.value = 'saved'
    emit('saved', record.id)
  }
  async function load() {
    request?.abort()
    const controller = new AbortController()
    request = controller
    page.value = 'loading'
    dirty.value = false
    busy.value = false
    try {
      const result = await listEducations(controller.signal)
      if (controller.signal.aborted) return
      const requestedId = route.params.educationId
      const remembered = result.find((record) => record.id === (requestedId || resumeRecordId))
      // Never edit another course if the one shown on the profile has been removed.
      if (requestedId && !remembered) {
        page.value = 'error'
        return
      }
      const resume =
        remembered ??
        result.find((row) => !!row.editLock) ??
        result.find(isCompleteCurrentEducation) ??
        result[0]
      current.value = resume
      emit('restored', !!resume && isCompleteCurrentEducation(resume))
      page.value = 'form'
      if (resume?.source === 'LEGACY' && resume.catalogCampusId && resume.catalogOfferId) {
        const offers = await getCampusOffers(resume.catalogCampusId, controller.signal).catch(
          () => [],
        )
        if (!controller.signal.aborted)
          offerDetail.value =
            offers.find((offer) => offer.id === resume.catalogOfferId)?.detail ?? ''
      }
    } catch {
      if (!controller.signal.aborted) page.value = 'error'
    }
  }
  onMounted(load)
  onBeforeUnmount(() => request?.abort())
  return { current, page, busy, dirty, offerDetail, onSaved, onDraftCreated, load }
}
