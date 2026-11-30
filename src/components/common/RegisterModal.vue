<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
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

const emit = defineEmits(['close', 'switch-to-login'])

const router = useRouter()
const { sendRegistrationOtp, register, forgotPassword, isLoading } = useAuth()

const step = ref('details') // 'details' | 'otp' | 'forgot'
const name = ref('')
const email = ref('')
const phoneNumber = ref('')
const password = ref('')
const confirmPassword = ref('')
const forgotEmail = ref('')
const forgotSent = ref(false)
const otpDigits = ref(['', '', '', '', '', ''])
const otpInputs = ref([])
const resendCooldown = ref(0)
const errorMessage = ref('')
const successMessage = ref('')

let cooldownTimer = null
let redirectTimer = null

const otpCode = computed(() => otpDigits.value.join(''))
const isOtpComplete = computed(() => /^\d{6}$/.test(otpCode.value))
const formattedCooldown = computed(() => {
  const mins = Math.floor(resendCooldown.value / 60)
  const secs = resendCooldown.value % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
})

function stopTimers() {
  if (cooldownTimer) {
    clearInterval(cooldownTimer)
    cooldownTimer = null
  }
  if (redirectTimer) {
    clearTimeout(redirectTimer)
    redirectTimer = null
  }
}

function startResendCooldown(seconds = 60) {
  if (cooldownTimer) {
    clearInterval(cooldownTimer)
    cooldownTimer = null
  }
  resendCooldown.value = Math.max(0, Number(seconds) || 0)
  if (resendCooldown.value <= 0) return

  cooldownTimer = setInterval(() => {
    if (resendCooldown.value <= 1) {
      resendCooldown.value = 0
      clearInterval(cooldownTimer)
      cooldownTimer = null
    } else {
      resendCooldown.value -= 1
    }
  }, 1000)
}

function resetModalState() {
  stopTimers()
  step.value = 'details'
  forgotEmail.value = ''
  forgotSent.value = false
  otpDigits.value = ['', '', '', '', '', '']
  resendCooldown.value = 0
  errorMessage.value = ''
  successMessage.value = ''
}

function handleClose() {
  resetModalState()
  emit('close')
}

function handleSwitchToLogin() {
  resetModalState()
  emit('switch-to-login')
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
      resetModalState()
    }
  },
)

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown)
})

onUnmounted(() => {
  stopTimers()
  window.removeEventListener('keydown', handleKeyDown)
  if (!document.querySelector('.modal-backdrop')) {
    document.body.style.overflow = ''
  }
})

function buildPayload() {
  return {
    name: name.value.trim(),
    email: email.value.trim().toLowerCase(),
    phone_number: phoneNumber.value.trim() || null,
    password: password.value,
    password_confirmation: confirmPassword.value,
  }
}

function extractApiError(err, fallback) {
  if (err?.errors && Object.keys(err.errors).length > 0) {
    const firstKey = Object.keys(err.errors)[0]
    return err.errors[firstKey][0] || err.message || fallback
  }
  return err?.message || fallback
}

async function focusOtpBox(index) {
  await nextTick()
  const el = otpInputs.value[index]
  if (el) {
    el.focus()
    el.select()
  }
}

async function handleSendOtp() {
  errorMessage.value = ''
  successMessage.value = ''

  const trimmedName = name.value.trim()
  const trimmedEmail = email.value.trim()

  if (!trimmedName) {
    errorMessage.value = 'Please enter your full name.'
    return
  }

  if (!trimmedEmail || !trimmedEmail.includes('@')) {
    errorMessage.value = 'Please enter a valid email address for verification.'
    return
  }

  if (password.value.length < 6) {
    errorMessage.value = 'Password must be at least 6 characters.'
    return
  }

  if (password.value !== confirmPassword.value) {
    errorMessage.value = 'Passwords do not match.'
    return
  }

  try {
    const data = await sendRegistrationOtp(buildPayload())
    otpDigits.value = ['', '', '', '', '', '']
    step.value = 'otp'
    startResendCooldown(data?.resend_cooldown_seconds || 60)
    successMessage.value = `A 6-digit verification code has been sent to ${data?.email || trimmedEmail}. Check your spam folder.`
    await focusOtpBox(0)
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Could not send verification code. Please try again.')
  }
}

async function handleResendOtp() {
  if (resendCooldown.value > 0 || isLoading.value) return
  errorMessage.value = ''
  successMessage.value = ''

  try {
    const data = await sendRegistrationOtp(buildPayload())
    otpDigits.value = ['', '', '', '', '', '']
    startResendCooldown(data?.resend_cooldown_seconds || 60)
    successMessage.value = 'A fresh verification code was sent to your email.'
    await focusOtpBox(0)
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Could not resend verification code.')
  }
}

function handleBackToDetails() {
  errorMessage.value = ''
  successMessage.value = ''
  forgotSent.value = false
  otpDigits.value = ['', '', '', '', '', '']
  step.value = 'details'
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

async function handleSendForgotPassword() {
  if (resendCooldown.value > 0 && forgotSent.value) return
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
    startResendCooldown(data?.resend_cooldown_seconds || 60)
    successMessage.value = `A password reset confirmation link has been sent to ${data?.email || trimmedEmail}. Open the link in your email to set a new password.`
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Could not send password reset email. Please try again.')
  }
}

function handleOtpInput(index, event) {
  errorMessage.value = ''
  const raw = event.target.value.replace(/\D/g, '')

  if (!raw) {
    otpDigits.value[index] = ''
    return
  }

  // Handle multi-character input / autofill into a single box
  if (raw.length > 1) {
    const chars = raw.slice(0, 6).split('')
    const next = ['', '', '', '', '', '']
    chars.forEach((ch, idx) => {
      next[idx] = ch
    })
    otpDigits.value = next
    const targetIdx = Math.min(chars.length, 5)
    focusOtpBox(targetIdx)
    return
  }

  otpDigits.value[index] = raw
  if (index < 5) {
    focusOtpBox(index + 1)
  }
}

function handleOtpKeyDown(index, event) {
  if (event.key === 'Backspace') {
    if (otpDigits.value[index]) {
      otpDigits.value[index] = ''
    } else if (index > 0) {
      otpDigits.value[index - 1] = ''
      focusOtpBox(index - 1)
    }
    event.preventDefault()
  } else if (event.key === 'ArrowLeft' && index > 0) {
    focusOtpBox(index - 1)
    event.preventDefault()
  } else if (event.key === 'ArrowRight' && index < 5) {
    focusOtpBox(index + 1)
    event.preventDefault()
  }
}

function handleOtpPaste(event) {
  const pasted = (event.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6)
  if (!pasted) return

  event.preventDefault()
  errorMessage.value = ''
  const next = ['', '', '', '', '', '']
  pasted.split('').forEach((ch, idx) => {
    next[idx] = ch
  })
  otpDigits.value = next
  focusOtpBox(Math.min(pasted.length, 5))
}

async function handleVerifyAndRegister() {
  errorMessage.value = ''
  successMessage.value = ''

  if (!isOtpComplete.value) {
    errorMessage.value = 'Please enter the full 6-digit verification code.'
    return
  }

  try {
    const data = await register({
      ...buildPayload(),
      otp: otpCode.value,
    })

    stopTimers()
    successMessage.value = data?.message || 'Registration successful! Welcome to Canteena.'

    name.value = ''
    email.value = ''
    password.value = ''
    confirmPassword.value = ''
    otpDigits.value = ['', '', '', '', '', '']

    redirectTimer = setTimeout(() => {
      handleClose()
      router.push('/profile')
    }, 1000)
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Invalid or expired verification code.')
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
        aria-labelledby="registerModalTitle"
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
            <span class="login-icon" aria-hidden="true">
              {{ step === 'otp' ? '✉️' : step === 'forgot' ? '🔑' : '📝' }}
            </span>
            <h2 id="registerModalTitle" class="login-title">
              {{
                step === 'otp'
                  ? 'Verify Your Email'
                  : step === 'forgot'
                    ? 'Forgot Password'
                    : 'Create Your Account'
              }}
            </h2>
            <p class="login-sub">
              {{
                step === 'otp'
                  ? `Enter the 6-digit code sent to ${email.trim().toLowerCase()}`
                  : step === 'forgot'
                    ? 'Enter your email address to receive a password reset confirmation link'
                    : 'Register to place orders and track your meals'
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

          <form class="login-form" @submit.prevent="handleRegister">
            <div class="form-group">
              <label for="registerName" class="form-label">Full Name</label>
              <input
                id="registerName"
                v-model="name"
                type="text"
                class="form-input"
                placeholder="e.g., Maria Santos"
                required
              />
            </div>

            <div class="form-group">
              <label for="registerEmail" class="form-label">Email Address</label>
              <input
                id="registerEmail"
                v-model="email"
                type="email"
                autocomplete="email"
                class="form-input"
                placeholder="e.g., maria@example.com"
                required
              />
            </div>

            <div class="form-group">
              <label for="registerPassword" class="form-label">Password</label>
              <PasswordInput
                id="registerPassword"
                v-model="password"
                placeholder="••••••••"
                required
                minlength="6"
              />
            </div>

            <div class="form-group">
              <label for="registerConfirmPassword" class="form-label">Confirm Password</label>
              <PasswordInput
                id="registerConfirmPassword"
                v-model="confirmPassword"
                placeholder="••••••••"
                required
                minlength="6"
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
              <div class="form-group">
                <label for="registerName" class="form-label">Full Name</label>
                <input
                  id="registerName"
                  v-model="name"
                  type="text"
                  class="form-input"
                  placeholder="e.g., Maria Santos"
                  autocomplete="name"
                  required
                  @input="errorMessage = ''"
                />
              </div>

              <div class="form-group">
                <label for="registerEmail" class="form-label">Email Address</label>
                <input
                  id="registerEmail"
                  v-model="email"
                  type="email"
                  class="form-input"
                  placeholder="e.g., maria@example.com"
                  autocomplete="email"
                  required
                  @input="errorMessage = ''"
                />
              </div>

              <div class="form-group">
                <label for="registerPhone" class="form-label">Mobile Number (Optional)</label>
                <input
                  id="registerPhone"
                  v-model="phoneNumber"
                  type="tel"
                  class="form-input"
                  placeholder="e.g., 09170000003"
                  autocomplete="tel"
                  maxlength="30"
                  @input="errorMessage = ''"
                />
              </div>

              <div class="form-group">
                <label for="registerPassword" class="form-label">Password</label>
                <input
                  id="registerPassword"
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
                <label for="registerConfirmPassword" class="form-label">Confirm Password</label>
                <input
                  id="registerConfirmPassword"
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
                {{ isLoading ? 'Sending Code...' : 'Send Verification Code' }}
              </BaseButton>

              <div class="forgot-link-row">
                <button
                  type="button"
                  class="text-action-btn"
                  @click="openForgotPassword"
                >
                  Forgot Password?
                </button>
              </div>
            </form>

            <form
              v-else-if="step === 'forgot'"
              key="forgot-form"
              class="login-form"
              @submit.prevent="handleSendForgotPassword"
            >
              <div class="form-group">
                <label for="registerForgotEmail" class="form-label">Email Address</label>
                <input
                  id="registerForgotEmail"
                  v-model="forgotEmail"
                  type="email"
                  class="form-input"
                  placeholder="e.g., maria@example.com"
                  autocomplete="email"
                  required
                  @input="
                    () => {
                      errorMessage = ''
                      forgotSent = false
                    }
                  "
                />
              </div>

              <div class="otp-actions-row">
                <button
                  type="button"
                  class="text-action-btn"
                  :disabled="isLoading"
                  @click="handleBackToDetails"
                >
                  ← Back to Sign Up
                </button>

                <span
                  v-if="forgotSent && resendCooldown > 0"
                  class="text-action-btn tabular-nums"
                >
                  Resend in {{ formattedCooldown }}
                </span>
              </div>

              <BaseButton
                variant="primary"
                block
                size="lg"
                type="submit"
                class="mt-2"
                :disabled="forgotSent && resendCooldown > 0"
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

            <form
              v-else
              key="otp-form"
              class="login-form"
              @submit.prevent="handleVerifyAndRegister"
            >
              <div class="form-group">
                <label id="registerOtpLabel" class="form-label">6-Digit Verification Code</label>
                <div
                  class="otp-grid"
                  role="group"
                  aria-labelledby="registerOtpLabel"
                  @paste="handleOtpPaste"
                >
                  <input
                    v-for="(_, index) in otpDigits"
                    :key="index"
                    :ref="
                      (el) => {
                        if (el) otpInputs[index] = el
                      }
                    "
                    :value="otpDigits[index]"
                    type="text"
                    inputmode="numeric"
                    pattern="[0-9]*"
                    maxlength="6"
                    :autocomplete="index === 0 ? 'one-time-code' : 'off'"
                    :aria-label="`Verification code digit ${index + 1}`"
                    class="otp-box tabular-nums"
                    @input="handleOtpInput(index, $event)"
                    @keydown="handleOtpKeyDown(index, $event)"
                  />
                </div>
              </div>

              <div class="otp-actions-row">
                <button
                  type="button"
                  class="text-action-btn"
                  :disabled="isLoading"
                  @click="handleBackToDetails"
                >
                  ← Edit Email
                </button>

                <button
                  type="button"
                  class="text-action-btn tabular-nums"
                  :disabled="resendCooldown > 0 || isLoading"
                  @click="handleResendOtp"
                >
                  {{ resendCooldown > 0 ? `Resend in ${formattedCooldown}` : 'Resend Code' }}
                </button>
              </div>

              <BaseButton
                variant="primary"
                block
                size="lg"
                type="submit"
                class="mt-2"
                :disabled="!isOtpComplete"
                :loading="isLoading"
              >
                {{ isLoading ? 'Verifying...' : 'Verify & Create Account' }}
              </BaseButton>
            </form>
          </Transition>

          <div class="modal-footer-nav">
            <p class="switch-prompt">
              Already have an account?
              <button type="button" class="switch-btn" @click="handleSwitchToLogin">Sign In</button>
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
  overflow-y: auto;
}

.modal-close-btn {
  position: absolute;
  top: var(--space-3);
  right: var(--space-3);
  min-width: 44px;
  min-height: 44px;
  background: transparent;
  border: none;
  font-size: 26px;
  line-height: 1;
  color: var(--color-text-secondary);
  cursor: pointer;
  border-radius: var(--radius-sm);
  transition:
    opacity 0.15s ease-out,
    transform 0.12s ease-out;
  display: flex;
  align-items: center;
  justify-content: center;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}

@media (hover: hover) {
  .modal-close-btn:hover {
    background-color: var(--color-bg-subtle);
    color: var(--color-text-primary);
  }
}

.modal-close-btn:active {
  transform: scale(0.95);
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
  word-break: break-word;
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
  min-height: 44px;
  padding: 10px 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  font-size: 16px;
  background-color: var(--color-bg-subtle);
  outline: none;
  transition: border-color 0.15s ease-out;
}

.form-input:focus {
  border-color: var(--color-primary-base);
  background-color: var(--color-bg-surface);
}

.otp-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
}

.otp-box {
  width: 100%;
  min-height: 52px;
  text-align: center;
  font-size: 20px;
  font-weight: 800;
  color: var(--color-text-primary);
  background-color: var(--color-bg-subtle);
  border: 1.5px solid var(--color-border-default);
  border-radius: var(--radius-md);
  outline: none;
  transition:
    border-color 0.15s ease-out,
    transform 0.12s ease-out;
  touch-action: manipulation;
}

.otp-box:focus {
  border-color: var(--color-primary-base);
  background-color: var(--color-bg-surface);
  transform: translateY(-1px);
}

.tabular-nums {
  font-variant-numeric: tabular-nums;
  font-feature-settings: 'tnum';
}

.otp-actions-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.text-action-btn {
  min-height: 44px;
  padding: 6px 4px;
  background: none;
  border: none;
  color: var(--color-primary-base);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  transition:
    opacity 0.15s ease-out,
    transform 0.12s ease-out;
}

.text-action-btn:disabled {
  color: var(--color-text-secondary);
  opacity: 0.65;
  cursor: not-allowed;
}

@media (hover: hover) {
  .text-action-btn:not(:disabled):hover {
    color: var(--color-primary-dark);
    text-decoration: underline;
  }
}

.text-action-btn:not(:disabled):active {
  transform: scale(0.97);
}

.mb-4 {
  margin-bottom: var(--space-4);
}

.mt-2 {
  margin-top: var(--space-2);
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
  min-height: 44px;
  background: none;
  border: none;
  color: var(--color-primary-base);
  font-weight: 700;
  font-size: 13px;
  cursor: pointer;
  padding: 0 6px;
  text-decoration: underline;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  transition: opacity 0.15s ease-out;
}

@media (hover: hover) {
  .switch-btn:hover {
    color: var(--color-primary-dark);
  }
}

.forgot-link-row {
  display: flex;
  justify-content: center;
  margin-top: var(--space-1);
}

/* Transitions (< 300ms, GPU composited only) */
.modal-fade-enter-active,
.modal-fade-leave-active {
  transition: opacity 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}

.modal-fade-enter-from,
.modal-fade-leave-to {
  opacity: 0;
}

.modal-fade-enter-active .login-card,
.modal-fade-leave-active .login-card {
  transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}

.modal-fade-enter-from .login-card,
.modal-fade-leave-to .login-card {
  transform: scale(0.96);
}

.step-slide-enter-active,
.step-slide-leave-active {
  transition:
    opacity 0.18s cubic-bezier(0.16, 1, 0.3, 1),
    transform 0.18s cubic-bezier(0.16, 1, 0.3, 1);
}

.step-slide-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.step-slide-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

@media (max-width: 480px) {
  .login-card {
    padding: var(--space-6) var(--space-4);
  }

  .otp-grid {
    gap: 6px;
  }

  .otp-box {
    min-height: 48px;
    font-size: 18px;
  }
}
</style>
