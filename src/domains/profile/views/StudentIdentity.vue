<template>
  <p class="text-epolia-body text-epolia-text-secondary">
    Ces informations rassurent les particuliers.
  </p>
  <BaseLoader
    v-if="status === 'loading'"
    loading
    show-label
    label="Chargement de votre présentation…"
  />
  <div v-else-if="status === 'error'" class="flex flex-col gap-epolia-md">
    <BaseAlert
      variant="error"
      announcement="assertive"
      message="Impossible de charger votre présentation."
    />
    <BaseButton label="Réessayer" variant="secondary" @click="load" />
  </div>
  <form v-else class="flex min-w-0 flex-col gap-epolia-md" @submit.prevent="save">
    <div class="flex flex-col gap-epolia-xs">
      <BaseInput
        v-model="description"
        type="textarea"
        label="Présentez-vous en quelques mots"
        help="Visible sur votre profil"
        :maxlength="studentPresentationMaxLength"
        show-character-count
        :disabled="saving"
      />
      <BaseAlert
        message="Citez votre formation et votre façon de travailler : c’est ce qui rassure le plus les clients."
      />
    </div>
    <fieldset :disabled="saving" class="flex min-w-0 flex-col gap-epolia-md">
      <BaseSearch
        :id="cityId"
        v-model="cityQuery"
        v-model:open="cityOpen"
        label="Ville"
        placeholder="38000 Grenoble"
        results-label="Ville"
        :selected="city"
        :has-options="cities.length > 0"
        :message="cityError || cityMessage"
        :message-type="cityError ? 'error' : 'info'"
        :maxlength="100"
        @reach-end="showMoreCities"
      >
        <BaseSearchOption
          v-for="item in cities"
          :key="item"
          :value="item"
          :label="item"
          @select="chooseCity(item)"
        />
      </BaseSearch>
      <BaseChoiceButtons
        v-model="radiusChoice"
        class="[&>div]:gap-epolia-2xs [&_label>span]:px-epolia-2xs"
        legend="Jusqu’où pouvez-vous vous déplacer ?"
        :options="radiusOptions"
      />
      <BaseInput
        v-if="radiusChoice === 'other'"
        :id="radiusId"
        v-model="customRadius"
        inputmode="numeric"
        label="Autre distance (en km)"
        :error="radiusError"
      />
    </fieldset>
    <BaseAlert
      ref="feedback"
      tabindex="-1"
      :message="error"
      variant="error"
      announcement="assertive"
    />
    <BaseButton
      type="submit"
      :label="profileEdit ? 'Enregistrer' : 'Continuer'"
      :loading="saving"
      :disabled="writing"
    />
  </form>
</template>

<script setup lang="ts">
import { useTemplateRef, watch } from 'vue'
import { useStudentIdentity } from '@/domains/profile/composables/useStudentIdentity'
import { studentPresentationMaxLength } from '@/domains/profile/models/dtos/studentPresentation.dto'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseChoiceButtons from '@/shared/components/BaseChoiceButtons.vue'
import BaseInput from '@/shared/components/BaseInput.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseSearch from '@/shared/components/BaseSearch.vue'
import BaseSearchOption from '@/shared/components/BaseSearchOption.vue'

defineProps<{ profileEdit?: boolean }>()
const emit = defineEmits<{
  saved: [recordId: undefined, complete: boolean]
  restored: [saved: boolean]
}>()
const {
  status,
  description,
  saving,
  writing,
  error,
  load,
  save,
  cityId,
  cityQuery,
  cityOpen,
  city,
  cities,
  cityMessage,
  cityError,
  chooseCity,
  showMoreCities,
  radiusId,
  radiusChoice,
  radiusOptions,
  customRadius,
  radiusError,
} = useStudentIdentity(emit)

const feedback = useTemplateRef<InstanceType<typeof BaseAlert>>('feedback')
watch(
  error,
  (message) => {
    if (message) feedback.value?.$el.focus()
  },
  { flush: 'post' },
)
</script>
