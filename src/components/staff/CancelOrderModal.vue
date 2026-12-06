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

const REASON_PRESETS = [
  'Customer requested cancellation',
  'Item out of stock',
  'Unclaimed / No-show',
  'Duplicate order',
]

const reasonInput = ref('')
const localError = ref('')

const displayedError = computed(() => localError.value || props.submitError)

const formattedTotal = computed(() =>
  Number(props.order?.total_amount ?? 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }),
)

watch(
  () => [props.isOpen, props.order?.order_uuid],
  ([open]) => {
    if (open) {
      reasonInput.value = ''
      localError.value = ''
    }
  },
)

function selectPreset(preset) {
  localError.value = ''
  if (props.submitError) {
    emit('clear-error')
  }
  reasonInput.value = preset
}

function handleInput() {
  localError.value = ''
  if (props.submitError) {
    emit('clear-error')
  }
}

function handleConfirm() {
  if (!props.order || props.isSubmitting) return
  const trimmed = reasonInput.value.trim()
  if (!trimmed) {
    localError.value = 'Please enter or select a cancellation reason.'
    return
  }

  emit('confirm', {
    orderUuid: props.order.order_uuid,
    reason: trimmed,
  })
}
</script>

<template>
  <BaseModal
    :is-open="isOpen"
    :title="order ? `Cancel Order — ${order.queue_number}` : 'Cancel Order'"
    max-width="500px"
    @close="emit('close')"
  >
    <div v-if="order" class="cancel-modal-content">
      <div class="summary-strip">
        <div class="strip-col">
          <span class="strip-label">Customer</span>
          <span class="strip-val customer-val">{{ order.customer_name }}</span>
        </div>
        <div class="strip-col text-right">
          <span class="strip-label">Order Total</span>
          <span class="strip-val amount-val tabular-nums">₱{{ formattedTotal }}</span>
        </div>
      </div>

      <BaseAlert variant="warning" title="Inventory &amp; Queue Impact">
        Cancelling this order will immediately remove it from the kitchen queue and return its
        reserved stock back to the menu.
      </BaseAlert>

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

      <div class="preset-section">
        <span class="field-label">Quick Reason</span>
        <div class="preset-grid">
          <button
            v-for="preset in REASON_PRESETS"
            :key="preset"
            type="button"
            class="preset-chip touch-target-staff"
            :class="{ active: reasonInput.trim() === preset }"
            @click="selectPreset(preset)"
          >
            {{ preset }}
          </button>
        </div>
      </div>

      <form class="reason-form" @submit.prevent="handleConfirm">
        <div class="form-group">
          <label for="cancelReasonInput" class="field-label">Cancellation Reason *</label>
          <textarea
            id="cancelReasonInput"
            v-model="reasonInput"
            rows="3"
            maxlength="500"
            class="reason-textarea"
            :class="{ 'is-invalid': Boolean(displayedError) }"
            :aria-invalid="Boolean(displayedError)"
            placeholder="Describe why this order is being cancelled..."
            @input="handleInput"
          ></textarea>
          <span class="char-count tabular-nums">{{ reasonInput.length }} / 500</span>
        </div>
      </form>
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
          Keep Order
        </BaseButton>
        <BaseButton
          variant="danger"
          size="md"
          class="touch-target-staff"
          :disabled="!reasonInput.trim() || isSubmitting"
          :loading="isSubmitting"
          @click="handleConfirm"
        >
          Cancel Order &amp; Restore Stock
        </BaseButton>
      </div>
    </template>
  </BaseModal>
</template>

<style scoped>
.cancel-modal-content {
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
  font-size: 18px;
  font-weight: 800;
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
  padding: 6px var(--space-3);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-strong);
  background-color: var(--color-bg-surface);
  color: var(--color-text-primary);
  font-size: 13px;
  font-weight: 600;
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
    border-color: var(--status-danger-accent);
  }
}

.preset-chip.active {
  background-color: var(--status-danger-bg);
  border-color: var(--status-danger-accent);
  color: var(--status-danger-text);
}

.reason-form {
  display: flex;
  flex-direction: column;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.reason-textarea {
  width: 100%;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  border: 1.5px solid var(--color-border-strong);
  background-color: var(--color-bg-surface);
  color: var(--color-text-primary);
  font-size: 14px;
  font-family: inherit;
  resize: vertical;
  outline: none;
  transition:
    border-color 150ms cubic-bezier(0.23, 1, 0.32, 1),
    box-shadow 150ms cubic-bezier(0.23, 1, 0.32, 1);
}

.reason-textarea:focus {
  border-color: var(--status-danger-accent);
  box-shadow: 0 0 0 3px rgba(220, 38, 38, 0.15);
}

.reason-textarea.is-invalid {
  border-color: var(--status-danger-accent);
}

.char-count {
  font-size: 11px;
  color: var(--color-text-muted);
  text-align: right;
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
