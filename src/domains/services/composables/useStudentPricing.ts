import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { loadServicePrices, saveServicePrices } from '@/domains/services/api/servicePricingApi'
import type {
  IServicePriceDto,
  IServicePriceUpdateDto,
  ServicePricingTypeTypes,
} from '@/domains/services/models/dtos/servicePricing.dto'
import { ApiError } from '@/shared/api/apiClient'

interface IPriceDraft {
  pricingType: ServicePricingTypeTypes
  amount: string
  error?: string
}

const euro = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})
const pricingLabels = { HOURLY: 'À l’heure', FIXED: 'Au forfait' }

function parseCents(amount: string) {
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(amount.trim())
  if (!match) return null
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null
}

function completed(items: IServicePriceDto[]) {
  const editable = items.filter((item) => item.eligible && item.guides.length)
  return editable.length > 0 && editable.every((item) => item.priceCents !== null)
}

export function useStudentPricing(emit: {
  (event: 'saved'): void
  (event: 'restored', saved: boolean): void
}) {
  const items = ref<IServicePriceDto[]>([])
  const drafts = ref<Record<string, IPriceDraft>>({})
  const status = ref<'loading' | 'ready' | 'error'>('loading')
  const saving = ref(false)
  const message = ref('')
  const success = ref(false)
  const request = new AbortController()
  const { signal } = request

  function guide(item: IServicePriceDto) {
    return item.guides.find((option) => option.pricingType === drafts.value[item.id]?.pricingType)
  }

  function dirty(item: IServicePriceDto) {
    const draft = drafts.value[item.id]
    if (!draft || !item.eligible || !guide(item)) return false
    if (item.priceCents === null) return draft.amount.trim() !== ''
    return draft.pricingType !== item.pricingType || parseCents(draft.amount) !== item.priceCents
  }

  const hasChanges = computed(() => items.value.some(dirty))

  function applyPrices(prices: IServicePriceDto[]) {
    items.value = prices
    const next: Record<string, IPriceDraft> = {}
    for (const item of prices) {
      const initial = item.pricingType ?? item.guides[0]?.pricingType
      if (initial) {
        next[item.id] = {
          pricingType: initial,
          amount: item.priceCents === null ? '' : String(item.priceCents / 100).replace('.', ','),
        }
      }
    }
    drafts.value = next
    emit('restored', completed(prices))
  }

  async function load() {
    status.value = 'loading'
    try {
      const prices = await loadServicePrices(signal)
      if (signal.aborted) return
      applyPrices(prices)
      status.value = 'ready'
    } catch {
      if (!signal.aborted) status.value = 'error'
    }
  }

  function updateType(item: IServicePriceDto, value: string) {
    const option = item.guides.find((row) => row.pricingType === value)
    const draft = drafts.value[item.id]
    if (!option || !draft || option.pricingType === draft.pricingType) return
    draft.pricingType = option.pricingType
    draft.amount =
      option.pricingType === item.pricingType && item.priceCents !== null
        ? String(item.priceCents / 100).replace('.', ',')
        : ''
    draft.error = undefined
    success.value = false
    message.value = ''
  }

  function updateAmount(item: IServicePriceDto, amount: string) {
    const draft = drafts.value[item.id]
    if (!draft) return
    draft.amount = amount
    draft.error = undefined
    success.value = false
    message.value = ''
  }

  function inputId(item: IServicePriceDto) {
    return 'price-' + item.id
  }

  function amountText(cents: number) {
    return euro.format(cents / 100)
  }

  function rangeText(item: IServicePriceDto) {
    const selected = guide(item)
    if (!selected) return
    const range = `${amountText(selected.minCents)} à ${amountText(selected.maxCents)}`
    if (selected.ceilingCents) return `Fourchette pilote Epolia : ${range}.`
    return `Entre ${range}. Tarif conseillé : ${amountText(selected.maxCents)}.`
  }

  function guideText(item: IServicePriceDto) {
    const selected = guide(item)
    if (!selected) return ''
    return [
      `Base de référence : ${amountText(selected.baseCents)}`,
      selected.area,
      selected.qualification,
    ]
      .filter(Boolean)
      .join(' · ')
  }

  async function submit() {
    if (saving.value || !hasChanges.value) return
    const changes: IServicePriceUpdateDto[] = []
    let invalid: IServicePriceDto | undefined
    for (const item of items.value.filter(dirty)) {
      const draft = drafts.value[item.id]
      const bound = guide(item)
      if (!draft || !bound) continue
      const priceCents = parseCents(draft.amount)
      if (priceCents === null || priceCents < bound.minCents || priceCents > bound.maxCents) {
        draft.error = `Saisissez un montant de ${amountText(bound.minCents)} à ${amountText(bound.maxCents)}.`
        invalid ??= item
      } else {
        changes.push({ id: item.id, pricingType: draft.pricingType, priceCents })
      }
    }
    if (invalid) {
      await nextTick()
      document.getElementById(inputId(invalid))?.focus()
      return
    }
    saving.value = true
    message.value = ''
    try {
      const saved = await saveServicePrices(changes, signal)
      if (signal.aborted) return
      applyPrices(saved)
      success.value = true
      if (completed(saved)) emit('saved')
    } catch (error) {
      if (signal.aborted) return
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
      saving.value = false
    }
  }

  onMounted(load)
  onBeforeUnmount(() => request.abort())
  onBeforeRouteLeave(
    () =>
      !saving.value &&
      (!hasChanges.value || window.confirm('Quitter sans enregistrer vos tarifs ?')),
  )

  return {
    items,
    drafts,
    status,
    saving,
    message,
    success,
    hasChanges,
    pricingLabels,
    guide,
    amountText,
    rangeText,
    guideText,
    inputId,
    updateType,
    updateAmount,
    load,
    submit,
  }
}
