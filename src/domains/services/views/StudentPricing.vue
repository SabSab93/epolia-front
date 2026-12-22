<template>
  <BaseLoader v-if="status === 'loading'" loading show-label label="Chargement de vos tarifs…" />
  <div v-else-if="status === 'error'" class="flex flex-col gap-epolia-md">
    <BaseAlert
      variant="error"
      announcement="assertive"
      message="Impossible de charger vos tarifs."
    />
    <BaseButton label="Réessayer" variant="secondary" @click="load" />
  </div>
  <div v-else-if="!items.length" class="flex flex-col gap-epolia-sm">
    <p>Enregistrez d’abord les prestations que vous souhaitez proposer.</p>
    <RouterLink
      :to="
        profileEdit
          ? {
              name: 'student-edit-services',
              query: { from: route.query.from, returnTo: 'pricing' },
            }
          : { name: 'student-services', query: route.query }
      "
      class="flex min-h-12 items-center text-epolia-primary underline"
    >
      {{ profileEdit ? 'Compétences et services' : 'Retour à mes prestations' }}
    </RouterLink>
  </div>
  <div v-else class="flex min-w-0 flex-col gap-epolia-md">
    <!-- The availability calendar has its own forms, and a form cannot hold
         another one: the price form ends before it and Continuer points to it. -->
    <form
      :id="pricingFormId"
      class="flex min-w-0 flex-col gap-epolia-md"
      @submit.prevent="submit('final')"
    >
      <p v-if="!profileEdit" class="text-epolia-body-small text-epolia-text-secondary">
        Fixez le prix de chaque prestation, à l’heure ou au forfait, et indiquez quand vous êtes
        disponible, autour de vos cours.
      </p>
      <BaseCard role="region" aria-labelledby="pricing-list-title">
        <template #header>
          <BaseTitle id="pricing-list-title">Votre tarif par prestation</BaseTitle>
        </template>
        <ul class="divide-y divide-epolia-border">
          <li
            v-for="item in items"
            :key="item.id"
            class="flex min-w-0 flex-col gap-epolia-xs py-epolia-sm first:pt-0 last:pb-0"
          >
            <p class="text-epolia-body-small wrap-anywhere">
              {{ item.label }}
            </p>
            <p v-if="!item.eligible" class="text-epolia-body-small text-epolia-text-secondary">
              Cette prestation n’est plus disponible pour vos études.
            </p>
            <p
              v-else-if="!item.guides.length"
              class="text-epolia-body-small text-epolia-text-secondary"
            >
              Aucun tarif ne peut être défini pour cette prestation pour le moment.
            </p>
            <template v-else-if="drafts[item.id]">
              <div class="pricing-row grid items-start gap-epolia-xs">
                <BaseInput
                  :id="inputId(item)"
                  :model-value="drafts[item.id]!.amount"
                  :aria-label="'Montant en euros — ' + item.label"
                  :aria-describedby="inputId(item) + '-hint'"
                  :aria-invalid="drafts[item.id]!.error ? true : undefined"
                  :disabled="lockInputs || !guide(item)"
                  :clearable="false"
                  variant="amount"
                  @update:model-value="updateAmount(item, $event)"
                  @blur="validateAmount(item)"
                />
                <BaseToggleChoice
                  v-if="hasBothPricingModes(item)"
                  :model-value="guide(item) ? drafts[item.id]!.pricingType : undefined"
                  :label="'Type de tarif — ' + item.label"
                  :options="pricingOptions(item)"
                  :disabled="lockInputs"
                  @update:model-value="updateType(item, $event)"
                />
                <BaseChoiceButtons
                  v-else
                  :model-value="guide(item) ? drafts[item.id]!.pricingType : undefined"
                  :legend="'Type de tarif — ' + item.label"
                  :options="pricingOptions(item)"
                  :disabled="lockInputs"
                  :aria-describedby="item.guides.length === 1 ? inputId(item) + '-mode' : undefined"
                  class="[&>legend]:sr-only"
                  @update:model-value="updateType(item, $event)"
                />
              </div>
              <p
                :id="inputId(item) + '-hint'"
                role="status"
                aria-atomic="true"
                class="text-epolia-body-small"
                :class="drafts[item.id]!.error ? 'text-epolia-error' : 'text-epolia-text-secondary'"
              >
                <strong
                  v-if="item.guides.length === 1"
                  :id="inputId(item) + '-mode'"
                  class="font-semibold text-epolia-text"
                >
                  {{ pricingLabels[item.guides[0]!.pricingType] }} uniquement.
                </strong>
                {{ drafts[item.id]!.error || rangeText(item) || 'Choisissez un type de tarif.' }}
              </p>
            </template>
            <p
              v-if="
                item.priceCents !== null && item.pricingType && (!item.eligible || !guide(item))
              "
              class="text-epolia-body-small text-epolia-text-secondary"
            >
              Tarif enregistré · {{ amountText(item.priceCents) }}
              {{ pricingLabels[item.pricingType].toLowerCase() }}
            </p>
          </li>
        </ul>
        <section
          v-if="example"
          aria-labelledby="pricing-example-title"
          class="mt-epolia-xs grid gap-epolia-xs text-epolia-body-small"
        >
          <div class="flex flex-wrap items-center gap-x-epolia-xs gap-y-epolia-2xs">
            <p id="pricing-example-title" class="min-w-0 flex-1 basis-28">
              Exemple {{ example.label }}
            </p>
            <BaseTag variant="warning" :label="`Taux de ${exampleCommissionPercent} % à valider`" />
          </div>
          <dl class="grid gap-epolia-2xs">
            <div class="flex justify-between gap-epolia-xs text-epolia-text-secondary">
              <dt>Prix affiché au client</dt>
              <dd class="shrink-0 text-end tabular-nums">{{ example.price }}</dd>
            </div>
            <div class="flex justify-between gap-epolia-xs text-epolia-text-secondary">
              <dt>Commission Epolia ({{ exampleCommissionPercent }} %)</dt>
              <dd class="shrink-0 text-end tabular-nums">{{ example.commission }}</dd>
            </div>
            <div class="flex justify-between gap-epolia-xs font-semibold">
              <dt>Vous recevez</dt>
              <dd class="shrink-0 text-end tabular-nums">{{ example.estimatedPayout }}</dd>
            </div>
          </dl>
        </section>
      </BaseCard>
    </form>
    <BaseCard v-if="!profileEdit" role="region" aria-labelledby="availability-title">
      <template #header>
        <BaseTitle id="availability-title">Vos disponibilités</BaseTitle>
      </template>
      <p v-if="!availabilityError" class="text-epolia-body-small text-epolia-text-secondary">
        {{ availabilityHint }}
      </p>
      <BaseAlert
        v-else
        ref="slotAlert"
        tabindex="-1"
        variant="error"
        announcement="assertive"
        :message="availabilityError"
      />
      <StudentAvailabilityCalendar ref="calendar" @changed="availabilityError = ''" />
    </BaseCard>
    <BaseAlert v-if="message" variant="error" announcement="assertive" :message="message" />
    <BaseAlert
      v-if="!managed"
      variant="success"
      announcement="polite"
      :class="{ 'sr-only': !savedMode }"
      :message="
        savedMode === 'final'
          ? 'Vos tarifs ont été enregistrés.'
          : savedMode === 'draft'
            ? 'Brouillon enregistré. Vous pourrez reprendre plus tard.'
            : ''
      "
    />
    <div v-if="editableItems.length" class="grid gap-epolia-xs">
      <BaseButton
        type="submit"
        :form="pricingFormId"
        :label="profileEdit ? 'Enregistrer' : 'Continuer'"
        :loading="savingMode === 'final' || checkingSlots"
        :disabled="saving || checkingSlots || !canSavePrices"
      />
      <BaseButton
        v-if="!managed"
        variant="secondary"
        label="Enregistrer et finir plus tard"
        :loading="savingMode === 'draft'"
        :disabled="saving || !canSaveDraft"
        @click="submit('draft')"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useId, useTemplateRef } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { loadFilledWeeks } from '@/domains/availability/api/studentAvailabilitiesApi'
import {
  addDays,
  countedWeeks,
  dayLabel,
  startOfWeek,
} from '@/domains/availability/availabilityDates'
import StudentAvailabilityCalendar from '@/domains/availability/components/StudentAvailabilityCalendar.vue'
import { useStudentPricing } from '@/domains/services/composables/useStudentPricing'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseChoiceButtons from '@/shared/components/BaseChoiceButtons.vue'
import BaseInput from '@/shared/components/BaseInput.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseTag from '@/shared/components/BaseTag.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'
import BaseToggleChoice from '@/shared/components/BaseToggleChoice.vue'

const props = defineProps<{ profileEdit?: boolean }>()
const emit = defineEmits<{ saved: []; restored: [saved: boolean] }>()
const route = useRoute()
const pricingFormId = useId()
function slotInstruction() {
  const lastDay = addDays(startOfWeek(new Date()), countedWeeks * 7 - 1)
  return `Ajoutez au moins un créneau d’ici le ${dayLabel(lastDay)}.`
}
const availabilityHint = slotInstruction()
const availabilityError = ref('')
const slotAlert = useTemplateRef<InstanceType<typeof BaseAlert>>('slotAlert')
const calendar = useTemplateRef<InstanceType<typeof StudentAvailabilityCalendar>>('calendar')
const checkingSlots = ref(false)
const request = new globalThis.AbortController()
onBeforeUnmount(() => request.abort())

async function hasUpcomingSlot() {
  return (await loadFilledWeeks(request.signal)) > 0
}

function onPricing(event: 'saved' | 'restored', saved = false) {
  if (props.profileEdit) {
    if (event === 'saved') emit('saved')
    else emit('restored', saved)
    return
  }
  if (event === 'saved') void continueWithSlots()
  else if (!saved) emit('restored', false)
  else
    void hasUpcomingSlot().then(
      (slot) => !request.signal.aborted && emit('restored', slot),
      () => !request.signal.aborted && emit('restored', false),
    )
}

async function continueWithSlots() {
  if (checkingSlots.value) return
  checkingSlots.value = true
  availabilityError.value = ''
  try {
    if (!(await calendar.value?.confirmSaves()) || request.signal.aborted) return
    const slot = await hasUpcomingSlot()
    if (request.signal.aborted) return
    if (slot) {
      emit('saved')
      return
    }
    availabilityError.value = slotInstruction()
    emit('restored', false)
  } catch {
    if (request.signal.aborted) return
    availabilityError.value = 'Impossible de vérifier vos disponibilités. Réessayez.'
  } finally {
    checkingSlots.value = false
  }
  await nextTick()
  slotAlert.value?.$el.focus()
}
const {
  managed,
  lockInputs,
  items,
  drafts,
  status,
  saving,
  savingMode,
  message,
  savedMode,
  editableItems,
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
} = useStudentPricing(onPricing, props.profileEdit)
</script>

<style scoped>
.pricing-row {
  grid-template-columns: minmax(0, 6.5rem) minmax(0, 1fr);
}
</style>
