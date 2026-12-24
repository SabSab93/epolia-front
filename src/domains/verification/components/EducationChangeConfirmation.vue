<template>
  <main
    class="epolia-screen-padding min-h-dvh bg-epolia-page text-epolia-text [--epolia-screen-block:0px]"
  >
    <StudentProfileHeader back-label="Retour" :disabled="submitting" @back="$emit('edit')" />
    <div class="mx-auto flex max-w-md flex-col gap-epolia-lg py-epolia-md">
      <BaseTitle ref="heading" level="h1" tabindex="-1" class="outline-none"
        >Avant l’envoi</BaseTitle
      >
      <BaseCard class="wrap-anywhere">
        <p class="font-semibold">{{ proposal.title }}</p>
        <p v-if="proposal.school" class="text-epolia-body-small text-epolia-text-secondary">
          {{ proposal.school }}
        </p>
        <div
          class="mt-epolia-2xs flex items-center gap-epolia-sm border-t border-epolia-border pt-epolia-sm text-epolia-body-small"
        >
          <BaseIcon :icon="IconDocument" class="shrink-0 text-epolia-primary" />
          <div class="grid min-w-0 gap-epolia-2xs">
            <p class="font-semibold wrap-anywhere">{{ filename }}</p>
            <p class="text-epolia-text-secondary">
              Du {{ format(validFrom) }} au {{ format(validUntil) }}
            </p>
          </div>
        </div>
      </BaseCard>
      <BaseCard v-if="proposal.services.length"
        ><EducationServices preview :services="proposal.services"
      /></BaseCard>
      <BaseAlert
        variant="warning"
        message="Après l’envoi, votre profil sera masqué. Les nouvelles demandes seront suspendues. Vos missions en cours continuent."
      />
      <slot />
      <div class="grid gap-epolia-xs">
        <BaseButton
          label="Envoyer le justificatif"
          :disabled="scannerBlocked"
          :loading="submitting"
          @click="$emit('submit')"
        />
        <BaseButton
          label="Modifier ma demande"
          variant="tertiary"
          :disabled="submitting"
          @click="$emit('edit')"
        />
      </div>
    </div>
  </main>
</template>
<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'
import IconDocument from '~icons/material-symbols/description-outline'
import StudentProfileHeader from '@/domains/profile/components/StudentProfileHeader.vue'
import EducationServices from '@/domains/studies/components/EducationServices.vue'
import type { IEducationChangeDto } from '@/domains/studies/models/dtos/education.dto'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'
defineProps<{
  proposal: IEducationChangeDto
  filename: string
  validFrom: string
  validUntil: string
  submitting: boolean
  scannerBlocked: boolean
}>()
defineEmits<{ edit: []; submit: [] }>()
const heading = useTemplateRef<InstanceType<typeof BaseTitle>>('heading')
const dates = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeZone: 'UTC' })
function format(date: string) {
  return dates.format(new Date(date))
}
onMounted(() => heading.value?.$el.focus())
</script>
