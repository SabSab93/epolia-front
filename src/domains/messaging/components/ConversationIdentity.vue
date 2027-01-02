<template>
  <div
    class="flex min-w-0 flex-1 items-center"
    :class="heading ? 'gap-epolia-xs' : 'gap-epolia-sm'"
  >
    <BaseAvatar
      alt=""
      :initials="initial"
      :src="name ? photoSrc : undefined"
      :class="{ 'size-10': heading }"
    />
    <BaseTitle v-if="heading" level="h1" class="min-w-0 text-epolia-title-sm! wrap-anywhere">{{
      name || fallback
    }}</BaseTitle>
    <div v-else class="grid min-w-0 flex-1 grid-cols-1 gap-epolia-2xs">
      <div class="flex flex-wrap items-center justify-between gap-x-epolia-xs">
        <bdi class="min-w-0 flex-1 basis-16 text-epolia-body font-semibold wrap-anywhere">{{
          name || fallback
        }}</bdi>
        <slot name="trailing" />
      </div>
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import BaseAvatar from '@/shared/components/BaseAvatar.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const props = withDefaults(
  defineProps<{
    firstName: string | null
    heading?: boolean
    fallback?: string
    photoSrc?: string
  }>(),
  { heading: false, fallback: 'Conversation', photoSrc: undefined },
)

const name = computed(() => props.firstName?.trim())
const initial = computed(() => {
  if (!name.value) return
  const first = new Intl.Segmenter('fr').segment(name.value).containing(0)
  return first?.segment.toUpperCase()
})
</script>
