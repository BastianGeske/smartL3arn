<script setup lang="ts">
defineProps<{ deckName: string }>()
</script>

<template>
  <p class="smart-card-meta">{{ deckName }}</p>
</template>
