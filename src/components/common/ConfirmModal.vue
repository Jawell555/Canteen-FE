<script setup>
import BaseModal from './BaseModal.vue'
import BaseButton from './BaseButton.vue'

defineProps({
  isOpen: {
    type: Boolean,
    default: false,
  },
  title: {
    type: String,
    default: 'Confirm Action',
  },
  message: {
    type: String,
    default: '',
  },
  confirmLabel: {
    type: String,
    default: 'Confirm',
  },
  cancelLabel: {
    type: String,
    default: 'Cancel',
  },
  confirmVariant: {
    type: String,
    default: 'primary',
    validator: (v) => ['primary', 'danger', 'outline'].includes(v),
  },
  isLoading: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['confirm', 'cancel'])
</script>

<template>
  <BaseModal
    :is-open="isOpen"
    :title="title"
    max-width="440px"
    @close="!isLoading && emit('cancel')"
  >
    <p class="confirm-message">{{ message }}</p>

    <template #footer>
      <div class="confirm-footer-actions">
        <BaseButton
          variant="ghost"
          size="md"
          class="touch-target-staff"
          :disabled="isLoading"
          @click="emit('cancel')"
        >
          {{ cancelLabel }}
        </BaseButton>
        <BaseButton
          :variant="confirmVariant"
          size="md"
          class="touch-target-staff"
          :loading="isLoading"
          @click="emit('confirm')"
        >
          {{ confirmLabel }}
        </BaseButton>
      </div>
    </template>
  </BaseModal>
</template>

<style scoped>
.confirm-message {
  margin: 0;
  font-size: 15px;
  line-height: 1.55;
  color: var(--color-text-secondary);
}

.confirm-footer-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-3);
  width: 100%;
}

@media (max-width: 480px) {
  .confirm-footer-actions > * {
    flex: 1 1 auto;
  }
}
</style>
