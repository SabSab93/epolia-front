<template>
  <p
    class="text-center text-epolia-body-small text-epolia-text-secondary select-text wrap-anywhere"
  >
    Version {{ appVersion }}
  </p>
</template>

<script setup lang="ts">
const appVersion = import.meta.env.APP_VERSION
</script>
