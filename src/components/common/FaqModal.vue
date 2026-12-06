<script setup>
import BaseModal from './BaseModal.vue'
import BaseButton from './BaseButton.vue'

defineProps({
  isOpen: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['close'])

const faqs = [
  {
    q: 'How do I claim my order at the canteen counter?',
    a: 'Present your daily Queue Number (for example, #001) or your downloaded/printed receipt from the Track Order page once your status turns Ready for Pickup.',
  },
  {
    q: 'How do GCash payments get verified?',
    a: 'Upload your GCash screenshot and reference number during checkout. Canteen staff inspect the payment proof in the Queue dashboard before preparing your meal.',
  },
  {
    q: 'Can I turn off Order Updates or Promo Notifications?',
    a: 'Yes! Go to Settings → Notifications to toggle Order Updates or Promotions and Announcements on or off for your account at any time.',
  },
  {
    q: 'Can I order without creating an account?',
    a: 'Yes, guests can browse the menu, place orders, and track their order status using their Queue Number or Order ID.',
  },
  {
    q: 'How do Staff or Admin accounts reset forgotten passwords?',
    a: 'Customers can use Forgot Password on the Sign In screen. Staff members can also ask an Administrator to reset their password from Admin → Staff.',
  },
]
</script>

<template>
  <BaseModal
    :is-open="isOpen"
    title="Frequently Asked Questions (FAQs)"
    max-width="580px"
    @close="emit('close')"
  >
    <div class="faq-list">
      <div v-for="(item, idx) in faqs" :key="idx" class="faq-item">
        <h4>{{ item.q }}</h4>
        <p>{{ item.a }}</p>
      </div>
    </div>

    <template #footer>
      <BaseButton variant="primary" size="md" @click="emit('close')">Close</BaseButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.faq-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.faq-item {
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background-color: var(--color-bg-subtle);
  border: 1px solid var(--color-border-subtle);
}

.faq-item h4 {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.faq-item p {
  margin: 4px 0 0 0;
  font-size: 13px;
  color: var(--color-text-secondary);
  line-height: 1.45;
}
</style>
