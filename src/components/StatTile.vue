<script setup lang="ts">
defineProps<{ label: string; value: string; sub?: string; tone?: 'good' | 'bad' | 'neutral' }>()
</script>

<template>
  <div class="card px-4 py-3">
    <div class="label">{{ label }}</div>
    <div class="mt-1 font-serif text-2xl font-semibold">{{ value }}</div>
    <div v-if="sub" class="text-xs" :class="tone === 'bad' ? 'text-fox' : tone === 'good' ? 'text-moss' : 'text-muted'">{{ sub }}</div>
  </div>
</template>
