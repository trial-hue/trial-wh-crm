<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useApi, useStore } from '../keys'
import { today } from '../data/store'
import { TENANT_ID } from '../data/supabaseSource'
import { repPerformance } from '../domain/teamStats'
import { salesMetrics } from '../domain/salesMetrics'
import { topReasons, winRate } from '../domain/winLoss'
import { gbp, titleCase } from '../domain/format'
import { missedSearches } from '../domain/missedSearches'
import type { InsightsResponse } from '../data/apiClient'
import type { Lead, Order } from '../domain/types'
import Sparkline from '../components/Sparkline.vue'
import StatTile from '../components/StatTile.vue'

const store = useStore()
const router = useRouter()
const api = useApi()
const s = store.state
const now = today()
const orderWallUrl = import.meta.env.VITE_ORDER_WALL_URL || 'https://trial-wh-wall.vercel.app'

const rows = computed(() => repPerformance(s.reps, s.accounts, s.orders, s.deals, s.outcomes, now))
const allHealth = computed(() => rows.value.flatMap((r) => r.health))
const totalLast8 = computed(() => rows.value.reduce((sum, r) => sum + r.last8WeeksGbp, 0))
const totalPrior8 = computed(() => rows.value.reduce((sum, r) => sum + r.prior8WeeksGbp, 0))
const teamTrend = computed(() => (totalPrior8.value > 0 ? Math.round(((totalLast8.value - totalPrior8.value) / totalPrior8.value) * 100) : 0))
const keyAccounts = computed(() => allHealth.value.filter((h) => h.account.is_key_account).sort((a, b) => a.trendPct - b.trendPct))
const flagged = computed(() => allHealth.value.filter((h) => h.reasons.some((r) => r.kind === 'trending_down' || r.kind === 'reorder_due')))
const wins = computed(() => topReasons(s.outcomes, 'won'))
const losses = computed(() => topReasons(s.outcomes, 'lost'))
const teamWinRate = computed(() => winRate(s.outcomes))
const repName = (id: string | null) => s.reps.find((r) => r.id === id)?.name ?? '—'
const unassigned = computed(() => s.leads.filter((l) => l.status === 'new' && l.fit === 'Likely').slice(0, 10))
const recentOrders = computed(() => [...s.orders].sort((a, b) => b.placed_at.localeCompare(a.placed_at)).slice(0, 8))
const accountName = (id: string) => s.accounts.find((a) => a.id === id)?.name ?? id
const recentVisits = computed(() => s.visits.slice(0, 5))
const missed = computed(() => missedSearches(s.searches, now))
const missedMax = computed(() => missed.value[0]?.count ?? 1)

const metrics = computed(() => salesMetrics(s.orders, now))
const revenueWindow = ref<7 | 30 | 90>(30)
const windowRevenue = computed(() => revenueWindow.value === 7 ? metrics.value.revenue7 : revenueWindow.value === 30 ? metrics.value.revenue30 : metrics.value.revenue90)
const salesByArea = computed(() => {
  const totals = new Map<string, number>()
  for (const h of allHealth.value) totals.set(h.account.area, (totals.get(h.account.area) ?? 0) + h.last8WeeksGbp)
  const list = [...totals.entries()].map(([area, gbpTotal]) => ({ area, gbpTotal })).sort((a, b) => b.gbpTotal - a.gbpTotal)
  const max = list[0]?.gbpTotal ?? 1
  return list.map((x) => ({ ...x, share: Math.round((x.gbpTotal / max) * 100) }))
})
const insights = ref<InsightsResponse | null>(null)
const insightsLoading = ref(false)
async function loadInsights(): Promise<void> {
  insightsLoading.value = true
  try {
    insights.value = await api.insights({
      team_trend_pct: teamTrend.value,
      reps: rows.value.map((r) => ({ name: r.rep.name, territory: r.rep.territory, revenue_8w: r.last8WeeksGbp, trend_pct: r.trendPct, falling_accounts: r.fallingAccounts, win_rate: r.winRate, open_pipeline: r.openPipelineGbp })),
      flagged_accounts: flagged.value.map((h) => ({ name: h.account.name, rep: repName(h.account.rep_id), reasons: h.reasons.map((x) => x.label), gardners_tie: h.account.gardners_tie })),
      top_win_reasons: wins.value.slice(0, 4),
      top_loss_reasons: losses.value.slice(0, 4),
      unworked_likely_leads: s.leads.filter((l) => l.status === 'new' && l.fit === 'Likely').length,
    })
  } catch {
    insights.value = null
  } finally {
    insightsLoading.value = false
  }
}

const assignTo = ref<Record<string, string>>({})
async function assign(lead: Lead): Promise<void> {
  const repId = assignTo.value[lead.id]
  if (repId) await store.assignLead(lead, repId, 'assigned')
}

const simulating = ref(false)
const flash = ref<string | null>(null)
async function simulateOrder(): Promise<void> {
  const customers = s.accounts.filter((a) => a.status === 'customer')
  const account = customers[Math.floor(Math.random() * customers.length)]
  if (!account) return
  simulating.value = true
  const n = Math.floor(9000 + Math.random() * 999)
  const total = Math.round((account.size === 'large' ? 1400 : account.size === 'medium' ? 600 : 250) * (0.8 + Math.random() * 0.4) * 100) / 100
  const order: Order = {
    id: `sim-${Date.now()}`, tenant_id: TENANT_ID, account_id: account.id, source: 'simulated',
    shopify_order_number: `#FF${n}`, placed_at: new Date().toISOString(), total_gbp: total, units: Math.max(6, Math.round(total / 6.4)),
  }
  try {
    await store.addOrder(order)
    flash.value = order.id
    setTimeout(() => { flash.value = null }, 2500)
  } finally {
    simulating.value = false
  }
}

let timer: number | undefined
onMounted(() => {
  void loadInsights()
  timer = window.setInterval(() => { void store.load() }, 30_000)
})
onBeforeUnmount(() => window.clearInterval(timer))
</script>

<template>
  <div class="p-5 md:p-8 max-w-[1400px] mx-auto space-y-6">
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <div class="label">Sales lead view · last 8 weeks vs previous 8 · Shopify orders</div>
        <h1 class="font-serif text-2xl md:text-4xl font-semibold mt-1">Team &amp; accounts</h1>
      </div>
      <a v-if="orderWallUrl" :href="orderWallUrl" target="_blank" class="btn-ghost" id="link-order-wall">Open live order wall ↗</a>
    </header>

    <section class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <StatTile label="Wholesale revenue (8 wks)" :value="gbp(totalLast8)" :sub="`${teamTrend >= 0 ? '+' : ''}${teamTrend}% vs previous 8 weeks`" :tone="teamTrend >= 0 ? 'good' : 'bad'" />
      <StatTile label="Accounts flagged" :value="String(flagged.length)" sub="Falling or overdue to reorder" tone="bad" />
      <StatTile label="Open pipeline" :value="gbp(rows.reduce((sum, r) => sum + r.openPipelineGbp, 0))" :sub="`${s.deals.filter((d) => !['won', 'lost'].includes(d.stage)).length} deals`" />
      <StatTile label="Win rate (6 months)" :value="`${teamWinRate}%`" :sub="`${s.outcomes.length} decided shops`" />
    </section>

    <section class="grid grid-cols-2 lg:grid-cols-4 gap-3" id="sales-metrics">
      <div class="card px-4 py-3">
        <div class="flex items-center justify-between"><div class="label">Revenue</div>
          <div class="flex rounded-md border border-line text-[11px]">
            <button v-for="w in ([7, 30, 90] as const)" :key="w" :id="`window-${w}`" class="px-1.5 py-0.5" :class="revenueWindow === w ? 'bg-forest text-white rounded' : ''" @click="revenueWindow = w">{{ w }}d</button>
          </div>
        </div>
        <div class="mt-1 font-serif text-2xl font-semibold">{{ gbp(windowRevenue) }}</div>
        <div class="text-xs text-muted">Last {{ revenueWindow }} days</div>
      </div>
      <StatTile label="Repeat purchase rate" :value="`${metrics.repeatRatePct}%`" sub="Shops ordering 2+ times in 90 days" />
      <StatTile label="First vs repeat orders" :value="`${metrics.firstOrders30} / ${metrics.repeatOrders30}`" sub="Last 30 days" />
      <StatTile label="Average shop value" :value="gbp(metrics.avgAnnualValue)" sub="Per year, from last 6 months" />
    </section>

    <section class="card p-4 overflow-x-auto">
      <h2 class="font-serif text-xl font-semibold mb-3">Performance by rep</h2>
      <table class="w-full text-sm" id="rep-table">
        <thead class="text-left text-muted text-xs uppercase tracking-wider">
          <tr><th class="py-2">Rep</th><th>Customers</th><th>Revenue 8 wks</th><th>Trend</th><th>Falling accounts</th><th>Open pipeline</th><th>Win rate</th></tr>
        </thead>
        <tbody class="divide-y divide-line">
          <tr v-for="r in rows" :key="r.rep.id" class="cursor-pointer hover:bg-paper-2 transition-colors" @click="router.push(`/reps/${r.rep.id}`)">
            <td class="py-3"><RouterLink :to="`/reps/${r.rep.id}`" class="font-medium hover:underline" @click.stop>{{ r.rep.name }} ›</RouterLink><div class="text-xs text-muted">{{ r.rep.territory }}</div></td>
            <td>{{ r.customers }}</td>
            <td class="font-serif font-semibold">{{ gbp(r.last8WeeksGbp) }}</td>
            <td :class="r.trendPct < 0 ? 'text-fox' : 'text-moss'">{{ r.trendPct >= 0 ? '+' : '' }}{{ r.trendPct }}%</td>
            <td><span class="chip" :class="r.fallingAccounts ? 'bg-red-100 text-red-800' : 'bg-paper-2'">{{ r.fallingAccounts }}</span></td>
            <td>{{ gbp(r.openPipelineGbp) }}</td>
            <td>{{ r.winRate }}%</td>
          </tr>
        </tbody>
      </table>
    </section>

    <section class="grid lg:grid-cols-2 gap-6">
      <div class="card p-4">
        <h2 class="font-serif text-xl font-semibold mb-3">Key accounts</h2>
        <ul class="divide-y divide-line" id="key-accounts">
          <li v-for="h in keyAccounts" :key="h.account.id" class="py-2.5 flex items-center gap-3">
            <div class="min-w-0 flex-1">
              <div class="font-medium text-sm"><RouterLink :to="`/accounts/${h.account.id}`" class="hover:underline">{{ h.account.name }}</RouterLink>
                <span v-if="h.trendPct <= -15" class="chip bg-red-100 text-red-800 ml-1">Falling</span>
              </div>
              <div class="text-xs text-muted">{{ repName(h.account.rep_id) }} · {{ h.account.area }} · {{ h.account.gardners_tie ?? 'No Gardners tie' }}</div>
            </div>
            <Sparkline :values="h.weeklyRevenue" :tone="h.trendPct <= -15 ? 'down' : h.trendPct >= 10 ? 'up' : 'flat'" />
            <div class="w-20 text-right">
              <div class="font-serif font-semibold text-sm">{{ gbp(h.last8WeeksGbp) }}</div>
              <div class="text-xs" :class="h.trendPct < 0 ? 'text-fox' : 'text-moss'">{{ h.trendPct >= 0 ? '+' : '' }}{{ h.trendPct }}%</div>
            </div>
          </li>
        </ul>
      </div>
      <div class="card p-4">
        <h2 class="font-serif text-xl font-semibold mb-1">Accounts to act on</h2>
        <p class="text-xs text-muted mb-3">Orders down 15%+ on the previous 8 weeks, or overdue against their usual reorder gap.</p>
        <ul class="divide-y divide-line" id="flagged-accounts">
          <li v-for="h in flagged" :key="h.account.id" class="py-2.5">
            <div class="flex justify-between text-sm"><RouterLink :to="`/accounts/${h.account.id}`" class="font-medium hover:underline">{{ h.account.name }}</RouterLink><span class="text-muted">{{ repName(h.account.rep_id) }}</span></div>
            <div class="mt-1 flex flex-wrap gap-1"><span v-for="r in h.reasons" :key="r.kind" class="chip bg-fox-soft text-fox">{{ r.label }}</span></div>
          </li>
        </ul>
      </div>
    </section>

    <section class="card p-4" id="sales-by-area">
      <h2 class="font-serif text-xl font-semibold mb-1">Where the money comes from</h2>
      <p class="text-xs text-muted mb-3">Wholesale revenue by area, last 8 weeks.</p>
      <div class="grid sm:grid-cols-2 gap-x-8 gap-y-2">
        <div v-for="a in salesByArea" :key="a.area">
          <div class="flex justify-between text-sm"><span>{{ a.area }}</span><span class="font-medium tabular-nums">{{ gbp(a.gbpTotal) }}</span></div>
          <div class="h-1.5 rounded-full bg-paper-2 mt-1"><div class="h-1.5 rounded-full bg-forest" :style="{ width: `${a.share}%` }" /></div>
        </div>
      </div>
    </section>

    <section class="card p-4" id="missed-searches">
      <div class="flex items-baseline justify-between gap-2">
        <h2 class="font-serif text-xl font-semibold">Missed searches (7 days)</h2>
        <span class="text-xs text-muted">Searched for on our shop, not stocked</span>
      </div>
      <ul class="mt-3 space-y-2">
        <li v-for="m in missed" :key="m.term" class="text-sm">
          <div class="flex items-center justify-between gap-2">
            <span class="font-medium truncate">{{ m.term }}</span>
            <span class="flex items-center gap-2 shrink-0">
              <span v-if="m.stockIt" class="chip bg-fox-soft text-fox">Stock it?</span>
              <span class="font-serif font-semibold tabular-nums">{{ m.count }}</span>
            </span>
          </div>
          <div class="h-1.5 rounded bg-paper-2 mt-1"><div class="h-1.5 rounded" :class="m.stockIt ? 'bg-fox' : 'bg-moss'" :style="{ width: `${Math.round((m.count / missedMax) * 100)}%` }"></div></div>
        </li>
        <li v-if="missed.length === 0" class="text-sm text-muted">No missed searches this week.</li>
      </ul>
      <p class="text-xs text-muted mt-3">Flagged at 10 or more searches. Worth a look from the buying team.</p>
    </section>

    <section class="grid lg:grid-cols-2 gap-6">
      <div class="card p-4" id="win-loss">
        <h2 class="font-serif text-xl font-semibold mb-1">Why we win and lose</h2>
        <p class="text-xs text-muted mb-3">Counted from the reason logged on every decided shop. No guesswork.</p>
        <div class="grid sm:grid-cols-2 gap-6">
          <div>
            <div class="label text-moss mb-2">Wins</div>
            <div v-for="r in wins" :key="r.code" class="mb-2">
              <div class="flex justify-between text-xs"><span>{{ r.label }}</span><span class="text-muted">{{ r.count }}</span></div>
              <div class="h-2 rounded-full bg-paper-2 mt-1"><div class="h-2 rounded-full bg-moss" :style="{ width: `${r.share}%` }" /></div>
            </div>
          </div>
          <div>
            <div class="label text-fox mb-2">Losses</div>
            <div v-for="r in losses" :key="r.code" class="mb-2">
              <div class="flex justify-between text-xs"><span>{{ r.label }}</span><span class="text-muted">{{ r.count }}</span></div>
              <div class="h-2 rounded-full bg-paper-2 mt-1"><div class="h-2 rounded-full bg-fox" :style="{ width: `${r.share}%` }" /></div>
            </div>
          </div>
        </div>
      </div>

      <div class="card p-4 bg-gradient-to-br from-white to-paper" id="ai-suggestions">
        <div class="flex items-center justify-between mb-1">
          <h2 class="font-serif text-xl font-semibold">AI suggestions</h2>
          <button class="text-xs text-forest hover:underline" :disabled="insightsLoading" @click="loadInsights">{{ insightsLoading ? 'Thinking…' : 'Refresh' }}</button>
        </div>
        <p class="text-xs text-muted mb-3">Reads the numbers on this page and proposes what to change. Each suggestion cites its evidence. Managers only; reps never see this.</p>
        <div v-if="insightsLoading && !insights" class="text-sm text-muted">Reading the numbers…</div>
        <ol v-else-if="insights" class="space-y-3">
          <li v-for="(sug, i) in insights.suggestions" :key="i" class="rounded-xl border border-line bg-white p-3">
            <div class="font-medium text-sm">{{ i + 1 }}. {{ sug.title }}</div>
            <div class="text-sm mt-1">{{ sug.detail }}</div>
            <div class="text-xs text-muted mt-1">Evidence: {{ sug.evidence }}</div>
          </li>
        </ol>
        <div v-if="insights" class="text-[11px] text-muted mt-2">{{ insights.engine === 'model' ? 'Generated by Claude from the figures above' : 'Rule-based fallback (model unavailable)' }}</div>
      </div>
    </section>

    <section class="grid lg:grid-cols-3 gap-6">
      <div class="card p-4">
        <div class="flex items-center justify-between mb-3">
          <h2 class="font-serif text-xl font-semibold">Latest Shopify orders</h2>
          <button id="simulate-order" class="btn-ghost !px-3 !py-1.5 text-xs" :disabled="simulating" @click="simulateOrder">+ Simulate order</button>
        </div>
        <ul class="divide-y divide-line" id="order-feed">
          <li v-for="o in recentOrders" :key="o.id" class="py-2 flex justify-between text-sm transition-colors" :class="flash === o.id ? 'bg-fox-soft' : ''">
            <div><div class="font-medium">{{ accountName(o.account_id) }}</div><div class="text-xs text-muted">{{ o.shopify_order_number }} · {{ new Date(o.placed_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) }} · {{ o.units }} books</div></div>
            <div class="font-serif font-semibold">{{ gbp(Number(o.total_gbp)) }}</div>
          </li>
        </ul>
      </div>
      <div class="card p-4">
        <h2 class="font-serif text-xl font-semibold mb-1">Unassigned openings</h2>
        <p class="text-xs text-muted mb-3">Likely new bookshops nobody has picked yet.</p>
        <ul class="divide-y divide-line max-h-[380px] overflow-y-auto" id="unassigned-leads">
          <li v-for="l in unassigned" :key="l.id" class="py-2 text-sm">
            <div class="font-medium">{{ l.name }}</div>
            <div class="text-xs text-muted">{{ l.town }} · {{ l.stage }}</div>
            <div class="mt-1 flex gap-2">
              <select v-model="assignTo[l.id]" class="flex-1 rounded-lg border border-line px-2 py-1 text-xs">
                <option :value="undefined" disabled>Assign to…</option>
                <option v-for="r in s.reps" :key="r.id" :value="r.id">{{ r.name }}</option>
              </select>
              <button class="btn-primary !px-3 !py-1 text-xs" :disabled="!assignTo[l.id]" @click="assign(l)">Assign</button>
            </div>
          </li>
        </ul>
      </div>
      <div class="card p-4">
        <h2 class="font-serif text-xl font-semibold mb-3">Latest visits logged</h2>
        <ul class="divide-y divide-line" id="recent-visits">
          <li v-for="v in recentVisits" :key="v.id ?? v.created_at" class="py-2 text-sm">
            <div class="font-medium">{{ v.shop_name }}</div>
            <div class="text-xs text-muted">{{ repName(v.rep_id) }} · objection: {{ v.fields.main_objection ?? '—' }}</div>
            <div class="text-xs text-muted">Next: {{ v.fields.next_step ?? '—' }}<span v-if="v.next_touch"> · {{ v.next_touch }}</span></div>
          </li>
          <li v-if="recentVisits.length === 0" class="py-2 text-sm text-muted">No visits logged yet today.</li>
        </ul>
      </div>
    </section>
    <p class="text-xs text-muted">{{ titleCase('figures') }} come from Shopify wholesale orders (mocked for this prototype) and refresh every 30 seconds.</p>
  </div>
</template>
