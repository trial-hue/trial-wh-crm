<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useStore } from '../keys'
import { today } from '../data/store'
import { assessAccount } from '../domain/accountHealth'
import { buildTimeline } from '../domain/timeline'
import { suggestBasket } from '../domain/basket'
import { gbp, titleCase } from '../domain/format'
import Sparkline from '../components/Sparkline.vue'
import StatTile from '../components/StatTile.vue'
import BasketCard from '../components/BasketCard.vue'
import { useBackLink } from '../useBackLink'

const store = useStore()
const route = useRoute()
const s = store.state
const now = today()
const { back, goBack } = useBackLink({ to: '/', label: 'My day' })

const account = computed(() => s.accounts.find((a) => a.id === route.params.id) ?? null)
const health = computed(() => (account.value ? assessAccount(account.value, s.orders, now) : null))
const orders = computed(() => s.orders.filter((o) => o.account_id === account.value?.id))
const lifetime = computed(() => orders.value.reduce((sum, o) => sum + Number(o.total_gbp), 0))
const avgOrder = computed(() => (orders.value.length ? lifetime.value / orders.value.length : 0))
const timeline = computed(() => (account.value ? buildTimeline(account.value, s.orders, s.visits, s.deals) : []))
const lastVisit = computed(() => s.visits.find((v) => v.account_id === account.value?.id) ?? null)
const basket = computed(() => account.value ? suggestBasket({
  specialism: account.value.specialism, size: account.value.size,
  gardnersDiscountPct: lastVisit.value?.fields.gardners_discount_pct ?? null, month: now.getMonth() + 1,
}) : null)
const repName = computed(() => s.reps.find((r) => r.id === account.value?.rep_id)?.name ?? '')
const kindStyle: Record<string, string> = { order: 'bg-forest', visit: 'bg-fox', deal: 'bg-amber-500', follow_up: 'bg-muted' }
</script>

<template>
  <div v-if="account && health" class="p-5 md:p-8 max-w-[1200px] mx-auto space-y-6">
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <RouterLink :to="back.to" class="text-xs text-forest hover:underline" id="back-link" @click.prevent="goBack">← {{ back.label }}</RouterLink>
        <h1 id="account-name" class="font-serif text-2xl md:text-4xl font-semibold mt-1">{{ account.name }}</h1>
        <div class="mt-2 flex flex-wrap gap-1.5 text-xs">
          <span class="chip bg-paper-2">{{ account.area }} · {{ account.postcode }}</span>
          <span class="chip bg-paper-2">{{ titleCase(account.size) }} · {{ account.specialism }}</span>
          <span class="chip" :class="account.status === 'customer' ? 'bg-green-100 text-green-800' : account.status === 'lost' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-900'">{{ titleCase(account.status) }}</span>
          <span v-if="account.is_key_account" class="chip bg-forest text-white">Key account</span>
          <span v-if="account.gardners_tie" class="chip bg-fox-soft text-fox">{{ account.gardners_tie }}</span>
        </div>
        <p class="text-sm text-muted mt-2">Owner {{ account.owner_name }} · Rep {{ repName }}</p>
      </div>
      <div class="flex gap-2 w-full sm:w-auto">
        <RouterLink :to="{ path: '/talking-points', query: { account: account.id } }" class="btn-ghost flex-1 sm:flex-none">Talking points</RouterLink>
        <RouterLink :to="{ path: '/visit', query: { account: account.id } }" class="btn-fox flex-1 sm:flex-none">Log a visit</RouterLink>
      </div>
    </header>

    <div v-if="health.reasons.length" class="flex flex-wrap gap-1.5">
      <span v-for="r in health.reasons" :key="r.kind" class="chip bg-fox-soft text-fox">{{ r.label }}</span>
    </div>

    <section v-if="account.status === 'customer'" class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <StatTile label="Last 8 weeks" :value="gbp(health.last8WeeksGbp)" :sub="`${health.trendPct >= 0 ? '+' : ''}${health.trendPct}% vs previous 8`" :tone="health.trendPct < 0 ? 'bad' : 'good'" />
      <StatTile label="Last order" :value="health.daysSinceLastOrder === null ? '—' : `${health.daysSinceLastOrder} days ago`" :sub="`Usually every ${account.reorder_every_days} days`" />
      <StatTile label="Average order" :value="gbp(avgOrder)" :sub="`${orders.length} orders in 6 months`" />
      <StatTile label="Six-month value" :value="gbp(lifetime)" sub="Shopify wholesale" />
    </section>

    <div class="grid lg:grid-cols-5 gap-6">
      <section class="lg:col-span-3 card p-5">
        <div class="flex items-center justify-between mb-3">
          <h2 class="font-serif text-xl font-semibold">History</h2>
          <Sparkline v-if="account.status === 'customer'" :values="health.weeklyRevenue" :width="140" :height="32" :tone="health.trendPct < -10 ? 'down' : 'flat'" />
        </div>
        <ol class="relative border-l border-line ml-2" id="account-timeline">
          <li v-for="item in timeline" :key="item.id" class="ml-5 pb-4">
            <span class="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full" :class="kindStyle[item.kind]" />
            <div class="text-xs text-muted">{{ new Date(item.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) }}</div>
            <div class="text-sm font-medium">{{ item.title }}</div>
            <div class="text-sm text-muted">{{ item.detail }}</div>
          </li>
          <li v-if="timeline.length === 0" class="ml-5 text-sm text-muted">Nothing logged yet.</li>
        </ol>
      </section>
      <aside class="lg:col-span-2 space-y-6">
        <BasketCard v-if="basket" :basket="basket" :shop-name="account.name" />
        <section v-if="lastVisit" class="card p-4 text-sm">
          <h2 class="font-serif text-lg font-semibold mb-2">From the last visit</h2>
          <dl class="grid grid-cols-2 gap-y-1">
            <dt class="text-muted">Who decides</dt><dd>{{ lastVisit.fields.decision_maker ?? '—' }}</dd>
            <dt class="text-muted">Suppliers</dt><dd>{{ lastVisit.fields.current_suppliers?.join(', ') ?? '—' }}</dd>
            <dt class="text-muted">Gardners discount</dt><dd>{{ lastVisit.fields.gardners_discount_pct ?? '—' }}%</dd>
            <dt class="text-muted">Objection</dt><dd>{{ lastVisit.fields.main_objection ?? '—' }}</dd>
          </dl>
        </section>
      </aside>
    </div>
  </div>
  <div v-else class="p-10 text-muted">Shop not found.</div>
</template>
