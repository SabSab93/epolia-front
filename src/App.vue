<template>
  <BaseLoader
    v-if="route.name !== 'home'"
    :loading="showSessionLoader"
    label="Vérification de la session…"
    :class="showSessionLoader ? 'epolia-screen-padding bg-epolia-page' : 'sr-only'"
  />
  <RouterView v-if="!redirect" v-slot="{ Component, route: currentRoute }">
    <component
      :is="Component"
      :key="
        currentRoute.name === 'register' || currentRoute.name === 'additional-role'
          ? currentRoute.path + String(currentRoute.query.role ?? '')
          : currentRoute.meta.studentOnly || currentRoute.meta.customerOnly
            ? auth.user?.id
            : undefined
      "
    />
  </RouterView>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { privateRedirect } from '@/router/privateRoute'
import { useContactReturn } from '@/domains/auth/composables/useContactReturn'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import BaseLoader from '@/shared/components/BaseLoader.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const { contactQuery } = useContactReturn()
const redirect = computed(() => privateRedirect(route.name, route.meta, auth.user))
const showSessionLoader = computed(
  () => auth.isRestoring && !(route.name === 'login' && auth.status === 'unavailable'),
)

void auth.restore()

watch(redirect, (name) => {
  if (name) {
    void router.replace({
      name,
      query:
        route.name === 'email-verification' ||
        (route.name === 'customer-conversation' && auth.status === 'expired')
          ? contactQuery.value
          : undefined,
    })
  }
})
</script>
