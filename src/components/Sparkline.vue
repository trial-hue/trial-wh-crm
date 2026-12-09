<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{ values: number[]; width?: number; height?: number; tone?: 'up' | 'down' | 'flat' }>(), {
  width: 96, height: 28, tone: 'flat',
})

const path = computed(() => {
  const max = Math.max(...props.values, 1)
  const step = props.width / Math.max(props.values.length - 1, 1)
  return props.values
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${(i * step).toFixed(1)},${(props.height - 2 - (v / max) * (props.height - 4)).toFixed(1)}`)
    .join(' ')
})
const colour = computed(() => (props.tone === 'down' ? '#c2410c' : props.tone === 'up' ? '#4d7c3a' : '#6f6a5f'))
</script>

<template>
  <svg :width="width" :height="height" :viewBox="`0 0 ${width} ${height}`" aria-hidden="true">
    <path :d="path" fill="none" :stroke="colour" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" />
  </svg>
</template>
