<template>
  <AuthLayout
    title="Mes disponibilités"
    :back-to="{ name: 'home' }"
    back-label="Retour à l’accueil"
  >
    <div class="flex flex-col gap-epolia-lg">
      <p class="text-epolia-text-secondary">
        Indiquez les jours et heures où vous pouvez rendre service. Vos créneaux ne sont visibles
        que lorsque votre profil est publié.
      </p>
      <StudentAvailabilityCalendar />
    </div>
  </AuthLayout>
</template>

<script setup lang="ts">
import AuthLayout from '@/domains/auth/components/AuthLayout.vue'
import StudentAvailabilityCalendar from '@/domains/availability/components/StudentAvailabilityCalendar.vue'
</script>
