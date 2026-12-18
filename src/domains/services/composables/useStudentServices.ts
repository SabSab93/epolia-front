import { isDraftConflict } from '@/domains/onboarding/studentDraftRequest'
import { useStepDraft } from '@/domains/onboarding/composables/useStudentDraft'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import {
  hasSavedSelection,
  loadServiceSelection,
  saveServiceSelection,
} from '@/domains/services/api/serviceSelectionApi'
import { buildDomainChoices } from '@/domains/services/buildDomainChoices'
import type { IServiceSelectionDto } from '@/domains/services/models/dtos/serviceSelection.dto'
import { useStudyServicePreview } from '@/domains/services/composables/useStudyServicePreview'
import {
  readServiceDraft,
  removeServiceDraft,
  serviceAccountState,
  writeServiceDraft,
  type ServiceSelectionDraftTypes,
} from '@/domains/services/storage/serviceSelectionDraft'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { ApiError } from '@/shared/api/apiClient'

export function useStudentServices(emit: {
  (event: 'saved'): void
  (event: 'restored', saved: boolean): void
}) {
  const snapshot = ref<IServiceSelectionDto>()
  const {
    study,
    catalogue,
    recommendedIds,
    state: catalogueState,
    retry: retryCatalogue,
  } = useStudyServicePreview()
  const auth = useAuthStore()
  const owner = auth.user?.id
  const draftKey = computed(() => {
    const education = study.value
    if (!owner || auth.user?.id !== owner || !education) return
    return 'epolia:service-draft:' + JSON.stringify([owner, education.id, education.catalogOfferId])
  })
  const deviceDraft = shallowRef<ServiceSelectionDraftTypes>()
  const openDomainIds = ref<string[]>()
  const ids = ref<string[]>([])
  const state = ref<'loading' | 'ready' | 'error' | 'no-profile'>('loading')
  const saving = ref(false)
  const lockInputs = ref(false)
  const unconfirmed = ref(false)
  const confirmRemoval = ref(false)
  const message = ref('')
  const success = ref(false)
  const edited = ref(false)
  let request: AbortController | undefined
  let mounted = true
  const options = computed(() =>
    buildDomainChoices(snapshot.value, catalogue.value, recommendedIds.value),
  )
  const availableDomains = computed(() => options.value.filter((option) => !option.disabled))
  const accessibleDomainCount = computed(() => availableDomains.value.length)
  const hasAvailableDomain = computed(() => accessibleDomainCount.value > 0)
  const openDomains = computed(() => {
    if (openDomainIds.value) {
      return availableDomains.value.filter((domain) => openDomainIds.value?.includes(domain.value))
    }
    const initial =
      availableDomains.value.find((domain) => domain.value === snapshot.value?.domainId) ??
      availableDomains.value.find((domain) => domain.recommended) ??
      (accessibleDomainCount.value === 1 ? availableDomains.value[0] : undefined)
    return initial ? [initial] : []
  })
  function isDomainOpen(id: string) {
    return openDomains.value.some((group) => group.value === id)
  }

  const suggestionDomain = shallowRef<{ id: string; label: string }>()
  const suggestionOpen = ref(false)
  const catalogDomainIds = computed(
    () =>
      new Set(
        catalogue.value.flatMap(({ domainId }) =>
          domainId?.startsWith('catalogue:') && domainId.length > 'catalogue:'.length
            ? [domainId]
            : [],
        ),
      ),
  )

  function canRequestSpecialty(id: string) {
    return (
      !!owner &&
      auth.user?.id === owner &&
      state.value === 'ready' &&
      catalogueState.value === 'ready' &&
      !saving.value &&
      catalogDomainIds.value.has(id)
    )
  }

  function openSpecialtySuggestion(group: { value: string; label: string }) {
    if (!canRequestSpecialty(group.value) || !isDomainOpen(group.value)) return
    suggestionDomain.value = { id: group.value, label: group.label }
    suggestionOpen.value = true
  }

  watch(
    () => auth.user?.id,
    () => {
      suggestionOpen.value = false
      suggestionDomain.value = undefined
    },
    { flush: 'sync' },
  )
  const allDomainsVisible = ref(false)
  const visibleDomains = computed(() =>
    allDomainsVisible.value
      ? options.value
      : options.value.filter((option, index) => index < 5 || isDomainOpen(option.value)),
  )
  const selectedGroups = computed(() =>
    availableDomains.value
      .map(({ value, label, services }) => ({
        value,
        label,
        services: services.filter((item) => ids.value.includes(item.id)),
      }))
      .filter((group) => group.services.length),
  )
  const selectedServices = computed(() => selectedGroups.value.flatMap((group) => group.services))
  // The onboarding catalogue uses its own IDs. Existing specialties and their
  // prices remain readable on the account and independent of this selection.
  const retainedServices = computed(() => {
    const data = snapshot.value
    if (!data) return []
    return data.selected.filter((item) =>
      data.revision === null
        ? !catalogue.value.some((entry) => entry.id === item.id)
        : !item.id.startsWith('hors-cesu-'),
    )
  })
  const removals = computed(
    () =>
      snapshot.value?.selected.filter(
        (saved) =>
          !retainedServices.value.includes(saved) &&
          !selectedServices.value.some(
            (item) => item.id === saved.id && item.domainId === saved.domainId,
          ),
      ) ?? [],
  )
  const dirty = computed(() => {
    const draft = deviceDraft.value
    if (!draft)
      return (
        removals.value.length > 0 ||
        selectedServices.value.length + retainedServices.value.length !==
          (snapshot.value?.selected.length ?? 0)
      )
    return (
      draft.groups.length !== selectedGroups.value.length ||
      draft.groups.some((saved) => {
        const selected = selectedGroups.value.find(
          (group) => group.value === saved.domainId,
        )?.services
        return (
          !selected ||
          selected.length !== saved.specialtyIds.length ||
          !selected.every((item) => saved.specialtyIds.includes(item.id))
        )
      })
    )
  })
  const localSaved = computed(() => !!deviceDraft.value && !dirty.value)
  const valid = computed(() => selectedGroups.value.length > 0)
  const canSaveOnAccount = computed(
    () =>
      !!snapshot.value?.revision &&
      selectedServices.value.every((item) =>
        snapshot.value?.eligible.some(
          (eligible) => eligible.id === item.id && eligible.domainId === item.domainId,
        ),
      ),
  )
  const canSave = computed(
    () =>
      catalogueState.value === 'ready' &&
      valid.value &&
      (canSaveOnAccount.value || !!draftKey.value),
  )
  // Both independent reads must finish before validating a stored choice against the current offer.
  let checkedDeviceDraft = false
  watch([draftKey, snapshot, catalogueState], ([key, data, catalogueStatus]) => {
    if (checkedDeviceDraft || !key || !data || catalogueStatus !== 'ready') return
    checkedDeviceDraft = true
    if (edited.value) return
    try {
      const draft = readServiceDraft(key)
      if (!draft) return
      const previousAccountState =
        data.revision === '0' ? serviceAccountState({ ...data, revision: null }) : undefined
      if (
        draft.accountState !== serviceAccountState(data) &&
        draft.accountState !== previousAccountState
      )
        return
      const allowed = availableDomains.value.flatMap((group) => {
        const saved = draft.groups.find((item) => item.domainId === group.value)
        return group.services.filter((item) => saved?.specialtyIds.includes(item.id))
      })
      if (!allowed.length) return
      openDomainIds.value = [...new Set(allowed.map((item) => item.domainId))]
      ids.value = allowed.map((item) => item.id)
      deviceDraft.value = draft
      if (dirty.value) {
        edited.value = true
        message.value =
          'Certaines prestations de votre brouillon ne sont plus disponibles. Vérifiez vos choix.'
      }
    } catch {
      message.value = 'Le stockage de cet appareil est indisponible.'
    }
  })
  function useSnapshot(data: IServiceSelectionDto) {
    unconfirmed.value = false
    deviceDraft.value = undefined
    snapshot.value = data
    emit('restored', hasSavedSelection(data))
    const savedChoices = data.selected.filter(
      (s) =>
        (data.revision === null || s.id.startsWith('hors-cesu-')) &&
        data.eligible.some((e) => e.id === s.id && e.domainId === s.domainId),
    )
    ids.value = savedChoices.map(({ id }) => id)
    openDomainIds.value = savedChoices.length
      ? [...new Set(savedChoices.map(({ domainId }) => domainId))]
      : undefined
    edited.value = false
    state.value = 'ready'
  }
  async function load(keepChoices = false) {
    request?.abort()
    const controller = new AbortController()
    request = controller
    state.value = 'loading'
    const previousOpen = openDomains.value
    const previousChoices = selectedServices.value
    try {
      const data = await loadServiceSelection(controller.signal)
      if (controller.signal.aborted) return
      useSnapshot(data)
      if (keepChoices) {
        const remaining = previousChoices.filter((item) =>
          availableDomains.value.some(
            (group) =>
              group.value === item.domainId &&
              group.services.some((service) => service.id === item.id),
          ),
        )
        if (remaining.length || (managed && !previousChoices.length)) {
          ids.value = remaining.map((item) => item.id)
          edited.value = true
        }
        const stillOpen = previousOpen.filter((group) =>
          availableDomains.value.some((item) => item.value === group.value),
        )
        if (stillOpen.length || !previousOpen.length)
          openDomainIds.value = stillOpen.map((group) => group.value)
        for (const group of previousOpen) {
          if (!stillOpen.includes(group))
            message.value += ' Domaine devenu indisponible : ' + group.label + '.'
        }
        const lost = previousChoices.filter((item) => !remaining.includes(item))
        if (lost.length)
          message.value +=
            ' Prestations devenues indisponibles : ' +
            lost.map((item) => item.label).join(', ') +
            '.'
      }
    } catch (e) {
      if (!controller.signal.aborted)
        state.value =
          e instanceof ApiError && e.code === 'STUDENT_PROFILE_NOT_FOUND' ? 'no-profile' : 'error'
    }
  }
  function toggleDomain(id: string) {
    if (lockInputs.value || !availableDomains.value.some((domain) => domain.value === id)) return
    const current = openDomains.value.map((group) => group.value)
    openDomainIds.value = current.includes(id)
      ? current.filter((value) => value !== id)
      : [...current, id]
  }
  function toggle(id: string, checked: boolean) {
    if (
      catalogueState.value !== 'ready' ||
      lockInputs.value ||
      !openDomains.value.some((group) => group.services.some((item) => item.id === id))
    )
      return
    edited.value = true
    ids.value = ids.value.filter((item) => item !== id)
    if (checked) ids.value.push(id)
    message.value = ''
    success.value = false
  }
  function submit() {
    if (!canSave.value || saving.value) return
    if (!canSaveOnAccount.value) {
      saveOnDevice()
      return
    }
    if (managed && !unconfirmed.value && !dirty.value && !deviceDraft.value) {
      emit('saved')
      return
    }
    if (removals.value.length) confirmRemoval.value = true
    else void save()
  }
  function saveOnDevice() {
    const key = draftKey.value
    const active = selectedGroups.value[0]?.value
    if (!key || !snapshot.value || !active || !valid.value) return
    const draft = {
      accountState: serviceAccountState(snapshot.value),
      activeDomainId: active,
      groups: selectedGroups.value.map((group) => ({
        domainId: group.value,
        specialtyIds: group.services.map((item) => item.id),
      })),
    }
    try {
      writeServiceDraft(key, draft)
      deviceDraft.value = draft
      edited.value = false
      message.value = ''
    } catch {
      message.value =
        'Impossible d’enregistrer sur cet appareil. Vos choix sont conservés sur cet écran.'
    }
  }
  async function save(advance = true, automatic = false) {
    confirmRemoval.value = false
    const revision = snapshot.value?.revision
    if (!revision || !canSaveOnAccount.value || saving.value) return
    saving.value = true
    lockInputs.value = advance
    message.value = ''
    success.value = false
    try {
      const updated = await saveServiceSelection(
        revision,
        selectedServices.value.map((item) => item.id),
        automatic,
      )
      if (!mounted) return
      if (draftKey.value) {
        try {
          removeServiceDraft(draftKey.value)
        } catch {
          // The new server revision also invalidates an obsolete device draft.
        }
      }
      if (advance) useSnapshot(updated)
      else {
        // Keep the open domains and any choices made during this request.
        snapshot.value = updated
        deviceDraft.value = undefined
        unconfirmed.value = false
        edited.value = dirty.value
        emit('restored', hasSavedSelection(updated))
      }
      success.value = advance
      saving.value = false
      if (advance) emit('saved')
      return true
    } catch (error) {
      if (!mounted) return
      if (isDraftConflict(error)) throw error
      if (
        error instanceof ApiError &&
        (error.status === 409 ||
          error.code === 'SPECIALTY_NOT_ELIGIBLE' ||
          error.code === 'SPECIALTY_DOMAIN_MISMATCH')
      ) {
        message.value =
          'Vos choix ou les prestations disponibles ont changé. Vérifiez la sélection actualisée avant de la confirmer.'
        await load(true)
      } else {
        message.value =
          'L’enregistrement n’a pas pu être confirmé. Vos choix sont conservés sur cet écran. Réessayez.'
        if (managed && auth.user?.id === owner) {
          // Confirm the revision before a later edit could remove a saved choice.
          unconfirmed.value = true
          await load(true)
          if (!unconfirmed.value && !dirty.value && valid.value) {
            message.value = ''
            return true
          }
        }
      }
    } finally {
      lockInputs.value = false
      saving.value = false
    }
  }
  function retry() {
    return load(!!snapshot.value)
  }
  onMounted(() => load())
  onBeforeUnmount(() => {
    mounted = false
    request?.abort()
  })
  const managed = useStepDraft({
    changes: () =>
      unconfirmed.value || (edited.value && dirty.value) ? JSON.stringify(ids.value) : null,
    busy: () => saving.value,
    // Removing services also removes their prices and always needs explicit confirmation.
    canSave: () =>
      state.value === 'ready' &&
      !unconfirmed.value &&
      canSave.value &&
      canSaveOnAccount.value &&
      !removals.value.length &&
      !confirmRemoval.value,
    save: async (automatic) => (await save(false, automatic)) === true,
  })
  if (!managed)
    onBeforeRouteLeave(
      () =>
        !saving.value &&
        (!edited.value ||
          !dirty.value ||
          window.confirm('Quitter sans enregistrer votre sélection ?')),
    )
  return {
    managed,
    snapshot,
    options,
    hasAvailableDomain,
    accessibleDomainCount,
    openDomains,
    isDomainOpen,
    suggestionDomain,
    suggestionOpen,
    canRequestSpecialty,
    openSpecialtySuggestion,
    visibleDomains,
    allDomainsVisible,
    ids,
    removals,
    retainedServices,
    retryCatalogue,
    valid,
    canSave,
    canSaveOnAccount,
    localSaved,
    study,
    catalogueState,
    recommendedIds,
    state,
    lockInputs,
    saving,
    success,
    message,
    confirmRemoval,
    retry,
    submit,
    save,
    toggle,
    toggleDomain,
  }
}
