<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { useAuth } from '../composables/useAuth'
import { usePreferences } from '../composables/usePreferences'
import { useNotifications } from '../composables/useNotifications'
import { api } from '../services/api'
import { resolveMediaUrl } from '../services/media'

const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024
const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']

const { user, isAuthenticated, updateUser } = useAuth()
const route = useRoute()
const {
  orderNotifications,
  promotionsNotifications,
  darkMode,
  isSavingPreferences,
  savePreferences,
  openAboutModal,
  openHelpModal,
  openFaqModal,
} = usePreferences()
const { fetchNotifications } = useNotifications()
const preferenceError = ref('')

const roleLabel = computed(() => {
  if (user.value?.role === 'admin') return 'Administrator'
  if (user.value?.role === 'staff') return 'Canteen Staff'
  if (user.value?.role === 'customer') return 'Customer'
  return ''
})

const username = ref(user.value?.name || '')
const phoneNumber = ref(user.value?.phone_number || '')
const previewPhotoUrl = ref(null)
const photoInput = ref(null)
const isEditingProfile = ref(false)
const isUploadingPhoto = ref(false)
const isRemovingPhoto = ref(false)
const isSavingProfile = ref(false)
const profileMessage = ref('')
const profileMessageType = ref('info')

const profilePhoto = computed(
  () => previewPhotoUrl.value || resolveMediaUrl(user.value?.profile_photo_url) || null,
)

function clearPreviewUrl() {
  if (previewPhotoUrl.value) {
    URL.revokeObjectURL(previewPhotoUrl.value)
    previewPhotoUrl.value = null
  }
}

onUnmounted(() => {
  clearPreviewUrl()
})

watch(
  user,
  (currentUser) => {
    if (!isEditingProfile.value) {
      username.value = currentUser?.name || ''
      phoneNumber.value = currentUser?.phone_number || ''
    }
  },
  { immediate: true },
)

onMounted(() => {
  if (route.query.section === 'about') {
    openAboutModal()
  } else if (route.query.section === 'help') {
    openHelpModal()
  } else if (route.query.section === 'faqs') {
    openFaqModal()
  }
})

async function handlePreferenceChange(key, value) {
  preferenceError.value = ''
  try {
    await savePreferences(
      { [key]: Boolean(value) },
      { isAuthenticated: isAuthenticated.value, onUserUpdated: updateUser },
    )
    if (key !== 'darkMode') {
      fetchNotifications()
    }
  } catch (err) {
    preferenceError.value = err?.message || 'Could not save preferences.'
  }
}

const showPasswordModal = ref(false)
const showCurrentPassword = ref(false)
const showNewPassword = ref(false)
const showConfirmPassword = ref(false)
const isChangingPassword = ref(false)

const currentPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const passwordMessage = ref('')
const passwordSuccess = ref(false)

function selectPhoto() {
  if (isUploadingPhoto.value || isRemovingPhoto.value) return
  photoInput.value?.click()
}

function formatUploadError(err, fallback) {
  if (err?.errors?.photo?.[0]) {
    return err.errors.photo[0]
  }
  if (err?.status === 413) {
    return 'The selected image exceeds the 5MB server upload limit.'
  }
  if (err?.status === 0) {
    return 'Unable to reach the server. Please check your connection and try again.'
  }
  return err?.message || fallback
}

async function handlePhotoUpload(event) {
  const file = event.target.files?.[0]
  event.target.value = ''

  if (!file) return

  if (!isAuthenticated.value) {
    profileMessageType.value = 'error'
    profileMessage.value = 'Please sign in to upload a profile photo.'
    return
  }

  if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
    profileMessageType.value = 'error'
    profileMessage.value = 'Please select a valid JPEG, PNG, or WebP image.'
    return
  }

  if (file.size > MAX_PHOTO_SIZE_BYTES) {
    profileMessageType.value = 'error'
    profileMessage.value = 'Image must not exceed 5MB.'
    return
  }

  clearPreviewUrl()
  previewPhotoUrl.value = URL.createObjectURL(file)
  profileMessage.value = ''
  isUploadingPhoto.value = true

  try {
    const formData = new FormData()
    formData.append('photo', file)

    const response = await api.post('/profile/photo', formData)
    if (response?.data?.user) {
      updateUser(response.data.user)
    }

    clearPreviewUrl()
    profileMessageType.value = 'success'
    profileMessage.value = response?.message || 'Profile photo updated successfully.'
  } catch (err) {
    clearPreviewUrl()
    profileMessageType.value = 'error'
    profileMessage.value = formatUploadError(
      err,
      'Failed to upload profile photo. Please try again.',
    )
  } finally {
    isUploadingPhoto.value = false
  }
}

async function handleRemovePhoto() {
  if (!user.value?.profile_photo_url || isUploadingPhoto.value || isRemovingPhoto.value) return

  profileMessage.value = ''
  isRemovingPhoto.value = true

  try {
    const response = await api.delete('/profile/photo')
    if (response?.data?.user) {
      updateUser(response.data.user)
    }
    clearPreviewUrl()
    profileMessageType.value = 'success'
    profileMessage.value = response?.message || 'Profile photo removed.'
  } catch (err) {
    profileMessageType.value = 'error'
    profileMessage.value = formatUploadError(
      err,
      'Failed to remove profile photo. Please try again.',
    )
  } finally {
    isRemovingPhoto.value = false
  }
}

async function saveProfile() {
  const trimmedName = username.value.trim()
  if (!trimmedName) {
    profileMessageType.value = 'error'
    profileMessage.value = 'Username cannot be empty.'
    return
  }

  if (!isAuthenticated.value) {
    profileMessageType.value = 'error'
    profileMessage.value = 'Please sign in to update your profile.'
    return
  }

  profileMessage.value = ''
  isSavingProfile.value = true

  try {
    const response = await api.patch('/profile', {
      name: trimmedName,
      phone_number: phoneNumber.value.trim() || null,
    })
    if (response?.data?.user) {
      updateUser(response.data.user)
    }
    isEditingProfile.value = false
    profileMessageType.value = 'success'
    profileMessage.value = response?.message || 'Profile updated successfully.'
  } catch (err) {
    profileMessageType.value = 'error'
    profileMessage.value =
      err?.errors?.name?.[0] ||
      err?.errors?.phone_number?.[0] ||
      err?.message ||
      'Failed to update profile. Please try again.'
  } finally {
    isSavingProfile.value = false
  }
}

function cancelProfileEdit() {
  username.value = user.value?.name || ''
  phoneNumber.value = user.value?.phone_number || ''
  isEditingProfile.value = false
  profileMessage.value = ''
}

function closePasswordModal() {
  showPasswordModal.value = false
  currentPassword.value = ''
  newPassword.value = ''
  confirmPassword.value = ''
  passwordMessage.value = ''
  passwordSuccess.value = false
}

async function changePassword() {
  passwordMessage.value = ''
  passwordSuccess.value = false

  if (!currentPassword.value || !newPassword.value || !confirmPassword.value) {
    passwordMessage.value = 'Please complete all fields.'
    return
  }

  if (newPassword.value.length < 8) {
    passwordMessage.value = 'New password must be at least 8 characters.'
    return
  }

  if (newPassword.value === currentPassword.value) {
    passwordMessage.value = 'Your new password must be different.'
    return
  }

  if (newPassword.value !== confirmPassword.value) {
    passwordMessage.value = 'New passwords do not match.'
    return
  }

  isChangingPassword.value = true
  try {
    const res = await api.post('/profile/change-password', {
      current_password: currentPassword.value,
      password: newPassword.value,
      password_confirmation: confirmPassword.value,
    })
    passwordMessage.value = res?.message || 'Password updated successfully.'
    passwordSuccess.value = true
    currentPassword.value = ''
    newPassword.value = ''
    confirmPassword.value = ''
  } catch (err) {
    passwordMessage.value = err?.message || 'Failed to update password. Please try again.'
    passwordSuccess.value = false
  } finally {
    isChangingPassword.value = false
  }
}
</script>

<template>
  <div class="settings-page">
    <div class="settings-container">
      <header class="page-heading">
        <h1>Settings</h1>
        <p>Manage your account, security, and preferences.</p>
      </header>

      <!-- PROFILE SETTINGS -->
      <section class="settings-card">
        <div class="section-heading">
          <div class="section-icon">👤</div>
          <div>
            <h2>Profile Information</h2>
            <p>Manage your personal information and profile photo.</p>
          </div>
        </div>

        <div class="profile-content">
          <!-- First Column: Profile Photo -->
          <div class="profile-photo-col">
            <div class="profile-avatar">
              <img v-if="profilePhoto" :src="profilePhoto" alt="Profile photo" />
              <span v-else>{{ username ? username.charAt(0).toUpperCase() : '👤' }}</span>
            </div>

            <div class="photo-actions">
              <button
                type="button"
                class="secondary-button photo-upload-btn"
                :disabled="isUploadingPhoto || isRemovingPhoto"
                @click="selectPhoto"
              >
                <template v-if="isUploadingPhoto">Uploading...</template>
                <template v-else>{{ profilePhoto ? 'Change Photo' : 'Upload Photo' }}</template>
              </button>

              <button
                v-if="user?.profile_photo_url && !isUploadingPhoto"
                type="button"
                class="photo-remove-btn"
                :disabled="isRemovingPhoto"
                @click="handleRemovePhoto"
              >
                {{ isRemovingPhoto ? 'Removing...' : 'Remove Photo' }}
              </button>
            </div>

            <span class="photo-hint">JPG, PNG, or WebP • Max 5MB</span>

            <input
              ref="photoInput"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              @change="handlePhotoUpload"
            />
          </div>

          <!-- Second Column: Account Information -->
          <div class="profile-account-col">
            <div class="account-identity">
              <h3 class="account-username">{{ username || 'User' }}</h3>
              <span v-if="roleLabel" class="role-badge" :class="user?.role">
                {{ roleLabel }}
              </span>
              <p v-if="user?.email" class="account-email">
                <svg
                  class="email-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <rect x="2" y="4" width="20" height="16" rx="2" />
                  <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                </svg>
                <span>{{ user.email }}</span>
              </p>
            </div>

            <div class="form-group username-group">
              <label for="username">Username / Display Name</label>
              <div class="username-row">
                <input
                  id="username"
                  v-model="username"
                  type="text"
                  placeholder="Enter your username"
                  :disabled="!isEditingProfile"
                />

                <div class="profile-actions">
                  <template v-if="!isEditingProfile">
                    <button type="button" class="primary-button" @click="isEditingProfile = true">
                      Edit Profile
                    </button>
                  </template>

                  <template v-else>
                    <button
                      type="button"
                      class="primary-button"
                      :disabled="isSavingProfile"
                      @click="saveProfile"
                    >
                      {{ isSavingProfile ? 'Saving...' : 'Save Changes' }}
                    </button>
                    <button
                      type="button"
                      class="secondary-button"
                      :disabled="isSavingProfile"
                      @click="cancelProfileEdit"
                    >
                      Cancel
                    </button>
                  </template>
                </div>
              </div>
            </div>

            <div class="form-group username-group" style="margin-top: 12px">
              <label for="phoneNumber">Contact / Phone Number</label>
              <input
                id="phoneNumber"
                v-model="phoneNumber"
                type="tel"
                autocomplete="tel"
                placeholder="e.g. 09171234567"
                :disabled="!isEditingProfile"
              />
            </div>

            <p
              v-if="profileMessage"
              :class="{
                'success-message': profileMessageType === 'success',
                'error-message': profileMessageType === 'error',
                'info-message': profileMessageType === 'info',
              }"
            >
              {{ profileMessage }}
            </p>
          </div>
        </div>
      </section>

      <!-- SECURITY SETTINGS -->
      <section class="settings-card">
        <div class="section-heading">
          <div class="section-icon">🔒</div>
          <div>
            <h2>Account Security</h2>
            <p>Protect your account by keeping your password updated.</p>
          </div>
        </div>

        <div class="setting-row">
          <div>
            <h3>Password</h3>
            <p>Change your current account password.</p>
          </div>

          <button class="primary-button" @click="showPasswordModal = true">Change Password</button>
        </div>
      </section>

      <!-- NOTIFICATIONS -->
      <section id="notifications" class="settings-card">
        <div class="section-heading">
          <div class="section-icon">🔔</div>
          <div>
            <h2>Notifications</h2>
            <p>Choose which updates appear in your notification panel.</p>
          </div>
        </div>

        <div class="setting-row">
          <div>
            <h3>Order Updates</h3>
            <p>Receive updates about your order status and payment verification.</p>
          </div>

          <label class="switch">
            <input
              type="checkbox"
              :checked="orderNotifications"
              :disabled="isSavingPreferences"
              @change="handlePreferenceChange('orderNotifications', $event.target.checked)"
            />
            <span class="slider"></span>
          </label>
        </div>

        <div class="setting-row">
          <div>
            <h3>Promotions and Announcements</h3>
            <p>Receive canteen announcements and promotions.</p>
          </div>

          <label class="switch">
            <input
              type="checkbox"
              :checked="promotionsNotifications"
              :disabled="isSavingPreferences"
              @change="handlePreferenceChange('promotionsNotifications', $event.target.checked)"
            />
            <span class="slider"></span>
          </label>
        </div>

        <p v-if="preferenceError" class="error-message" style="margin-top: 10px">
          {{ preferenceError }}
        </p>
      </section>

      <!-- APP PREFERENCES -->
      <section class="settings-card">
        <div class="section-heading">
          <div class="section-icon">⚙️</div>
          <div>
            <h2>App Preferences</h2>
            <p>Customize your application experience across all pages.</p>
          </div>
        </div>

        <div class="setting-row">
          <div>
            <h3>Dark Mode</h3>
            <p>Switch between light and dark appearance.</p>
          </div>

          <label class="switch">
            <input
              type="checkbox"
              :checked="darkMode"
              :disabled="isSavingPreferences"
              @change="handlePreferenceChange('darkMode', $event.target.checked)"
            />
            <span class="slider"></span>
          </label>
        </div>
      </section>

      <!-- HELP AND ABOUT -->
      <section class="settings-card">
        <div class="section-heading">
          <div class="section-icon">❓</div>
          <div>
            <h2>Help and Information</h2>
            <p>Find information about the application or contact the canteen admin.</p>
          </div>
        </div>

        <button type="button" class="setting-row setting-row-btn" @click="openHelpModal">
          <div class="setting-row-text">
            <h3>Help and Support</h3>
            <p>Need assistance? Send a support request to the canteen administrator.</p>
          </div>
          <span class="setting-arrow" aria-hidden="true">›</span>
        </button>

        <button type="button" class="setting-row setting-row-btn" @click="openFaqModal">
          <div class="setting-row-text">
            <h3>FAQs</h3>
            <p>Browse answers to common questions about ordering, payments, and pickup.</p>
          </div>
          <span class="setting-arrow" aria-hidden="true">›</span>
        </button>

        <button type="button" class="setting-row setting-row-btn" @click="openAboutModal">
          <div class="setting-row-text">
            <h3>About Canteena</h3>
            <p>Learn more about the Canteena School Canteen Ordering System.</p>
          </div>
          <span class="setting-arrow" aria-hidden="true">›</span>
        </button>
      </section>
    </div>

    <!-- CHANGE PASSWORD MODAL -->
    <div
      v-if="showPasswordModal"
      class="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="changePasswordModalTitle"
      @click.self="closePasswordModal"
      @keydown.esc="closePasswordModal"
    >
      <section class="password-modal">
        <button
          type="button"
          class="close-button"
          aria-label="Close change password modal"
          @click="closePasswordModal"
        >
          &times;
        </button>

        <div class="modal-heading">
          <div class="section-icon" aria-hidden="true">🔐</div>
          <h2 id="changePasswordModalTitle">Change Password</h2>
          <p>Enter your current password and choose a new one.</p>
        </div>

        <form @submit.prevent="changePassword">
          <div class="form-group">
            <label for="settingsCurrentPassword">Current Password</label>
            <div class="password-input">
              <input
                id="settingsCurrentPassword"
                v-model="currentPassword"
                :type="showCurrentPassword ? 'text' : 'password'"
                placeholder="Enter current password"
                autocomplete="current-password"
              />
              <button type="button" @click="showCurrentPassword = !showCurrentPassword">
                {{ showCurrentPassword ? 'Hide' : 'Show' }}
              </button>
            </div>
          </div>

          <div class="form-group">
            <label for="settingsNewPassword">New Password</label>
            <div class="password-input">
              <input
                id="settingsNewPassword"
                v-model="newPassword"
                :type="showNewPassword ? 'text' : 'password'"
                placeholder="Enter new password"
                autocomplete="new-password"
              />
              <button type="button" @click="showNewPassword = !showNewPassword">
                {{ showNewPassword ? 'Hide' : 'Show' }}
              </button>
            </div>
          </div>

          <div class="form-group">
            <label for="settingsConfirmPassword">Confirm New Password</label>
            <div class="password-input">
              <input
                id="settingsConfirmPassword"
                v-model="confirmPassword"
                :type="showConfirmPassword ? 'text' : 'password'"
                placeholder="Confirm new password"
                autocomplete="new-password"
              />
              <button type="button" @click="showConfirmPassword = !showConfirmPassword">
                {{ showConfirmPassword ? 'Hide' : 'Show' }}
              </button>
            </div>
          </div>

          <p v-if="passwordMessage" :class="passwordSuccess ? 'success-message' : 'error-message'">
            {{ passwordMessage }}
          </p>

          <button type="submit" class="primary-button full-button" :disabled="isChangingPassword">
            {{ isChangingPassword ? 'Updating Password...' : 'Update Password' }}
          </button>

          <button type="button" class="cancel-button" @click="closePasswordModal">Cancel</button>
        </form>
      </section>
    </div>
  </div>
</template>

<style scoped>
.settings-page {
  padding: var(--space-6) var(--space-4);
  color: var(--color-text-primary);
}

.settings-container {
  max-width: 900px;
  margin: 0 auto;
}

.page-heading {
  margin-bottom: var(--space-6);
  padding-bottom: var(--space-4);
  border-bottom: 1px solid var(--color-border-subtle);
}

.page-heading h1 {
  font-size: 26px;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: var(--color-text-primary);
  margin: 0 0 var(--space-1);
}

.page-heading p,
.section-heading p,
.setting-row p,
.photo-details p {
  color: var(--color-text-secondary);
  margin: 0;
  font-size: 14px;
}

.settings-card {
  background-color: var(--color-bg-surface);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-lg);
  padding: var(--space-6);
  box-shadow: var(--shadow-subtle);
  margin-bottom: var(--space-5);
}

.settings-card:last-child {
  margin-bottom: 0;
}

.section-heading {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  margin-bottom: var(--space-5);
}

.section-icon {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  background-color: var(--color-bg-subtle);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  font-size: 20px;
}

.section-heading h2 {
  font-size: 18px;
  font-weight: 800;
  color: var(--color-text-primary);
  margin: 0 0 4px;
}

.profile-content {
  border-top: 1px solid var(--color-border-subtle);
  padding-top: var(--space-5);
  display: grid;
  grid-template-columns: 180px minmax(0, 1fr);
  gap: var(--space-6);
  align-items: center;
}

.profile-photo-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: var(--space-3);
  padding-right: var(--space-5);
  border-right: 1px solid var(--color-border-subtle);
}

.profile-avatar {
  width: 88px;
  height: 88px;
  border-radius: 50%;
  background-color: var(--color-primary-subtle);
  border: 2px solid var(--color-border-subtle);
  display: grid;
  place-items: center;
  overflow: hidden;
  font-size: 30px;
  font-weight: 800;
  color: var(--color-primary-base);
  flex-shrink: 0;
}

.profile-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.photo-actions {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.photo-upload-btn {
  padding: 8px 14px;
  font-size: 13px;
  min-height: 44px;
}

.photo-upload-btn:disabled,
.photo-remove-btn:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.photo-remove-btn {
  background: transparent;
  border: none;
  padding: 8px 10px;
  min-height: 36px;
  font-size: 12px;
  font-weight: 600;
  color: var(--status-danger-text);
  cursor: pointer;
  border-radius: var(--radius-sm);
}

@media (hover: hover) and (pointer: fine) {
  .photo-remove-btn:hover:not(:disabled) {
    background-color: var(--status-danger-bg);
  }
}

.photo-hint {
  font-size: 11px;
  color: var(--color-text-muted);
  line-height: 1.3;
}

.profile-account-col {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.account-identity {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}

.account-username {
  font-size: 20px;
  font-weight: 800;
  color: var(--color-text-primary);
  margin: 0;
  overflow-wrap: anywhere;
}

.role-badge {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: var(--radius-full);
  font-size: 10px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.role-badge.customer {
  background-color: var(--status-ready-bg);
  color: var(--status-ready-text);
}

.role-badge.staff {
  background-color: #e0f2fe;
  color: #0369a1;
}

.role-badge.admin {
  background-color: var(--status-danger-bg);
  color: var(--status-danger-text);
}

.account-email {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--color-text-secondary);
  margin: 0;
  overflow-wrap: anywhere;
}

.email-icon {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  color: var(--color-text-muted);
}

.form-group {
  margin-bottom: var(--space-4);
}

.username-group {
  margin-bottom: 0;
}

.form-group label {
  display: block;
  font-size: 13px;
  font-weight: 700;
  color: var(--color-text-primary);
  margin-bottom: var(--space-2);
}

.username-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.form-group > input,
.username-row input {
  width: 100%;
  padding: 10px 14px;
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-md);
  background-color: var(--color-bg-surface);
  color: var(--color-text-primary);
  outline: none;
  font-size: 15px;
  min-height: 44px;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease,
    background-color 0.15s ease;
}

.username-row input {
  flex: 1;
  min-width: 0;
}

.form-group input:focus {
  border-color: var(--color-primary-base);
  box-shadow: 0 0 0 3px var(--color-primary-focus);
}

.form-group input:disabled {
  background-color: var(--color-bg-subtle);
  color: var(--color-text-secondary);
}

.primary-button,
.secondary-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid transparent;
  padding: 10px 18px;
  border-radius: var(--radius-md);
  cursor: pointer;
  font-weight: 600;
  font-size: 14px;
  min-height: 44px;
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease,
    color 0.15s ease;
}

.primary-button {
  background-color: var(--color-primary-base);
  color: var(--color-text-inverse);
  box-shadow: var(--shadow-subtle);
}

@media (hover: hover) and (pointer: fine) {
  .primary-button:hover {
    background-color: var(--color-primary-hover);
  }
}

.primary-button:active {
  background-color: var(--color-primary-active);
}

.secondary-button {
  background-color: var(--color-bg-subtle);
  border-color: var(--color-border-default);
  color: var(--color-text-primary);
}

@media (hover: hover) and (pointer: fine) {
  .secondary-button:hover {
    background-color: var(--color-border-default);
  }
}

.profile-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  flex-shrink: 0;
}

.profile-actions button {
  white-space: nowrap;
}

.setting-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-4) 0;
  border-top: 1px solid var(--color-border-subtle);
}

.setting-row:last-child {
  padding-bottom: 0;
}

.setting-row h3 {
  margin: 0 0 4px;
  font-size: 15px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.setting-arrow {
  font-size: 24px;
  line-height: 1;
  color: var(--color-text-muted);
}

.setting-row-btn {
  width: 100%;
  background: transparent;
  border-left: none;
  border-right: none;
  border-bottom: none;
  text-align: left;
  font-family: inherit;
  cursor: pointer;
}

@media (hover: hover) and (pointer: fine) {
  .setting-row-btn:hover h3,
  .setting-row-btn:hover .setting-arrow {
    color: var(--color-primary-base);
  }
}

.setting-row-text p {
  margin: 0;
  font-size: 13px;
  color: var(--color-text-secondary);
}

.info-message {
  font-size: 13px;
  font-weight: 500;
  color: var(--color-text-secondary);
  margin-top: var(--space-3);
  margin-bottom: 0;
}

/* TOGGLE SWITCH */
.switch {
  position: relative;
  display: inline-block;
  width: 46px;
  height: 26px;
  flex-shrink: 0;
}

.switch input {
  opacity: 0;
  width: 0;
  height: 0;
}

.slider {
  position: absolute;
  cursor: pointer;
  inset: 0;
  background-color: var(--color-border-strong);
  border-radius: var(--radius-full);
  transition: background-color 0.2s ease;
}

.slider::before {
  position: absolute;
  content: '';
  height: 20px;
  width: 20px;
  left: 3px;
  bottom: 3px;
  background-color: var(--color-bg-surface);
  box-shadow: var(--shadow-subtle);
  border-radius: 50%;
  transition: transform 0.2s ease;
}

.switch input:checked + .slider {
  background-color: var(--color-primary-base);
}

.switch input:focus-visible + .slider {
  box-shadow: 0 0 0 3px var(--color-primary-focus);
}

.switch input:checked + .slider::before {
  transform: translateX(20px);
}

/* PASSWORD MODAL */
.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  justify-content: center;
  align-items: center;
  padding: var(--space-5);
  background-color: rgba(28, 25, 23, 0.55);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}

.password-modal {
  position: relative;
  width: 100%;
  max-width: 440px;
  max-height: 90vh;
  max-height: 90dvh;
  overflow-y: auto;
  overscroll-behavior: contain;
  background-color: var(--color-bg-surface);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-xl);
  padding: var(--space-8) var(--space-6);
  box-shadow: var(--shadow-elevated);
}

.close-button {
  position: absolute;
  top: 10px;
  right: 12px;
  border: none;
  background: transparent;
  font-size: 28px;
  line-height: 1;
  color: var(--color-text-muted);
  cursor: pointer;
  width: 44px;
  height: 44px;
  border-radius: var(--radius-sm);
  display: grid;
  place-items: center;
}

@media (hover: hover) and (pointer: fine) {
  .close-button:hover {
    background-color: var(--color-bg-subtle);
    color: var(--color-text-primary);
  }
}

.modal-heading {
  text-align: center;
  margin-bottom: var(--space-6);
}

.modal-heading .section-icon {
  margin: 0 auto var(--space-3);
}

.modal-heading h2 {
  margin: 0 0 var(--space-1);
  font-size: 22px;
  font-weight: 800;
  color: var(--color-text-primary);
}

.modal-heading p {
  color: var(--color-text-secondary);
  font-size: 13px;
  margin: 0;
}

.password-input {
  display: flex;
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-md);
  background-color: var(--color-bg-surface);
  overflow: hidden;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.password-input:focus-within {
  border-color: var(--color-primary-base);
  box-shadow: 0 0 0 3px var(--color-primary-focus);
}

.password-input input {
  flex: 1;
  min-width: 0;
  padding: 10px 14px;
  border: none;
  outline: none;
  background: transparent;
  color: var(--color-text-primary);
  font-size: 14px;
}

.password-input button {
  border: none;
  border-left: 1px solid var(--color-border-subtle);
  background-color: var(--color-bg-subtle);
  color: var(--color-text-secondary);
  font-size: 12px;
  font-weight: 600;
  padding: 0 12px;
  cursor: pointer;
}

.password-input button:hover {
  color: var(--color-primary-base);
}

.full-button,
.cancel-button {
  width: 100%;
  margin-top: var(--space-2);
}

.cancel-button {
  padding: 10px 18px;
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-md);
  background-color: var(--color-bg-surface);
  color: var(--color-text-primary);
  font-size: 14px;
  font-weight: 600;
  min-height: 44px;
  cursor: pointer;
}

@media (hover: hover) and (pointer: fine) {
  .cancel-button:hover {
    background-color: var(--color-bg-subtle);
  }
}

.error-message,
.success-message {
  font-size: 13px;
  font-weight: 600;
  margin: var(--space-3) 0;
}

.error-message {
  color: var(--status-danger-text);
}

.success-message {
  color: var(--status-ready-text);
}

@media (max-width: 640px) {
  .settings-page {
    padding: var(--space-5) var(--space-4);
  }

  .settings-card {
    padding: var(--space-5);
  }

  .profile-content {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-5);
  }

  .profile-photo-col {
    padding-right: 0;
    padding-bottom: var(--space-5);
    border-right: none;
    border-bottom: 1px solid var(--color-border-subtle);
  }

  .username-row {
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .username-row .primary-button,
  .username-row .secondary-button {
    padding: 9px 14px;
    font-size: 13px;
  }

  .setting-row {
    align-items: flex-start;
  }

  .password-modal {
    padding: var(--space-6) var(--space-5);
  }
}
</style>
