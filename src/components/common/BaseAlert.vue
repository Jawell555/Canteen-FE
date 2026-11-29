<script setup>
import { useId } from 'vue'

defineProps({
  variant: {
    type: String,
    default: 'info',
    validator: (v) => ['info', 'warning', 'success', 'danger'].includes(v),
  },
  title: {
    type: String,
    default: '',
  },
  dismissible: {
    type: Boolean,
    default: false,
  },
  role: {
    type: String,
    default: 'alert',
  },
  ariaLive: {
    type: String,
    default: null,
  },
})

defineEmits(['dismiss'])

const titleId = useId()
</script>

<template>
  <div
    class="base-alert"
    :class="`alert-${variant}`"
    :role="role || undefined"
    :aria-live="ariaLive || undefined"
    :aria-labelledby="role === 'region' && title ? titleId : undefined"
  >
    <div class="alert-content">
      <p v-if="title" :id="titleId" class="alert-title">{{ title }}</p>
      <div class="alert-body">
        <slot />
      </div>
    </div>
    <button
      v-if="dismissible"
      type="button"
      class="alert-close"
      aria-label="Dismiss alert"
      @click="$emit('dismiss')"
    >
      &times;
    </button>
  </div>
</template>

<style scoped>
.base-alert {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-radius: var(--radius-md);
  margin-bottom: var(--space-4);
  font-size: 14px;
  line-height: 1.4;
}

.alert-content {
  flex: 1;
}

.alert-title {
  font-weight: 700;
  margin: 0 0 4px;
}

.alert-close {
  background: transparent;
  border: none;
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
  color: inherit;
  opacity: 0.65;
  padding: 0 4px;
}

.alert-close:hover {
  opacity: 1;
}

.alert-info {
  background-color: var(--color-bg-subtle);
  border: 1px solid var(--color-border-default);
  color: var(--color-text-primary);
}

.alert-warning {
  background-color: var(--status-pending-bg);
  border: 1px solid rgba(217, 119, 6, 0.35);
  color: var(--status-pending-text);
}

.alert-success {
  background-color: var(--status-ready-bg);
  border: 1px solid rgba(21, 128, 61, 0.35);
  color: var(--status-ready-text);
}

.alert-danger {
  background-color: var(--status-danger-bg);
  border: 1px solid rgba(220, 38, 38, 0.35);
  color: var(--status-danger-text);
}
</style>

