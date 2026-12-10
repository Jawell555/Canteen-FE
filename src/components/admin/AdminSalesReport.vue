<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { api } from '../../services/api'

const currentPeriod = ref('daily')
const isLoading = ref(true)
const hasLoadedOnce = ref(false)
const showAllItems = ref(false)
const dateRangeError = ref('')
const reportCache = new Map()

function toIsoDate(d) {
  return d.toISOString().slice(0, 10)
}

const todayDate = new Date()
const weekAgoDate = new Date(todayDate)
weekAgoDate.setDate(weekAgoDate.getDate() - 6)

const customStartDate = ref(toIsoDate(weekAgoDate))
const customEndDate = ref(toIsoDate(todayDate))

let activeReportController = null

function createEmptyReport(period = 'daily') {
  const labels = {
    daily: 'Today',
    weekly: 'Past 7 Days',
    monthly: 'Past 30 Days',
    custom: 'Custom Range',
  }

  return {
    date: labels[period] || 'Today',
    metrics: {
      total_revenue: 0,
      total_orders_completed: 0,
      total_orders_cancelled: 0,
      average_order_value: 0,
    },
    payment_split: {
      gcash: { amount: 0, count: 0, percentage: 0 },
      counter_cash: { amount: 0, count: 0, percentage: 0 },
    },
    top_selling_items: [],
    all_selling_items: [],
  }
}

const reportData = ref(createEmptyReport('daily'))

const displayedItems = computed(() => {
  if (showAllItems.value && reportData.value.all_selling_items.length > 0) {
    return reportData.value.all_selling_items
  }
  return reportData.value.top_selling_items
})

async function fetchReport(period = 'daily') {
  dateRangeError.value = ''

  if (period === 'custom') {
    if (!customStartDate.value || !customEndDate.value) {
      dateRangeError.value = 'Please select both start and end dates.'
      return
    }
    if (customStartDate.value > customEndDate.value) {
      dateRangeError.value = 'Start date must be on or before end date.'
      return
    }
  }

  const params = new URLSearchParams({ period })
  if (period === 'custom') {
    params.set('start_date', customStartDate.value)
    params.set('end_date', customEndDate.value)
  }
  const cacheKey = params.toString()

  const cached = reportCache.get(cacheKey)
  if (cached) {
    reportData.value = cached
    hasLoadedOnce.value = true
    isLoading.value = false
  }

  if (activeReportController) {
    activeReportController.abort()
  }
  const controller = new AbortController()
  activeReportController = controller

  currentPeriod.value = period
  isLoading.value = !hasLoadedOnce.value
  try {
    const res = await api.get(`/admin/reports/sales?${cacheKey}`, {
      signal: controller.signal,
    })
    if (controller.signal.aborted) return
    if (res.data) {
      const empty = createEmptyReport(period)
      const parsed = {
        date: res.data.date || empty.date,
        metrics: res.data.metrics || empty.metrics,
        payment_split: res.data.payment_split || empty.payment_split,
        top_selling_items: Array.isArray(res.data.top_selling_items)
          ? res.data.top_selling_items
          : [],
        all_selling_items: Array.isArray(res.data.all_selling_items)
          ? res.data.all_selling_items
          : Array.isArray(res.data.top_selling_items)
            ? res.data.top_selling_items
            : [],
      }
      reportCache.set(cacheKey, parsed)
      reportData.value = parsed
      hasLoadedOnce.value = true
    }
  } catch {
    if (controller.signal.aborted) return
    if (!hasLoadedOnce.value) {
      reportData.value = createEmptyReport(period)
    }
  } finally {
    if (activeReportController === controller) {
      activeReportController = null
      isLoading.value = false
    }
  }
}

onMounted(() => {
  fetchReport('daily')
})

onUnmounted(() => {
  if (activeReportController) {
    activeReportController.abort()
    activeReportController = null
  }
})

function setPeriod(period) {
  currentPeriod.value = period
  fetchReport(period)
}

function escapeCsvCell(val) {
  const str = String(val ?? '')
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function exportCsv() {
  const rows = [
    ['SmartCanteen Sales Report'],
    ['Period', currentPeriod.value.toUpperCase()],
    ['Range Label', reportData.value.date],
    ['Generated At', new Date().toLocaleString()],
    [],
    ['Summary Metrics', 'Value'],
    ['Gross Revenue (PHP)', Number(reportData.value.metrics.total_revenue || 0).toFixed(2)],
    ['Orders Completed', reportData.value.metrics.total_orders_completed || 0],
    ['Orders Cancelled', reportData.value.metrics.total_orders_cancelled || 0],
    [
      'Average Order Value (PHP)',
      Number(reportData.value.metrics.average_order_value || 0).toFixed(2),
    ],
    [],
    ['Payment Method', 'Orders', 'Amount (PHP)', 'Share (%)'],
    [
      'GCash / E-Wallet',
      reportData.value.payment_split.gcash.count || 0,
      Number(reportData.value.payment_split.gcash.amount || 0).toFixed(2),
      reportData.value.payment_split.gcash.percentage || 0,
    ],
    [
      'Counter Cash',
      reportData.value.payment_split.counter_cash.count || 0,
      Number(reportData.value.payment_split.counter_cash.amount || 0).toFixed(2),
      reportData.value.payment_split.counter_cash.percentage || 0,
    ],
    [],
    ['Item Sales Breakdown'],
    ['Rank', 'Item Name', 'Units Sold', 'Total Revenue (PHP)'],
  ]

  const itemsForExport =
    reportData.value.all_selling_items.length > 0
      ? reportData.value.all_selling_items
      : reportData.value.top_selling_items

  itemsForExport.forEach((item, idx) => {
    rows.push([idx + 1, item.name, item.quantity_sold, Number(item.total_sales || 0).toFixed(2)])
  })

  const csvContent = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n')
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `canteen-sales-${currentPeriod.value}-${toIsoDate(new Date())}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function printReport() {
  window.print()
}
</script>

<template>
  <div class="sales-report">
    <!-- Period Filter Header -->
    <header class="report-header">
      <div>
        <h2 class="section-title">Sales Analytics & Revenue Breakdown</h2>
        <p class="section-sub">Comprehensive financial metrics for {{ reportData.date }}</p>
      </div>

      <div class="report-controls no-print">
        <div class="period-toggle-group" role="group" aria-label="Reporting period">
          <button
            type="button"
            class="period-pill"
            :class="{ active: currentPeriod === 'daily' }"
            @click="setPeriod('daily')"
          >
            Daily
          </button>
          <button
            type="button"
            class="period-pill"
            :class="{ active: currentPeriod === 'weekly' }"
            @click="setPeriod('weekly')"
          >
            Weekly
          </button>
          <button
            type="button"
            class="period-pill"
            :class="{ active: currentPeriod === 'monthly' }"
            @click="setPeriod('monthly')"
          >
            Monthly
          </button>
          <button
            type="button"
            class="period-pill"
            :class="{ active: currentPeriod === 'custom' }"
            @click="setPeriod('custom')"
          >
            Custom
          </button>
        </div>

        <div class="export-actions">
          <button type="button" class="export-btn" :disabled="isLoading" @click="exportCsv">
            ⬇ Export CSV
          </button>
          <button type="button" class="export-btn" :disabled="isLoading" @click="printReport">
            🖨️ Print / PDF
          </button>
        </div>
      </div>
    </header>

    <!-- Custom Date Range Bar -->
    <div v-if="currentPeriod === 'custom'" class="custom-range-bar no-print">
      <div class="date-field">
        <label for="sales-start-date">From</label>
        <input id="sales-start-date" v-model="customStartDate" type="date" class="date-input" />
      </div>
      <div class="date-field">
        <label for="sales-end-date">To</label>
        <input id="sales-end-date" v-model="customEndDate" type="date" class="date-input" />
      </div>
      <button
        type="button"
        class="apply-range-btn"
        :disabled="isLoading"
        @click="fetchReport('custom')"
      >
        Apply Range
      </button>
      <span v-if="dateRangeError" class="range-error" role="alert">{{ dateRangeError }}</span>
    </div>

    <!-- Key Performance Metric Cards -->
    <div v-if="isLoading" class="metrics-grid" aria-busy="true" aria-label="Loading sales metrics">
      <div v-for="n in 3" :key="'metric-skel-' + n" class="metric-card">
        <div class="skel-line skel-label shimmer"></div>
        <div class="skel-line skel-val shimmer"></div>
        <div class="skel-line skel-foot shimmer"></div>
      </div>
    </div>
    <div v-else class="metrics-grid">
      <div class="metric-card">
        <span class="metric-label">Gross Revenue</span>
        <span class="metric-value revenue-color tabular-nums">
          ₱{{
            reportData.metrics.total_revenue.toLocaleString('en-US', { minimumFractionDigits: 2 })
          }}
        </span>
        <span class="metric-foot">Completed order revenue</span>
      </div>

      <div class="metric-card">
        <span class="metric-label">Orders Completed</span>
        <span class="metric-value tabular-nums">
          {{ reportData.metrics.total_orders_completed }}
        </span>
        <span class="metric-foot success-text"
          >{{ reportData.metrics.total_orders_cancelled }} orders voided</span
        >
      </div>

      <div class="metric-card">
        <span class="metric-label">Average Order Value</span>
        <span class="metric-value tabular-nums">
          ₱{{ reportData.metrics.average_order_value.toFixed(2) }}
        </span>
        <span class="metric-foot">Per transaction average</span>
      </div>
    </div>

    <!-- Dual Payment Split Section -->
    <section class="split-card" aria-label="Payment method split breakdown">
      <h3 class="card-subtitle">Payment Method Distribution</h3>

      <!-- Proportion Bar -->
      <div class="progress-track">
        <div
          class="progress-seg gcash-seg"
          :style="{ width: `${reportData.payment_split.gcash.percentage}%` }"
        ></div>
        <div
          class="progress-seg cash-seg"
          :style="{ width: `${reportData.payment_split.counter_cash.percentage}%` }"
        ></div>
      </div>

      <div class="split-details-grid">
        <div class="split-col">
          <div class="split-header">
            <span class="legend-dot gcash-dot"></span>
            <span class="split-name">GCash / E-Wallet</span>
          </div>
          <span class="split-amount tabular-nums">
            ₱{{
              reportData.payment_split.gcash.amount.toLocaleString('en-US', {
                minimumFractionDigits: 2,
              })
            }}
          </span>
          <span class="split-count tabular-nums">
            {{ reportData.payment_split.gcash.count }} orders ({{
              reportData.payment_split.gcash.percentage
            }}%)
          </span>
        </div>

        <div class="split-col text-right">
          <div class="split-header justify-end">
            <span class="legend-dot cash-dot"></span>
            <span class="split-name">Cash at Counter</span>
          </div>
          <span class="split-amount tabular-nums">
            ₱{{
              reportData.payment_split.counter_cash.amount.toLocaleString('en-US', {
                minimumFractionDigits: 2,
              })
            }}
          </span>
          <span class="split-count tabular-nums">
            {{ reportData.payment_split.counter_cash.count }} orders ({{
              reportData.payment_split.counter_cash.percentage
            }}%)
          </span>
        </div>
      </div>
    </section>

    <!-- Top Selling / All Sold Items Ranking Table -->
    <section class="ranking-card" aria-label="Menu items sales breakdown">
      <div class="ranking-header">
        <h3 class="card-subtitle">
          {{ showAllItems ? 'All Sold Menu Items' : 'Top-Selling Menu Items' }}
        </h3>
        <button
          v-if="reportData.all_selling_items.length > reportData.top_selling_items.length"
          type="button"
          class="toggle-items-btn no-print"
          @click="showAllItems = !showAllItems"
        >
          {{ showAllItems ? 'Show Top 5' : `Show All (${reportData.all_selling_items.length})` }}
        </button>
      </div>
      <div class="ranking-table-scroll">
        <table class="ranking-table">
        <thead>
          <tr>
            <th>Rank</th>
            <th>Item Name</th>
            <th class="text-right">Units Sold</th>
            <th class="text-right">Total Revenue</th>
          </tr>
        </thead>
        <tbody>
          <template v-if="isLoading">
            <tr v-for="n in 4" :key="'rank-skel-' + n">
              <td><div class="skel-line skel-rank shimmer"></div></td>
              <td><div class="skel-line skel-item-name shimmer"></div></td>
              <td class="text-right">
                <div class="skel-line skel-num skel-ml-auto shimmer"></div>
              </td>
              <td class="text-right">
                <div class="skel-line skel-num skel-ml-auto shimmer"></div>
              </td>
            </tr>
          </template>
          <tr v-else-if="displayedItems.length === 0">
            <td colspan="4" class="empty-ranking-cell">
              No completed sales recorded for this period yet.
            </td>
          </tr>
          <tr v-else v-for="(item, idx) in displayedItems" :key="item.menu_item_id || idx">
            <td class="tabular-nums font-bold">#{{ idx + 1 }}</td>
            <td class="font-semibold">{{ item.name }}</td>
            <td class="text-right tabular-nums">{{ item.quantity_sold }}</td>
            <td class="text-right font-bold tabular-nums">
              ₱{{
                Number(item.total_sales || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })
              }}
            </td>
          </tr>
        </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<style scoped>
.sales-report {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
}

.report-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-4);
}

.section-title {
  font-size: 20px;
  font-weight: 800;
  color: var(--color-text-primary);
}

.section-sub {
  font-size: 13px;
  color: var(--color-text-secondary);
}

.period-toggle-group {
  display: inline-flex;
  flex-wrap: wrap;
  max-width: 100%;
  background-color: var(--color-bg-subtle);
  padding: 4px;
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border-default);
}

.period-pill {
  border: none;
  background: transparent;
  min-height: 36px;
  padding: 6px 14px;
  border-radius: var(--radius-full);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  color: var(--color-text-secondary);
  transition:
    background-color 150ms cubic-bezier(0.23, 1, 0.32, 1),
    color 150ms cubic-bezier(0.23, 1, 0.32, 1),
    transform 120ms cubic-bezier(0.23, 1, 0.32, 1);
}

.period-pill:active {
  transform: scale(0.96);
}

.period-pill.active {
  background-color: var(--color-bg-surface);
  color: var(--color-primary-base);
  box-shadow: var(--shadow-subtle);
}

.metrics-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr));
  gap: var(--space-6);
}

.metric-card {
  min-width: 0;
  background-color: var(--color-bg-surface);
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border-subtle);
  padding: var(--space-6);
  box-shadow: var(--shadow-subtle);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.metric-label {
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--color-text-secondary);
}

.metric-value {
  font-size: 28px;
  font-weight: 900;
  color: var(--color-text-primary);
}

.revenue-color {
  color: var(--color-primary-base);
}

.metric-foot {
  font-size: 12px;
  color: var(--color-text-muted);
}

.success-text {
  color: var(--status-ready-accent);
}

.split-card,
.ranking-card {
  background-color: var(--color-bg-surface);
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border-subtle);
  padding: var(--space-6);
  box-shadow: var(--shadow-subtle);
}

.card-subtitle {
  font-size: 16px;
  font-weight: 700;
  margin-bottom: var(--space-4);
  color: var(--color-text-primary);
}

.progress-track {
  display: flex;
  height: 12px;
  border-radius: var(--radius-full);
  overflow: hidden;
  background-color: var(--color-bg-subtle);
  margin-bottom: var(--space-4);
}

.progress-seg {
  height: 100%;
}

.gcash-seg {
  background-color: #2563eb;
}

.cash-seg {
  background-color: #059669;
}

.split-details-grid {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-3);
}

.split-col {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.split-header {
  display: flex;
  align-items: center;
  gap: 6px;
}

.justify-end {
  justify-content: flex-end;
}

.legend-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.gcash-dot {
  background-color: #2563eb;
}

.cash-dot {
  background-color: #059669;
}

.split-name {
  font-size: 13px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.split-amount {
  font-size: 18px;
  font-weight: 800;
  color: var(--color-text-primary);
}

.split-count {
  font-size: 12px;
  color: var(--color-text-secondary);
}

.ranking-table-scroll {
  width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

.ranking-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
}

.ranking-table th {
  background-color: var(--color-bg-subtle);
  padding: 10px 14px;
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--color-text-secondary);
  border-bottom: 1px solid var(--color-border-default);
  text-align: left;
}

.ranking-table td {
  padding: 12px 14px;
  border-bottom: 1px solid var(--color-border-subtle);
}

.ranking-table tr:hover td {
  background-color: var(--color-bg-subtle);
}

.text-right {
  text-align: right;
}

.font-bold {
  font-weight: 800;
}

.font-semibold {
  font-weight: 600;
}

.empty-ranking-cell {
  text-align: center;
  padding: 32px 14px !important;
  color: var(--color-text-muted);
  font-size: 14px;
}

.shimmer {
  background: linear-gradient(
    90deg,
    #e2e8f0 0%,
    #f1f5f9 40%,
    #f8fafc 50%,
    #f1f5f9 60%,
    #e2e8f0 100%
  );
  background-size: 200% 100%;
  animation: report-shimmer 1.6s linear infinite;
}

@keyframes report-shimmer {
  0% {
    background-position: 200% 0;
  }
  100% {
    background-position: -200% 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .shimmer {
    animation: none;
  }
}

.skel-line {
  border-radius: var(--radius-sm, 4px);
}

.skel-label {
  width: 110px;
  height: 12px;
  margin-bottom: 8px;
}
.skel-val {
  width: 140px;
  height: 30px;
  margin-bottom: 6px;
}
.skel-foot {
  width: 130px;
  height: 12px;
}
.skel-rank {
  width: 32px;
  height: 14px;
}
.skel-item-name {
  width: 160px;
  height: 14px;
}
.skel-num {
  width: 64px;
  height: 14px;
}
.skel-ml-auto {
  margin-left: auto;
}

.report-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-3);
}

.export-actions {
  display: inline-flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.export-btn,
.toggle-items-btn,
.apply-range-btn {
  min-height: 40px;
  padding: 8px 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  background-color: var(--color-bg-surface);
  color: var(--color-text-primary);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.apply-range-btn {
  background-color: var(--color-primary-base);
  border-color: var(--color-primary-base);
  color: #ffffff;
}

.export-btn:disabled,
.apply-range-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.custom-range-bar {
  display: flex;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  background-color: var(--color-bg-surface);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-md);
}

.date-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.date-field label {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  color: var(--color-text-secondary);
}

.date-input {
  min-height: 40px;
  padding: 6px 10px;
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-sm);
  font-size: 14px;
  background-color: var(--color-bg-surface);
  color: var(--color-text-primary);
}

.range-error {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-danger, #b91c1c);
}

.ranking-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-3);
  margin-bottom: var(--space-3);
}

@media (max-width: 640px) {
  .metric-card,
  .split-card,
  .ranking-card {
    padding: var(--space-4);
  }
}

.ranking-header .card-subtitle {
  margin-bottom: 0;
}

@media print {
  .no-print {
    display: none !important;
  }

  .metric-card,
  .split-card,
  .ranking-card {
    box-shadow: none !important;
    border-color: #cbd5e1 !important;
    break-inside: avoid;
  }
}
</style>
