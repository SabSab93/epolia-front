<template>
  <BaseCard class="@container">
    <template #header>
      <div
        class="flex flex-col items-start gap-epolia-sm @min-[14rem]:flex-row @min-[14rem]:items-center"
      >
        <BaseAvatar alt="" :initials="initials" />
        <div class="min-w-0 max-w-full">
          <BaseTitle level="h2" class="text-epolia-title-sm!">
            {{ identity.firstName }} {{ identity.lastNameInitial }}.
          </BaseTitle>
          <p class="text-epolia-body-small text-pretty text-epolia-text-secondary">
            {{ identity.city }} · Se déplace jusqu’à {{ identity.travelRadiusKm }}&nbsp;km
          </p>
        </div>
      </div>
    </template>
    <PublicServiceList :services="student.services" />
  </BaseCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import PublicServiceList from '@/domains/profile/components/PublicServiceList.vue'
import type { IStudentResultDto } from '@/domains/profile/models/dtos/studentDirectory.dto'
import BaseAvatar from '@/shared/components/BaseAvatar.vue'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const { student } = defineProps<{ student: IStudentResultDto }>()
const identity = computed(() => student.publicIdentity)
const initials = computed(() =>
  (Array.from(identity.value.firstName)[0] + identity.value.lastNameInitial).toUpperCase(),
)
</script>
