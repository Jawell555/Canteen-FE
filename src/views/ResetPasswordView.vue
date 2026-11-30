<script setup>
import { ref, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BaseButton from '../components/common/BaseButton.vue'
import BaseAlert from '../components/common/BaseAlert.vue'
import { useAuth } from '../composables/useAuth'

const route = useRoute()
const router = useRouter()
const { resetPassword, isLoading } = useAuth()

const token = computed(() => String(route.query.token || '').trim())
const email = computed(() => String(route.query.email || '').trim().toLowerCase())
const hasValidLinkParams = computed(() => Boolean(token.value && email.value))

const password = ref('')
const confirmPassword = ref('')
const errorMessage = ref('')
const successMessage = ref('')
const isCompleted = ref(false)

function extractApiError(err, fallback) {
  if (err?.errors && Object.keys(err.errors).length > 0) {
    const firstKey = Object.keys(err.errors)[0]
    return err.errors[firstKey][0] || err.message || fallback
  }
  return err?.message || fallback
}

async function handleResetPassword() {
  errorMessage.value = ''
  successMessage.value = ''

  if (!hasValidLinkParams.value) {
    errorMessage.value = 'This password reset link is invalid or incomplete. Please request a new one.'
    return
  }

  if (password.value.length < 6) {
    errorMessage.value = 'New password must be at least 6 characters.'
    return
  }

  if (password.value !== confirmPassword.value) {
    errorMessage.value = 'Passwords do not match.'
    return
  }

  try {
    const data = await resetPassword({
      token: token.value,
      email: email.value,
      password: password.value,
      password_confirmation: confirmPassword.value,
    })

    isCompleted.value = true
    password.value = ''
    confirmPassword.value = ''
    successMessage.value =
      data?.message ||
      'Your password has been updated successfully. You can now sign in with your new password.'
  } catch (err) {
    errorMessage.value = extractApiError(
      err,
      'Could not reset password. Your link may have expired.',
    )
  }
}

function goHome() {
  router.push('/')
}
</script>

<template>
  <main class="reset-page">
    <div class="reset-card">
      <div class="reset-header">
        <span class="reset-icon" aria-hidden="true">{{ isCompleted ? '✅' : '🔒' }}</span>
        <h1 class="reset-title">
          {{ isCompleted ? 'Password Updated' : 'Reset Your Password' }}
        </h1>
        <p class="reset-sub">
          <template v-if="isCompleted">
            Your Canteena account password has been changed.
          </template>
          <template v-else-if="hasValidLinkParams">
            Enter and confirm your new password for <strong>{{ email }}</strong>
          </template>
          <template v-else>
            This password reset link is missing required details.
          </template>
        </p>
      </div>

      <BaseAlert
        v-if="!hasValidLinkParams && !isCompleted"
        variant="danger"
        class="mb-4"
      >
        Invalid or incomplete password reset link. Please return to the site and request a new
        confirmation email.
      </BaseAlert>

      <BaseAlert
        v-if="errorMessage"
        variant="danger"
        class="mb-4"
        :dismissible="true"
        @dismiss="errorMessage = ''"
      >
        {{ errorMessage }}
      </BaseAlert>

      <BaseAlert
        v-if="successMessage"
        variant="success"
        class="mb-4"
      >
        {{ successMessage }}
      </BaseAlert>

      <form
        v-if="hasValidLinkParams && !isCompleted"
        class="reset-form"
        @submit.prevent="handleResetPassword"
      >
        <div class="form-group">
          <label for="resetNewPassword" class="form-label">New Password</label>
          <input
            id="resetNewPassword"
            v-model="password"
            type="password"
            class="form-input"
            placeholder="••••••••"
            autocomplete="new-password"
            required
            minlength="6"
            @input="errorMessage = ''"
          />
        </div>

        <div class="form-group">
          <label for="resetConfirmPassword" class="form-label">Confirm New Password</label>
          <input
            id="resetConfirmPassword"
            v-model="confirmPassword"
            type="password"
            class="form-input"
            placeholder="••••••••"
            autocomplete="new-password"
            required
            minlength="6"
            @input="errorMessage = ''"
          />
        </div>

        <BaseButton
          variant="primary"
          block
          size="lg"
          type="submit"
          class="mt-4"
          :loading="isLoading"
        >
          {{ isLoading ? 'Updating Password...' : 'Update Password' }}
        </BaseButton>
      </form>

      <div class="reset-footer">
        <BaseButton
          :variant="isCompleted || !hasValidLinkParams ? 'primary' : 'ghost'"
          block
          size="md"
          type="button"
          @click="goHome"
        >
          {{ isCompleted ? 'Back to Menu & Sign In' : 'Back to Menu' }}
        </BaseButton>
      </div>
    </div>
  </main>
</template>

<style scoped>
.reset-page {
  min-height: calc(100vh - 140px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-8) var(--space-4);
}

.reset-card {
  width: 100%;
  max-width: 440px;
  background-color: var(--color-bg-surface);
  border-radius: var(--radius-xl);
  border: 1px solid var(--color-border-subtle);
  padding: var(--space-8);
  box-shadow: var(--shadow-elevated);
}

.reset-header {
  text-align: center;
  margin-bottom: var(--space-6);
}

.reset-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: var(--radius-full);
  background-color: var(--color-bg-muted);
  font-size: 24px;
  margin-bottom: var(--space-3);
}

.reset-title {
  margin: 0;
  font-size: var(--text-xl);
  font-weight: 800;
  color: var(--color-text-main);
}

.reset-sub {
  margin: var(--space-1) 0 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
  line-height: 1.5;
  word-break: break-word;
}

.reset-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.form-label {
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-text-main);
}

.form-input {
  width: 100%;
  min-height: 44px;
  padding: 10px 14px;
  font-size: var(--text-base);
  font-family: inherit;
  color: var(--color-text-main);
  background-color: var(--color-bg-muted);
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  transition: all 0.15s ease;
}

.form-input:focus {
  outline: none;
  background-color: var(--color-bg-surface);
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px var(--color-primary-tint);
}

.reset-footer {
  margin-top: var(--space-5);
  padding-top: var(--space-4);
  border-top: 1px solid var(--color-border-subtle);
}

.mb-4 {
  margin-bottom: var(--space-4);
}

.mt-4 {
  margin-top: var(--space-2);
}

@media (max-width: 480px) {
  .reset-card {
    padding: var(--space-6) var(--space-4);
  }
}
</style>
