<script setup>
import { ref, computed, watch } from 'vue'
import BaseModal from '../common/BaseModal.vue'
import BaseButton from '../common/BaseButton.vue'
import BaseAlert from '../common/BaseAlert.vue'

const props = defineProps({
  isOpen: {
    type: Boolean,
    default: false,
  },
  order: {
    type: Object,
    default: null,
  },
  isSubmitting: {
    type: Boolean,
    default: false,
  },
  submitError: {
    type: String,
    default: '',
  },
})

const emit = defineEmits(['close', 'confirm', 'clear-error'])

const cashReceivedInput = ref('')
const localError = ref('')

const orderTotal = computed(() => {
  const val = Number(props.order?.total_amount ?? 0)
  return Number.isFinite(val) ? Math.round(val * 100) / 100 : 0
})

const parsedCashReceived = computed(() => {
  if (cashReceivedInput.value === '' || cashReceivedInput.value === null) return null
  const num = Number(cashReceivedInput.value)
  if (!Number.isFinite(num) || num < 0) return NaN
  return Math.round(num * 100) / 100
})

const isInputValid = computed(
  () =>
    parsedCashReceived.value !== null &&
    !Number.isNaN(parsedCashReceived.value) &&
    parsedCashReceived.value >= orderTotal.value,
)

const shortfallAmount = computed(() => {
  if (parsedCashReceived.value === null || Number.isNaN(parsedCashReceived.value)) return 0
  if (parsedCashReceived.value >= orderTotal.value) return 0
  return Math.round((orderTotal.value - parsedCashReceived.value) * 100) / 100
})

const changeAmount = computed(() => {
  if (!isInputValid.value) return 0
  return Math.round((parsedCashReceived.value - orderTotal.value) * 100) / 100
})

const quickAmounts = computed(() => {
  const total = orderTotal.value
  const bills = [50, 100, 200, 500, 1000]
  const options = [{ label: `Exact (₱${formatMoney(total)})`, value: total, isExact: true }]
  for (const bill of bills) {
    if (bill > total) {
      options.push({ label: `₱${bill.toLocaleString('en-US')}`, value: bill, isExact: false })
    }
  }
  return options
})

const displayedError = computed(() => localError.value || props.submitError)

function formatMoney(amount) {
  return Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

watch(
  () => [props.isOpen, props.order?.order_uuid],
  ([open]) => {
    if (open) {
      cashReceivedInput.value = ''
      localError.value = ''
    }
  },
)

function handleInputChange() {
  localError.value = ''
  if (props.submitError) {
    emit('clear-error')
  }
}

function selectQuickAmount(value) {
  localError.value = ''
  if (props.submitError) {
    emit('clear-error')
  }
  cashReceivedInput.value = Number(value).toFixed(2)
}

function handleConfirm() {
  if (!props.order || props.isSubmitting) return

  if (parsedCashReceived.value === null || Number.isNaN(parsedCashReceived.value)) {
    localError.value = 'Please enter the cash amount received from the customer.'
    return
  }

  if (parsedCashReceived.value < orderTotal.value) {
    localError.value = `Cash received must be at least ₱${formatMoney(orderTotal.value)}.`
    return
  }

  emit('confirm', {
    orderUuid: props.order.order_uuid,
    cashReceived: parsedCashReceived.value,
  })
}
</script>

<template>
  <BaseModal
    :is-open="isOpen"
    :title="order ? `Collect Counter Cash — ${order.queue_number}` : 'Collect Counter Cash'"
    max-width="480px"
    @close="emit('close')"
  >
    <div v-if="order" class="cash-modal-content">
      <!-- Order Summary Strip -->
      <div class="summary-strip">
        <div class="strip-col">
          <span class="strip-label">Customer</span>
          <span class="strip-val customer-val">{{ order.customer_name }}</span>
        </div>
        <div class="strip-col text-right">
          <span class="strip-label">Amount Due</span>
          <span class="strip-val amount-val tabular-nums">₱{{ formatMoney(orderTotal) }}</span>
        </div>
      </div>

      <BaseAlert
        v-if="displayedError"
        variant="danger"
        :dismissible="true"
        @dismiss="
          () => {
            localError = ''
            emit('clear-error')
          }
        "
      >
        {{ displayedError }}
      </BaseAlert>

      <!-- Quick Tender Presets (>= 48px touch targets) -->
      <div class="preset-section">
        <span class="field-label">Quick Cash Tender</span>
        <div class="preset-grid">
          <button
            v-for="opt in quickAmounts"
            :key="opt.label"
            type="button"
            class="preset-chip touch-target-staff tabular-nums"
            :class="{
              active: parsedCashReceived === Math.round(opt.value * 100) / 100,
              exact: opt.isExact,
            }"
            @click="selectQuickAmount(opt.value)"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <!-- Custom Cash Received Input -->
      <form class="cash-form" @submit.prevent="handleConfirm">
        <div class="form-group">
          <label for="cashReceivedInput" class="field-label">Cash Received (₱) *</label>
          <div class="currency-input-wrap">
            <span class="currency-prefix" aria-hidden="true">₱</span>
            <input
              id="cashReceivedInput"
              v-model="cashReceivedInput"
              type="number"
              inputmode="decimal"
              min="0"
              step="0.01"
              class="cash-input tabular-nums"
              :class="{ 'is-invalid': Boolean(displayedError) || shortfallAmount > 0 }"
              :aria-invalid="Boolean(displayedError) || shortfallAmount > 0"
              placeholder="0.00"
              @input="handleInputChange"
            />
          </div>
        </div>
      </form>

      <!-- Live Sukli (Change) Calculator Box -->
      <div
        class="sukli-box"
        :class="{
          'is-ready': isInputValid,
          'is-short': shortfallAmount > 0,
        }"
        aria-live="polite"
      >
        <template v-if="shortfallAmount > 0">
          <span class="sukli-label">Insufficient Cash</span>
          <span class="sukli-amount tabular-nums">Short ₱{{ formatMoney(shortfallAmount) }}</span>
        </template>
        <template v-else-if="isInputValid">
          <span class="sukli-label">Change (Sukli) to Return</span>
          <span class="sukli-amount tabular-nums">₱{{ formatMoney(changeAmount) }}</span>
        </template>
        <template v-else>
          <span class="sukli-label">Change (Sukli)</span>
          <span class="sukli-placeholder tabular-nums">Enter cash received</span>
        </template>
      </div>
    </div>

    <template #footer>
      <div class="action-footer-group">
        <BaseButton
          variant="ghost"
          size="md"
          class="touch-target-staff"
          :disabled="isSubmitting"
          @click="emit('close')"
        >
          Cancel
        </BaseButton>
        <BaseButton
          variant="primary"
          size="md"
          class="touch-target-staff"
          :disabled="!isInputValid || isSubmitting"
          :loading="isSubmitting"
          @click="handleConfirm"
        >
          ✓ Confirm Cash &amp; Start Cooking
        </BaseButton>
      </div>
    </template>
  </BaseModal>
</template>

<style scoped>
.cash-modal-content {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.summary-strip {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-3);
  background-color: var(--color-bg-subtle);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-subtle);
}

.strip-col {
  min-width: 0;
}

.strip-label {
  display: block;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  font-weight: 700;
  color: var(--color-text-secondary);
}

.strip-val {
  font-size: 15px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.customer-val {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.amount-val {
  font-size: 20px;
  font-weight: 900;
  color: var(--color-primary-base);
}

.text-right {
  text-align: right;
  flex-shrink: 0;
}

.preset-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.field-label {
  font-size: 13px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.preset-grid {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.preset-chip {
  padding: 0 var(--space-3);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-strong);
  background-color: var(--color-bg-surface);
  color: var(--color-text-primary);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  transition:
    transform 120ms cubic-bezier(0.23, 1, 0.32, 1),
    background-color 150ms cubic-bezier(0.23, 1, 0.32, 1),
    border-color 150ms cubic-bezier(0.23, 1, 0.32, 1);
}

.preset-chip:active {
  transform: scale(0.96);
}

@media (hover: hover) and (pointer: fine) {
  .preset-chip:hover {
    background-color: var(--color-bg-subtle);
    border-color: var(--color-primary-base);
  }
}

.preset-chip.exact {
  background-color: var(--color-primary-subtle);
  border-color: rgba(194, 65, 12, 0.35);
  color: var(--color-primary-active);
}

.preset-chip.active {
  background-color: var(--color-primary-base);
  border-color: var(--color-primary-base);
  color: var(--color-text-inverse);
}

.cash-form {
  display: flex;
  flex-direction: column;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.currency-input-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.currency-prefix {
  position: absolute;
  left: 14px;
  font-size: 18px;
  font-weight: 800;
  color: var(--color-text-secondary);
  pointer-events: none;
}

.cash-input {
  width: 100%;
  min-height: 52px;
  padding: 10px 14px 10px 34px;
  border-radius: var(--radius-md);
  border: 1.5px solid var(--color-border-strong);
  background-color: var(--color-bg-surface);
  color: var(--color-text-primary);
  font-size: 20px;
  font-weight: 800;
  outline: none;
  transition:
    border-color 150ms cubic-bezier(0.23, 1, 0.32, 1),
    box-shadow 150ms cubic-bezier(0.23, 1, 0.32, 1);
}

.cash-input:focus {
  border-color: var(--color-primary-base);
  box-shadow: 0 0 0 3px var(--color-primary-focus);
}

.cash-input.is-invalid {
  border-color: var(--status-danger-accent);
}

.sukli-box {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background-color: var(--color-bg-subtle);
  border: 1px solid var(--color-border-default);
}

.sukli-box.is-ready {
  background-color: var(--status-ready-bg);
  border-color: rgba(21, 128, 61, 0.3);
}

.sukli-box.is-short {
  background-color: var(--status-danger-bg);
  border-color: rgba(220, 38, 38, 0.3);
}

.sukli-label {
  font-size: 13px;
  font-weight: 700;
  color: var(--color-text-secondary);
}

.sukli-box.is-ready .sukli-label {
  color: var(--status-ready-text);
}

.sukli-box.is-short .sukli-label {
  color: var(--status-danger-text);
}

.sukli-amount {
  font-size: 22px;
  font-weight: 900;
  color: var(--color-text-primary);
}

.sukli-box.is-ready .sukli-amount {
  color: var(--status-ready-accent);
}

.sukli-box.is-short .sukli-amount {
  color: var(--status-danger-accent);
}

.sukli-placeholder {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-muted);
}

.action-footer-group {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: var(--space-2);
  width: 100%;
}
</style>
