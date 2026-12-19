import { isDraftConflict } from '@/domains/onboarding/studentDraftRequest'
import { useStepDraft } from '@/domains/onboarding/composables/useStudentDraft'
import { amountText, formatServiceAmount } from '@/domains/services/formatServiceAmount'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import {
  hasSavedPrices,
  loadServicePrices,
  saveServicePrices,
} from '@/domains/services/api/servicePricingApi'
import type {
  IServicePriceDto,
  IServicePriceGuideDto,
  IServicePriceUpdateDto,
  ServicePricingTypeTypes,
} from '@/domains/services/models/dtos/servicePricing.dto'
import { ApiError } from '@/shared/api/apiClient'

interface IPriceDraft {
  pricingType: ServicePricingTypeTypes
  amount: string
  error?: string
}

type PriceSaveModeTypes = 'draft' | 'final'

const exampleCommissionPercent = 10
const pricingLabels = { HOURLY: 'À l’heure', FIXED: 'Au forfait' }

function parseCents(amount: string) {
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(amount.trim())
  if (!match) return null
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null
}

function parsePriceInRange(amount: string, { minCents, maxCents }: IServicePriceGuideDto) {
  const cents = parseCents(amount)
  return cents !== null && cents >= minCents && cents <= maxCents ? cents : null
}

export function useStudentPricing(
  emit: {
    (event: 'saved'): void
    (event: 'restored', saved: boolean): void
  },
  profileEdit = false,
) {
  const items = ref<IServicePriceDto[]>([])
  const drafts = ref<Record<string, IPriceDraft>>({})
  const status = ref<'loading' | 'ready' | 'error'>('loading')
  const savingMode = ref<PriceSaveModeTypes>()
  const saving = computed(() => savingMode.value !== undefined)
  // The server may have applied a write even when its response was lost.
  const unconfirmed = ref(new Set<string>())
  const message = ref('')
  const savedMode = ref<PriceSaveModeTypes>()
  const request = new AbortController()
  const { signal } = request

  function guide(item: IServicePriceDto) {
    return item.guides.find((option) => option.pricingType === drafts.value[item.id]?.pricingType)
  }

  function dirty(item: IServicePriceDto) {
    const draft = drafts.value[item.id]
    if (!draft || !item.eligible || !guide(item)) return false
    if (unconfirmed.value.has(item.id)) return true
    if (item.priceCents === null) return draft.amount.trim() !== ''
    return draft.pricingType !== item.pricingType || parseCents(draft.amount) !== item.priceCents
  }

  function validDraftPrice(item: IServicePriceDto) {
    const draft = drafts.value[item.id]
    const bound = guide(item)
    return draft && bound ? parsePriceInRange(draft.amount, bound) : null
  }

  const editableItems = computed(() =>
    items.value.filter((item) => item.eligible && item.guides.length),
  )
  const changedItems = computed(() => editableItems.value.filter(dirty))
  const hasChanges = computed(() => changedItems.value.length > 0)
  const allPricesReady = computed(() =>
    editableItems.value.every(
      (item) => (item.priceCents !== null && !dirty(item)) || validDraftPrice(item) !== null,
    ),
  )
  // Continue only needs complete prices: a student coming back without
  // changes moves on without a new save.
  const canSavePrices = computed(() => allPricesReady.value)
  const canSaveDraft = computed(
    () => hasChanges.value && changedItems.value.every((item) => validDraftPrice(item) !== null),
  )
  const example = computed(() => {
    const service = items.value[0]
    if (!service?.eligible) return
    const draft = drafts.value[service.id]
    const priceCents = validDraftPrice(service)
    if (!draft || priceCents === null) return

    const commissionCents = Math.round((priceCents * exampleCommissionPercent) / 100)
    const commissionAmount = formatServiceAmount(commissionCents, draft.pricingType)
    return {
      label: service.label,
      price: formatServiceAmount(priceCents, draft.pricingType),
      commission: commissionCents ? `− ${commissionAmount}` : commissionAmount,
      estimatedPayout: formatServiceAmount(priceCents - commissionCents, draft.pricingType),
    }
  })

  function applyPrices(prices: IServicePriceDto[], preserve: Record<string, IPriceDraft> = {}) {
    unconfirmed.value.clear()
    items.value = prices
    const next: Record<string, IPriceDraft> = {}
    for (const item of prices) {
      const initial = item.pricingType ?? item.guides[0]?.pricingType
      if (initial) {
        next[item.id] = preserve[item.id] ?? {
          pricingType: initial,
          amount: item.priceCents === null ? '' : String(item.priceCents / 100).replace('.', ','),
        }
      }
    }
    drafts.value = next
  }

  async function load() {
    status.value = 'loading'
    try {
      const prices = await loadServicePrices(signal)
      if (signal.aborted) return
      applyPrices(prices)
      emit('restored', hasSavedPrices(prices))
      status.value = 'ready'
    } catch (error) {
      if (signal.aborted) return
      status.value =
        profileEdit && error instanceof ApiError && error.code === 'STUDENT_PROFILE_NOT_FOUND'
          ? 'ready'
          : 'error'
    }
  }

  function pricingOptions(item: IServicePriceDto) {
    const availableModes = new Set(item.guides.map(({ pricingType }) => pricingType))
    return [
      { value: 'HOURLY', label: pricingLabels.HOURLY, disabled: !availableModes.has('HOURLY') },
      { value: 'FIXED', label: 'Forfait', disabled: !availableModes.has('FIXED') },
    ] as const
  }

  function hasBothPricingModes(item: IServicePriceDto) {
    return pricingOptions(item).every((option) => !option.disabled)
  }

  function updateType(item: IServicePriceDto, value: string | undefined) {
    const option = item.guides.find((row) => row.pricingType === value)
    const draft = drafts.value[item.id]
    if (!option || !draft || option.pricingType === draft.pricingType) return
    draft.pricingType = option.pricingType
    draft.amount =
      option.pricingType === item.pricingType && item.priceCents !== null
        ? String(item.priceCents / 100).replace('.', ',')
        : ''
    draft.error = undefined
    savedMode.value = undefined
    message.value = ''
  }

  function updateAmount(item: IServicePriceDto, amount: string) {
    const draft = drafts.value[item.id]
    if (!draft) return
    draft.amount = amount
    draft.error = undefined
    savedMode.value = undefined
    message.value = ''
  }

  function inputId(item: IServicePriceDto) {
    return 'price-' + item.id
  }

  function rangeText(item: IServicePriceDto) {
    const selected = guide(item)
    if (!selected) return
    return `Montant autorisé : ${amountText(selected.minCents)} à ${amountText(selected.maxCents)}.`
  }

  function validateAmount(item: IServicePriceDto) {
    const draft = drafts.value[item.id]
    const bound = guide(item)
    if (!draft || !bound) return

    if (!dirty(item) || validDraftPrice(item) !== null) {
      draft.error = undefined
      return
    }
    draft.error = draft.amount.trim()
      ? `Saisissez un montant de ${amountText(bound.minCents)} à ${amountText(bound.maxCents)}.`
      : 'Remplacez le tarif enregistré par un montant valide.'
  }

  async function submit(mode: PriceSaveModeTypes, automatic = false) {
    if (saving.value || !(mode === 'draft' ? canSaveDraft.value : canSavePrices.value)) return
    if (mode === 'final' && !hasChanges.value) {
      savedMode.value = 'final'
      emit('saved')
      return
    }
    const changes: IServicePriceUpdateDto[] = []
    for (const item of changedItems.value) {
      const draft = drafts.value[item.id]
      const priceCents = validDraftPrice(item)
      if (!draft || priceCents === null) return
      changes.push({ id: item.id, pricingType: draft.pricingType, priceCents })
    }
    const sent = new Map(Object.entries(drafts.value).map(([id, draft]) => [id, { ...draft }]))
    savingMode.value = mode
    message.value = ''
    savedMode.value = undefined
    try {
      const saved = await saveServicePrices(changes, signal, automatic)
      if (signal.aborted) return
      const preserve: Record<string, IPriceDraft> = {}
      if (managed && mode === 'draft') {
        for (const [id, draft] of Object.entries(drafts.value)) {
          const previous = sent.get(id)
          if (
            previous?.amount !== draft.amount ||
            previous.pricingType !== draft.pricingType ||
            changes.some((change) => change.id === id)
          )
            preserve[id] = draft
        }
      }
      applyPrices(saved, preserve)
      const allSaved = hasSavedPrices(saved)
      if (mode === 'final' && allSaved) {
        savedMode.value = 'final'
        emit('saved')
      } else {
        savedMode.value = 'draft'
        emit('restored', allSaved)
      }
    } catch (error) {
      if (signal.aborted) return
      if (isDraftConflict(error)) throw error
      for (const { id } of changes) unconfirmed.value.add(id)
      message.value =
        error instanceof ApiError &&
        [
          'PRICE_OUT_OF_RANGE',
          'PRICE_GUIDE_MISSING',
          'SPECIALTY_NOT_ELIGIBLE',
          'SERVICE_NOT_SELECTED',
        ].includes(error.code ?? '')
          ? 'Une prestation ou ses limites ont changé. Vérifiez vos choix avant de réessayer.'
          : 'L’enregistrement a échoué. Les montants saisis sont conservés sur cet écran.'
    } finally {
      savingMode.value = undefined
    }
  }

  onMounted(load)
  onBeforeUnmount(() => request.abort())
  const managed = useStepDraft({
    changes: () =>
      hasChanges.value
        ? JSON.stringify(
            changedItems.value.map(({ id }) => [
              id,
              drafts.value[id]?.amount,
              drafts.value[id]?.pricingType,
            ]),
          )
        : null,
    busy: () => saving.value,
    canSave: () => canSaveDraft.value,
    async save(automatic) {
      await submit('draft', automatic)
      return savedMode.value === 'draft'
    },
  })
  if (!managed)
    onBeforeRouteLeave(
      () =>
        !saving.value &&
        (!hasChanges.value || window.confirm('Quitter sans enregistrer vos tarifs ?')),
    )

  return {
    lockInputs: computed(() => saving.value && (!managed || savingMode.value === 'final')),
    managed,
    items,
    drafts,
    status,
    saving,
    savingMode,
    message,
    savedMode,
    editableItems,
    allPricesReady,
    canSavePrices,
    canSaveDraft,
    exampleCommissionPercent,
    example,
    pricingLabels,
    guide,
    amountText,
    rangeText,
    pricingOptions,
    hasBothPricingModes,
    inputId,
    updateType,
    updateAmount,
    validateAmount,
    load,
    submit,
  }
}
