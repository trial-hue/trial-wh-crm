<script setup lang="ts">
import { gbp } from '../domain/format'
import type { Basket } from '../domain/basket'

defineProps<{ basket: Basket; shopName: string }>()
</script>

<template>
  <div class="card p-5" id="basket-card">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div class="label">Suggested trial order</div>
        <h3 class="font-serif text-xl font-semibold mt-0.5">{{ shopName }}</h3>
      </div>
      <div class="rounded-xl bg-green-50 border border-green-200 px-3 py-2 text-right">
        <div class="text-[11px] uppercase tracking-wider text-green-800 font-semibold">Extra margin vs Gardners</div>
        <div class="font-serif text-2xl font-semibold text-green-900" id="basket-extra-margin">{{ gbp(basket.extraMarginGbp) }}</div>
      </div>
    </div>
    <table class="w-full text-sm mt-4">
      <thead class="text-left text-xs text-muted uppercase tracking-wider"><tr><th class="py-1">Category</th><th class="text-right">Books</th><th class="text-right">RRP</th></tr></thead>
      <tbody class="divide-y divide-line">
        <tr v-for="l in basket.lines" :key="l.category">
          <td class="py-2"><div class="font-medium">{{ l.category }}</div><div class="text-xs text-muted">{{ l.example }}</div></td>
          <td class="text-right tabular-nums">{{ l.units }}</td>
          <td class="text-right tabular-nums">{{ gbp(l.units * l.avgRrp) }}</td>
        </tr>
      </tbody>
      <tfoot class="border-t border-line font-medium">
        <tr><td class="py-2">Total</td><td class="text-right">{{ basket.totalUnits }}</td><td class="text-right">{{ gbp(basket.rrpGbp) }}</td></tr>
      </tfoot>
    </table>
    <div class="mt-3 grid grid-cols-2 gap-2 text-sm">
      <div class="rounded-lg bg-paper p-2"><div class="text-xs text-muted">They pay us (50% off)</div><div class="font-semibold">{{ gbp(basket.ourCostGbp) }}</div></div>
      <div class="rounded-lg bg-paper p-2"><div class="text-xs text-muted">Same books at Gardners ({{ basket.gardnersDiscountPct }}% off)</div><div class="font-semibold">{{ gbp(basket.theirCostGbp) }}</div></div>
    </div>
    <p v-if="basket.assumedDiscount" class="text-xs text-muted mt-2">Gardners discount not captured yet, so we've assumed 40%.</p>
  </div>
</template>
