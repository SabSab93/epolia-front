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
      :to="{ name: 'student-services', query: route.query }"
      class="flex min-h-12 items-center text-epolia-primary underline"
    >
      Retour à mes prestations
    </RouterLink>
  </div>
  <form v-else class="flex min-w-0 flex-col gap-epolia-md" @submit.prevent="submit">
    <section
      v-for="item in items"
      :key="item.id"
      :aria-labelledby="'title-' + item.id"
      class="flex flex-col gap-epolia-sm rounded-epolia border border-epolia-border bg-epolia-surface p-epolia-md"
    >
      <p class="text-epolia-body-small text-epolia-text-secondary">{{ item.domainLabel }}</p>
      <BaseTitle :id="'title-' + item.id" level="h2">{{ item.label }}</BaseTitle>
      <p v-if="!item.eligible" class="text-epolia-body-small">
        Cette prestation n’est plus disponible pour vos études.
      </p>
      <p v-else-if="!item.guides.length" class="text-epolia-body-small">
        Le tarif de référence reste à compléter par Epolia.
      </p>
      <template v-else-if="drafts[item.id]">
        <BaseSelect
          v-if="item.guides.length > 1 || !guide(item)"
          :model-value="drafts[item.id]?.pricingType ?? ''"
          :label="'Type de tarif — ' + item.label"
          :options="
            item.guides.map(({ pricingType }) => ({
              value: pricingType,
              label: pricingLabels[pricingType],
            }))
          "
          :disabled="saving"
          required
          @update:model-value="updateType(item, $event)"
        />
        <BaseInput
          v-if="guide(item)"
          :id="inputId(item)"
          :model-value="drafts[item.id]?.amount ?? ''"
          :label="pricingLabels[drafts[item.id]!.pricingType] + ' (€) — ' + item.label"
          :help="rangeText(item)"
          :error="drafts[item.id]?.error"
          :disabled="saving"
          :clearable="false"
          inputmode="decimal"
          @update:model-value="updateAmount(item, $event)"
        />
        <template v-if="guide(item)">
          <p
            v-if="!guide(item)?.ceilingCents"
            class="text-epolia-body-small text-epolia-text-secondary"
          >
            {{ guideText(item) }}
          </p>
          <details
            v-if="guide(item)?.ceilingCents || guide(item)?.details"
            class="text-epolia-body-small"
          >
            <summary class="flex min-h-12 cursor-pointer items-center underline">
              Détail du repère
            </summary>
            <p v-if="guide(item)?.ceilingCents">{{ guideText(item) }}</p>
            <p v-if="guide(item)?.details">{{ guide(item)?.details }}</p>
          </details>
        </template>
      </template>
      <p
        v-if="item.priceCents !== null && item.pricingType"
        class="text-epolia-body-small text-epolia-text-secondary"
      >
        Tarif enregistré · {{ amountText(item.priceCents) }}
        {{ pricingLabels[item.pricingType].toLowerCase() }}
      </p>
    </section>
    <BaseAlert v-if="message" variant="error" announcement="assertive" :message="message" />
    <BaseAlert
      v-if="success"
      variant="success"
      announcement="polite"
      message="Vos tarifs ont été enregistrés."
    />
    <BaseButton
      v-if="items.some((item) => item.eligible && item.guides.length)"
      type="submit"
      label="Enregistrer mes tarifs"
      :loading="saving"
      :disabled="!hasChanges"
    />
  </form>
</template>

<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router'
import { useStudentPricing } from '@/domains/services/composables/useStudentPricing'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseInput from '@/shared/components/BaseInput.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseSelect from '@/shared/components/BaseSelect.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const emit = defineEmits<{ saved: []; restored: [saved: boolean] }>()
const route = useRoute()
const {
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
} = useStudentPricing(emit)
</script>
