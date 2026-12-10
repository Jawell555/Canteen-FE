<script setup>
import { ref, watch } from 'vue'
import BaseModal from './BaseModal.vue'
import BaseButton from './BaseButton.vue'
import BaseBadge from './BaseBadge.vue'
import { api } from '../../services/api'
import { useAuth } from '../../composables/useAuth'

const props = defineProps({
  isOpen: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['close'])

const { isAuthenticated, openLoginModal } = useAuth()

const activeSubTab = ref('contact') // 'contact' | 'tickets' | 'faq'
const category = ref('general')
const subject = ref('')
const message = ref('')
const isSubmitting = ref(false)
const submitSuccess = ref('')
const submitError = ref('')

const myTickets = ref([])
const isLoadingTickets = ref(false)

async function fetchMyTickets() {
  if (!isAuthenticated.value) {
    myTickets.value = []
    return
  }
  isLoadingTickets.value = true
  try {
    const res = await api.get('/support/tickets', { skipDedup: true })
    myTickets.value = Array.isArray(res?.data?.tickets) ? res.data.tickets : []
  } catch {
    myTickets.value = []
  } finally {
    isLoadingTickets.value = false
  }
}

watch(
  () => props.isOpen,
  (open) => {
    if (open) {
      submitSuccess.value = ''
      submitError.value = ''
      if (isAuthenticated.value) {
        fetchMyTickets()
      }
    }
  },
)

async function handleSubmitTicket() {
  if (isSubmitting.value) return
  submitError.value = ''
  submitSuccess.value = ''

  if (!subject.value.trim() || !message.value.trim()) {
    submitError.value = 'Please fill in both Subject and Message.'
    return
  }

  isSubmitting.value = true
  try {
    const res = await api.post('/support/tickets', {
      category: category.value,
      subject: subject.value.trim(),
      message: message.value.trim(),
    })
    if (res?.data) {
      myTickets.value.unshift(res.data)
    }
    subject.value = ''
    message.value = ''
    submitSuccess.value =
      res?.message || 'Support request submitted! An administrator will review it shortly.'
  } catch (err) {
    submitError.value = err?.message || 'Unable to submit support ticket right now.'
  } finally {
    isSubmitting.value = false
  }
}

function handleSignInToSupport() {
  emit('close')
  openLoginModal()
}
</script>

<template>
  <BaseModal
    :is-open="isOpen"
    title="Help &amp; Support Center"
    max-width="620px"
    @close="emit('close')"
  >
    <div class="help-body">
      <div class="help-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          class="help-tab"
          :class="{ active: activeSubTab === 'contact' }"
          @click="activeSubTab = 'contact'"
        >
          ✉️ Contact Canteen Admin
        </button>
        <button
          v-if="isAuthenticated"
          type="button"
          role="tab"
          class="help-tab"
          :class="{ active: activeSubTab === 'tickets' }"
          @click="activeSubTab = 'tickets'"
        >
          📋 My Requests ({{ myTickets.length }})
        </button>
      </div>

      <!-- Contact Admin / Submit Ticket -->
      <div v-if="activeSubTab === 'contact'" class="help-panel">
        <div v-if="!isAuthenticated" class="guest-notice">
          <p>Sign in with your Canteena account to submit and track support requests directly.</p>
          <BaseButton variant="primary" size="sm" @click="handleSignInToSupport"
            >Sign In</BaseButton
          >
        </div>

        <form v-else class="ticket-form" @submit.prevent="handleSubmitTicket">
          <p v-if="submitError" class="alert-err" role="alert">{{ submitError }}</p>
          <p v-if="submitSuccess" class="alert-ok" role="status">{{ submitSuccess }}</p>

          <div class="form-group">
            <label for="supportCategory">Topic Category</label>
            <select id="supportCategory" v-model="category" class="help-input">
              <option value="order_issue">Order Issue / Queue Status</option>
              <option value="payment">GCash / Counter Payment</option>
              <option value="menu">Menu / Stock Inquiry</option>
              <option value="account">Account &amp; Password Help</option>
              <option value="general">General Feedback / Assistance</option>
            </select>
          </div>

          <div class="form-group">
            <label for="supportSubject">Subject *</label>
            <input
              id="supportSubject"
              v-model="subject"
              type="text"
              class="help-input"
              placeholder="e.g., Need help verifying Queue #004 GCash payment"
              maxlength="160"
              required
            />
          </div>

          <div class="form-group">
            <label for="supportMessage">Details *</label>
            <textarea
              id="supportMessage"
              v-model="message"
              rows="4"
              class="help-input"
              placeholder="Describe what happened or how the canteen admin can assist you..."
              maxlength="2000"
              required
            ></textarea>
          </div>

          <div class="form-actions">
            <BaseButton type="submit" variant="primary" size="md" :disabled="isSubmitting">
              {{ isSubmitting ? 'Sending...' : 'Send Support Request' }}
            </BaseButton>
          </div>
        </form>
      </div>

      <!-- User's Ticket History -->
      <div v-else class="help-panel">
        <div v-if="isLoadingTickets" class="empty-note">Loading your support requests...</div>
        <div v-else-if="myTickets.length === 0" class="empty-note">
          You have not submitted any support requests yet.
        </div>
        <div v-else class="tickets-list">
          <article v-for="t in myTickets" :key="t.id" class="ticket-card">
            <div class="ticket-top">
              <strong>{{ t.subject }}</strong>
              <BaseBadge
                :variant="
                  t.status === 'resolved'
                    ? 'ready'
                    : t.status === 'in_progress'
                      ? 'preparing'
                      : 'pending'
                "
              >
                {{ t.status.replace('_', ' ') }}
              </BaseBadge>
            </div>
            <p class="ticket-meta">{{ t.category.replace('_', ' ') }} • {{ t.created_at }}</p>
            <p class="ticket-msg">{{ t.message }}</p>
            <div v-if="t.admin_reply" class="admin-reply-box">
              <strong>Admin Reply:</strong>
              <p>{{ t.admin_reply }}</p>
            </div>
          </article>
        </div>
      </div>
    </div>

    <template #footer>
      <BaseButton variant="ghost" size="md" @click="emit('close')">Close</BaseButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.help-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.help-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 4px;
  border-radius: var(--radius-md);
  background-color: var(--color-bg-subtle);
  border: 1px solid var(--color-border-subtle);
}

.help-tab {
  min-height: 44px;
  border: none;
  background: transparent;
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  font-size: 13px;
  font-weight: 700;
  color: var(--color-text-secondary);
  cursor: pointer;
}

.help-tab.active {
  background-color: var(--color-bg-surface);
  color: var(--color-primary-base);
  box-shadow: var(--shadow-subtle);
}

.guest-notice {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-3);
  padding: var(--space-4);
  border-radius: var(--radius-md);
  background-color: var(--color-bg-subtle);
  border: 1px solid var(--color-border-default);
  font-size: 13px;
  color: var(--color-text-secondary);
}

.ticket-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.form-group label {
  font-size: 13px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.help-input {
  width: 100%;
  min-height: 44px;
  padding: 9px 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  background-color: var(--color-bg-subtle);
  color: var(--color-text-primary);
  font-size: 16px;
  font-family: inherit;
}

.help-input:focus {
  outline: none;
  border-color: var(--color-primary-base);
  background-color: var(--color-bg-surface);
}

.alert-err {
  margin: 0;
  padding: 8px 12px;
  border-radius: var(--radius-md);
  background-color: var(--status-danger-bg);
  color: var(--status-danger-text);
  font-size: 13px;
  font-weight: 600;
}

.alert-ok {
  margin: 0;
  padding: 8px 12px;
  border-radius: var(--radius-md);
  background-color: var(--status-ready-bg);
  color: var(--status-ready-text);
  font-size: 13px;
  font-weight: 600;
}

.tickets-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.ticket-card {
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background-color: var(--color-bg-subtle);
  border: 1px solid var(--color-border-subtle);
}

.ticket-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-2);
}

.ticket-top strong {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  margin: 0;
  font-size: 14px;
  color: var(--color-text-primary);
}

.ticket-meta {
  margin: 4px 0;
  font-size: 11.5px;
  text-transform: capitalize;
  color: var(--color-text-muted);
}

.ticket-msg {
  margin: 4px 0 0 0;
  font-size: 13px;
  color: var(--color-text-secondary);
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.admin-reply-box {
  margin-top: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-sm);
  background-color: var(--color-bg-surface);
  border-left: 3px solid var(--status-ready-accent);
  font-size: 13px;
  color: var(--color-text-primary);
}

.admin-reply-box p {
  margin: 2px 0 0 0;
  overflow-wrap: anywhere;
}

.empty-note {
  text-align: center;
  padding: var(--space-6);
  color: var(--color-text-muted);
  font-size: 13.5px;
}
</style>
