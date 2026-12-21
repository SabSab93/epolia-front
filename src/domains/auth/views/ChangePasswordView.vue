<template>
  <main
    ref="content"
    tabindex="-1"
    aria-labelledby="password-title"
    class="epolia-screen-padding min-h-dvh bg-epolia-page text-epolia-text outline-none [--epolia-screen-block:var(--spacing-epolia-sm)]"
  >
    <div class="mx-auto flex max-w-md flex-col gap-epolia-md">
      <BaseButton
        label="Retour à mon compte"
        variant="tertiary"
        class="size-12 self-start p-0 [&>span]:sr-only"
        :disabled="submitting"
        @click="returnToAccount"
      >
        <template #icon-left><img :src="backIcon" alt="" /></template>
      </BaseButton>
      <div
        class="grid size-16 place-items-center rounded-full bg-epolia-secondary-active text-epolia-primary"
      >
        <BaseIcon :icon="LockIcon" class="size-8" />
      </div>
      <header class="flex flex-col gap-epolia-xs">
        <BaseTitle id="password-title" level="h1" class="text-balance"
          >Modifier mon mot de passe</BaseTitle
        >
        <p v-if="auth.hasBothProfiles" class="text-epolia-body-small text-epolia-text-secondary">
          Ce mot de passe sert pour vos deux profils.
        </p>
        <BaseAlert :message="formError" variant="error" announcement="assertive" />
      </header>
      <form
        class="flex flex-col gap-epolia-md"
        novalidate
        :aria-busy="submitting"
        @submit.prevent="submitForm"
      >
        <BaseInput
          v-model="currentPassword"
          name="currentPassword"
          label="Mot de passe actuel"
          type="password"
          autocomplete="current-password"
          required
          :clearable="false"
          :disabled="submitting"
          :error="currentError"
          @update:model-value="currentError = ''"
        />
        <BaseInput
          v-model="newPassword"
          name="newPassword"
          label="Nouveau mot de passe"
          type="password"
          autocomplete="new-password"
          required
          :clearable="false"
          :disabled="submitting"
          :help="newError ? undefined : passwordHelp"
          :error="newError"
          @update:model-value="newError = ''"
        />
        <p class="text-epolia-body-small text-epolia-text-secondary">
          Vos autres sessions seront fermées.
        </p>
        <BaseButton label="Enregistrer" type="submit" :loading="submitting" />
      </form>
    </div>
  </main>
</template>

<script setup lang="ts">
import { nextTick, onMounted, useTemplateRef } from 'vue'
import LockIcon from '~icons/material-symbols/lock-outline'
import backIcon from '@/assets/svg/back.svg'
import { useChangePassword } from '@/domains/auth/composables/useChangePassword'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseInput from '@/shared/components/BaseInput.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const content = useTemplateRef('content')
const {
  auth,
  currentPassword,
  newPassword,
  passwordHelp,
  currentError,
  newError,
  formError,
  submitting,
  returnToAccount,
  submit,
} = useChangePassword()

onMounted(() => content.value?.focus())

async function submitForm() {
  await submit()
  await nextTick()
  if (formError.value) {
    content.value?.querySelector('[role="alert"]')?.scrollIntoView?.({ block: 'nearest' })
    return
  }
  const fields = content.value?.querySelectorAll('input') ?? []
  Array.from(fields)
    .find((field) => field.getAttribute('aria-invalid') === 'true')
    ?.focus()
}
</script>
