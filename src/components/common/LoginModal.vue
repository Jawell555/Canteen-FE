<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import BaseButton from './BaseButton.vue'
import BaseAlert from './BaseAlert.vue'
import PasswordInput from './PasswordInput.vue'
import { useAuth } from '../../composables/useAuth'

const props = defineProps({
  isOpen: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['close', 'switch-to-register'])

const router = useRouter()
const { login, logout, forgotPassword, isLoading } = useAuth()

const step = ref('login') // 'login' | 'forgot'
const email = ref('')
const password = ref('')
const forgotEmail = ref('')
const forgotSent = ref(false)
const errorMessage = ref('')
const successMessage = ref('')

function handleClose() {
  step.value = 'login'
  forgotSent.value = false
  errorMessage.value = ''
  successMessage.value = ''
  emit('close')
}

function handleSwitchToRegister() {
  step.value = 'login'
  forgotSent.value = false
  errorMessage.value = ''
  successMessage.value = ''
  emit('switch-to-register')
}

function openForgotPassword() {
  errorMessage.value = ''
  successMessage.value = ''
  forgotSent.value = false
  if (!forgotEmail.value && email.value.trim()) {
    forgotEmail.value = email.value.trim().toLowerCase()
  }
  step.value = 'forgot'
}

function backToLogin() {
  errorMessage.value = ''
  successMessage.value = ''
  forgotSent.value = false
  step.value = 'login'
}

async function handleSendForgotPassword() {
  errorMessage.value = ''
  successMessage.value = ''

  const trimmedEmail = forgotEmail.value.trim().toLowerCase()
  if (!trimmedEmail || !trimmedEmail.includes('@')) {
    errorMessage.value = 'Please enter your registered email address.'
    return
  }

  try {
    const data = await forgotPassword(trimmedEmail)
    forgotSent.value = true
    successMessage.value = `A password reset confirmation link has been sent to ${data?.email || trimmedEmail}. Open the link in your email to set a new password.`
  } catch (err) {
    errorMessage.value = err?.message || 'Could not send password reset email.'
  }
}

function handleKeyDown(e) {
  if (e.key === 'Escape' && props.isOpen) {
    handleClose()
  }
}

watch(
  () => props.isOpen,
  (val) => {
    if (val) {
      document.body.style.overflow = 'hidden'
    } else {
      setTimeout(() => {
        if (!document.querySelector('.modal-backdrop')) {
          document.body.style.overflow = ''
        }
      }, 250)
      errorMessage.value = ''
    }
  },
)

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown)
  if (!document.querySelector('.modal-backdrop')) {
    document.body.style.overflow = ''
  }
})

async function handleLogin() {
  errorMessage.value = ''
  try {
    const data = await login({
      email: email.value.trim(),
      password: password.value,
    })

    const role = data?.user?.role
    if (role === 'staff') {
      await logout({ clearCartOnLogout: false })
      errorMessage.value = 'This is a Staff account. Please log in through the Staff Portal.'
      return
    }
    if (role === 'admin') {
      await logout({ clearCartOnLogout: false })
      errorMessage.value =
        'This is an Administrator account. Please log in through the Admin Portal.'
      return
    }
    if (role !== 'customer') {
      await logout({ clearCartOnLogout: false })
      errorMessage.value = 'Access restricted. Please log in through the appropriate portal.'
      return
    }

    email.value = ''
    password.value = ''
    handleClose()
    router.push('/profile')
  } catch (err) {
    errorMessage.value = err.message || 'Invalid email or password.'
  }
}
</script>

<template>
  <Teleport to="body">
    <Transition name="modal-fade">
      <div
        v-if="isOpen"
        class="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="loginModalTitle"
        @click.self="handleClose"
      >
        <div class="login-card">
          <button
            type="button"
            class="modal-close-btn"
            aria-label="Close modal"
            @click="handleClose"
          >
            &times;
          </button>

          <div class="login-header">
            <span class="login-icon" aria-hidden="true">{{ step === 'forgot' ? '🔑' : '👤' }}</span>
            <h2 id="loginModalTitle" class="login-title">
              {{ step === 'forgot' ? 'Forgot Password' : 'Customer Sign In' }}
            </h2>
            <p class="login-sub">
              {{
                step === 'forgot'
                  ? 'Enter your email address to receive a password reset confirmation link'
                  : 'Sign in to track orders and view your account'
              }}
            </p>
          </div>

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
            :dismissible="true"
            @dismiss="successMessage = ''"
          >
            {{ successMessage }}
          </BaseAlert>

          <form v-if="step === 'login'" class="login-form" @submit.prevent="handleLogin">
            <div class="form-group">
              <label for="customerLoginEmail" class="form-label">Email Address</label>
              <input
                id="customerLoginEmail"
                v-model="email"
                type="email"
                class="form-input"
                placeholder="customer@canteen.local"
                required
                @input="errorMessage = ''"
              />
            </div>

            <div class="form-group">
              <label for="customerLoginPassword" class="form-label">Password</label>
              <PasswordInput
                id="customerLoginPassword"
                v-model="password"
                placeholder="••••••••"
                required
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
              {{ isLoading ? 'Signing In...' : 'Sign In' }}
            </BaseButton>

            <div class="forgot-link-row">
              <button type="button" class="text-action-btn" @click="openForgotPassword">
                Forgot Password?
              </button>
            </div>
          </form>

          <form v-else class="login-form" @submit.prevent="handleSendForgotPassword">
            <div class="form-group">
              <label for="customerForgotEmail" class="form-label">Email Address</label>
              <input
                id="customerForgotEmail"
                v-model="forgotEmail"
                type="email"
                class="form-input"
                placeholder="customer@canteen.local"
                required
                @input="
                  () => {
                    errorMessage = ''
                    forgotSent = false
                  }
                "
              />
            </div>

            <div class="forgot-actions-row">
              <button
                type="button"
                class="text-action-btn"
                :disabled="isLoading"
                @click="backToLogin"
              >
                ← Back to Sign In
              </button>
            </div>

            <BaseButton
              variant="primary"
              block
              size="lg"
              type="submit"
              class="mt-2"
              :loading="isLoading"
            >
              {{
                isLoading
                  ? 'Sending Reset Link...'
                  : forgotSent
                    ? 'Resend Reset Link'
                    : 'Send Confirmation Link'
              }}
            </BaseButton>
          </form>

          <div class="modal-footer-nav">
            <p class="switch-prompt">
              Don't have an account?
              <button type="button" class="switch-btn" @click="handleSwitchToRegister">
                Sign Up
              </button>
            </p>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-4);
  background-color: rgba(28, 25, 23, 0.6);
  backdrop-filter: blur(4px);
}

.login-card {
  position: relative;
  width: 100%;
  max-width: 420px;
  background-color: var(--color-bg-surface);
  border-radius: var(--radius-xl);
  border: 1px solid var(--color-border-subtle);
  padding: var(--space-8);
  box-shadow: var(--shadow-elevated);
  max-height: 90vh;
  max-height: 90dvh;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.modal-close-btn {
  position: absolute;
  top: var(--space-3);
  right: var(--space-3);
  background: transparent;
  border: none;
  font-size: 26px;
  line-height: 1;
  color: var(--color-text-secondary);
  cursor: pointer;
  min-width: 44px;
  min-height: 44px;
  padding: 4px 8px;
  border-radius: var(--radius-sm);
  transition:
    background-color 0.15s ease-out,
    color 0.15s ease-out;
  display: flex;
  align-items: center;
  justify-content: center;
}

@media (hover: hover) and (pointer: fine) {
  .modal-close-btn:hover {
    background-color: var(--color-bg-subtle);
    color: var(--color-text-primary);
  }
}

.login-header {
  text-align: center;
  margin-bottom: var(--space-6);
}

.login-icon {
  font-size: 36px;
  display: block;
  margin-bottom: var(--space-2);
}

.login-title {
  font-size: 22px;
  font-weight: 800;
  color: var(--color-text-primary);
}

.login-sub {
  font-size: 13px;
  color: var(--color-text-secondary);
  margin-top: 4px;
}

.login-form {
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
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary);
}

.form-input {
  width: 100%;
  min-height: 44px;
  padding: 10px 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  font-size: 16px;
  background-color: var(--color-bg-subtle);
  outline: none;
  transition: border-color 0.15s ease;
}

.form-input:focus {
  border-color: var(--color-primary-base);
  background-color: var(--color-bg-surface);
}

.mb-4 {
  margin-bottom: var(--space-4);
}

.mt-4 {
  margin-top: var(--space-4);
}

.modal-footer-nav {
  margin-top: var(--space-6);
  text-align: center;
  border-top: 1px solid var(--color-border-subtle);
  padding-top: var(--space-4);
}

.switch-prompt {
  font-size: 13px;
  color: var(--color-text-secondary);
  margin: 0;
}

.switch-btn {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  background: none;
  border: none;
  color: var(--color-primary-base);
  font-weight: 700;
  font-size: 13px;
  cursor: pointer;
  padding: 0 6px;
  text-decoration: underline;
  transition: color 0.15s ease;
}

@media (hover: hover) and (pointer: fine) {
  .switch-btn:hover {
    color: var(--color-primary-hover);
  }
}

.forgot-link-row {
  display: flex;
  justify-content: center;
  margin-top: var(--space-1);
}

.forgot-actions-row {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  margin-top: var(--space-1);
}

.text-action-btn {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  background: transparent;
  border: none;
  padding: 6px 4px;
  font-size: var(--font-size-sm, 13px);
  font-weight: 600;
  color: var(--color-primary-base);
  cursor: pointer;
}

@media (hover: hover) and (pointer: fine) {
  .text-action-btn:hover:not(:disabled) {
    color: var(--color-primary-hover);
    text-decoration: underline;
  }
}

.text-action-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* Transitions */
.modal-fade-enter-active,
.modal-fade-leave-active {
  transition: opacity 0.2s ease;
}

.modal-fade-enter-from,
.modal-fade-leave-to {
  opacity: 0;
}

.modal-fade-enter-active .login-card,
.modal-fade-leave-active .login-card {
  transition: transform 0.2s ease;
}

.modal-fade-enter-from .login-card,
.modal-fade-leave-to .login-card {
  transform: scale(0.95);
}

@media (max-width: 480px) {
  .login-card {
    padding: var(--space-6) var(--space-4);
  }
}
</style>
