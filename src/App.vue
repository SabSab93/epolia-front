<template>
  <BaseLoader
    v-if="route.name !== 'home'"
    :loading="showSessionLoader"
    label="Vérification de la session…"
    :class="showSessionLoader ? 'epolia-screen-padding bg-epolia-page' : 'sr-only'"
  />
  <RouterView v-if="canDisplayRoute" v-slot="{ Component, route: currentRoute }">
    <component
      :is="Component"
      :key="
        currentRoute.name === 'register' || currentRoute.name === 'additional-role'
          ? currentRoute.path + String(currentRoute.query.role ?? '')
          : currentRoute.meta.studentStep ||
              currentRoute.name === 'student-resume' ||
              currentRoute.meta.customerOnly
            ? auth.user?.id
            : undefined
      "
    />
  </RouterView>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useContactReturn } from '@/domains/auth/composables/useContactReturn'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import BaseLoader from '@/shared/components/BaseLoader.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const { contactQuery } = useContactReturn()
const privateRoute = computed(() => route.matched.some(({ meta }) => meta.requiresAuth))
const canDisplayRoute = computed(
  () =>
    !privateRoute.value ||
    (auth.isAuthenticated && (route.name === 'email-verification' || auth.user?.emailVerified)),
)
const showSessionLoader = computed(
  () => auth.isRestoring && !(route.name === 'login' && auth.status === 'unavailable'),
)

void auth.restore()

watch(canDisplayRoute, (allowed) => {
  if (!allowed) {
    void router.replace({
      name: auth.isAuthenticated ? 'email-verification' : 'login',
      query: route.name === 'email-verification' ? contactQuery.value : undefined,
    })
  }
})
</script>
