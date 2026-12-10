<script setup>
import { ref } from 'vue'

defineOptions({
  inheritAttrs: false,
})

defineProps({
  modelValue: {
    type: String,
    default: '',
  },
})

const emit = defineEmits(['update:modelValue'])

const isVisible = ref(false)

function toggleVisibility() {
  isVisible.value = !isVisible.value
}

function handleInput(event) {
  emit('update:modelValue', event.target.value)
}
</script>

<template>
  <div class="password-field-wrapper">
    <input
      v-bind="$attrs"
      :value="modelValue"
      :type="isVisible ? 'text' : 'password'"
      class="form-input password-input"
      @input="handleInput"
    />
    <button
      type="button"
      class="password-toggle-btn"
      :aria-label="isVisible ? 'Hide password' : 'Show password'"
      :aria-pressed="isVisible"
      :title="isVisible ? 'Hide password' : 'Show password'"
      @click="toggleVisibility"
    >
      <svg
        v-if="!isVisible"
        class="password-toggle-icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
      <svg
        v-else
        class="password-toggle-icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
        <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
        <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
        <line x1="2" y1="2" x2="22" y2="22" />
      </svg>
    </button>
  </div>
</template>

<style scoped>
.password-field-wrapper {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
}

.password-input {
  width: 100%;
  min-height: 44px;
  padding: 10px 48px 10px 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  font-size: 16px;
  color: var(--color-text-primary);
  background-color: var(--color-bg-subtle);
  outline: none;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease;
}

.password-input:focus {
  border-color: var(--color-primary-base);
  background-color: var(--color-bg-surface);
}

.password-input::-ms-reveal,
.password-input::-ms-clear {
  display: none;
}

.password-toggle-btn {
  position: absolute;
  right: 2px;
  top: 50%;
  transform: translateY(-50%);
  width: 40px;
  height: 40px;
  padding: 0;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition:
    color 0.15s ease,
    background-color 0.15s ease;
}

@media (hover: hover) and (pointer: fine) {
  .password-toggle-btn:hover {
    color: var(--color-primary-base);
    background-color: var(--color-primary-subtle);
  }
}

.password-toggle-btn:focus-visible {
  outline: none;
  color: var(--color-primary-base);
  background-color: var(--color-primary-subtle);
  box-shadow: 0 0 0 2px var(--color-primary-focus);
}

.password-toggle-icon {
  width: 18px;
  height: 18px;
  pointer-events: none;
}
</style>
