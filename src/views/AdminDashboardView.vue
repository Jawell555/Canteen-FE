<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../services/api'
import { useAuth } from '../composables/useAuth'
import AdminSalesReport from '../components/admin/AdminSalesReport.vue'
import AdminMenuManager from '../components/admin/AdminMenuManager.vue'
import AdminReviews from '../components/admin/AdminReviews.vue'
import BaseButton from '../components/common/BaseButton.vue'
import BaseBadge from '../components/common/BaseBadge.vue'
import BaseModal from '../components/common/BaseModal.vue'

const route = useRoute()
const { isAdmin, isAuthenticated } = useAuth()

const activeTab = computed(() =>
  ['menu', 'reports', 'staff', 'audit', 'reviews'].includes(route.query.tab)
    ? route.query.tab
    : 'reports',
)

const staffList = ref([])
const auditLogs = ref([])
const isLoadingStaff = ref(false)
const isLoadingLogs = ref(false)

const isStaffModalOpen = ref(false)
const isSavingStaff = ref(false)
const staffModalError = ref('')
const newStaffName = ref('')
const newStaffEmail = ref('')
const newStaffPassword = ref('')

// GCash QR Code Management
const gcashQrUrl = ref(null)
const isQrModalOpen = ref(false)
const isUploadingQr = ref(false)
const qrError = ref('')
const qrSuccess = ref('')
const qrSelectedFile = ref(null)
const qrPreviewUrl = ref('')

async function fetchGcashQr() {
  try {
    const res = await api.get('/payment/gcash-qr')
    gcashQrUrl.value = res.data?.gcash_qr_url || null
  } catch {
    gcashQrUrl.value = null
  }
}

function openQrModal() {
  qrError.value = ''
  qrSuccess.value = ''
  qrSelectedFile.value = null
  if (qrPreviewUrl.value) {
    URL.revokeObjectURL(qrPreviewUrl.value)
    qrPreviewUrl.value = ''
  }
  isQrModalOpen.value = true
}

function closeQrModal() {
  isQrModalOpen.value = false
  if (qrPreviewUrl.value) {
    URL.revokeObjectURL(qrPreviewUrl.value)
    qrPreviewUrl.value = ''
  }
  qrSelectedFile.value = null
}

function handleQrFileChange(event) {
  qrError.value = ''
  qrSuccess.value = ''
  const file = event.target.files?.[0]
  if (!file) return
  if (file.size > 5 * 1024 * 1024) {
    qrError.value = 'QR image must be smaller than 5 MB.'
    return
  }
  if (qrPreviewUrl.value) {
    URL.revokeObjectURL(qrPreviewUrl.value)
  }
  qrSelectedFile.value = file
  qrPreviewUrl.value = URL.createObjectURL(file)
}

async function handleUploadGcashQr() {
  if (!qrSelectedFile.value || isUploadingQr.value) return
  qrError.value = ''
  qrSuccess.value = ''
  isUploadingQr.value = true

  try {
    const formData = new FormData()
    formData.append('qr_image', qrSelectedFile.value)
    const res = await api.post('/admin/payment/gcash-qr', formData)
    gcashQrUrl.value = res.data?.gcash_qr_url || null
    qrSuccess.value = 'GCash QR code updated! Customers will now see this QR at checkout.'
    qrSelectedFile.value = null
    if (qrPreviewUrl.value) {
      URL.revokeObjectURL(qrPreviewUrl.value)
      qrPreviewUrl.value = ''
    }
  } catch (err) {
    qrError.value = err.message || 'Failed to upload GCash QR code.'
  } finally {
    isUploadingQr.value = false
  }
}

async function fetchStaffAndLogs() {
  if (!isAuthenticated.value || !isAdmin.value) {
    staffList.value = []
    auditLogs.value = []
    return
  }

  isLoadingStaff.value = true
  isLoadingLogs.value = true

  await Promise.all([
    api
      .get('/admin/staff')
      .then((staffRes) => {
        staffList.value = Array.isArray(staffRes.data?.staff)
          ? staffRes.data.staff.filter((member) => member?.role === 'staff')
          : []
      })
      .catch(() => {
        staffList.value = []
      })
      .finally(() => {
        isLoadingStaff.value = false
      }),
    api
      .get('/admin/audit-logs')
      .then((logsRes) => {
        auditLogs.value = Array.isArray(logsRes.data?.logs) ? logsRes.data.logs : []
      })
      .catch(() => {
        auditLogs.value = []
      })
      .finally(() => {
        isLoadingLogs.value = false
      }),
  ])
}

watch([isAuthenticated, isAdmin], () => {
  fetchStaffAndLogs()
})

onMounted(() => {
  fetchStaffAndLogs()
  fetchGcashQr()
})

function openCreateStaffModal() {
  newStaffName.value = ''
  newStaffEmail.value = ''
  newStaffPassword.value = ''
  staffModalError.value = ''
  isStaffModalOpen.value = true
}

async function handleSaveStaff() {
  if (isSavingStaff.value) return
  if (!newStaffName.value.trim() || !newStaffEmail.value.trim() || !newStaffPassword.value.trim()) {
    staffModalError.value = 'Please fill in full name, email address, and temporary password.'
    return
  }

  staffModalError.value = ''
  isSavingStaff.value = true

  const payload = {
    name: newStaffName.value.trim(),
    email: newStaffEmail.value.trim(),
    password: newStaffPassword.value.trim(),
    role: 'staff',
  }

  try {
    const res = await api.post('/admin/staff', payload)
    if (res.data?.id) {
      staffList.value.push(res.data)
    }
    isStaffModalOpen.value = false
  } catch (err) {
    staffModalError.value = err.message || 'Could not create staff account.'
  } finally {
    isSavingStaff.value = false
  }
}

async function toggleStaffStatus(staff) {
  const prev = staff.is_active
  staff.is_active = !prev
  try {
    await api.patch(`/admin/staff/${staff.id}/toggle-active`)
  } catch {
    staff.is_active = prev
  }
}
</script>

<template>
  <div class="admin-dashboard" :class="{ 'menu-top-compact': activeTab === 'menu' }">
    <!-- Read-Only Banner for Unauthenticated / Non-Admin Users -->
    <div
      v-if="!isAuthenticated || !isAdmin"
      class="admin-auth-guard"
      style="
        background: #fffbeb;
        border: 1.5px solid #fde68a;
        border-radius: 8px;
        padding: 14px 18px;
        margin-bottom: 24px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
      "
    >
      <div style="display: flex; align-items: center; gap: 12px">
        <span style="font-size: 24px">🔒</span>
        <div>
          <strong style="color: #92400e; font-size: 14px; display: block"
            >Administrator Access Required</strong
          >
          <span style="color: #b45309; font-size: 13px"
            >You are currently previewing in read-only mode. Sign in as an administrator to save
            mutations directly to Neon PostgreSQL.</span
          >
        </div>
      </div>
      <router-link
        to="/admin"
        style="
          background: #b45309;
          color: white;
          padding: 8px 16px;
          border-radius: 6px;
          font-weight: 700;
          text-decoration: none;
          font-size: 13px;
        "
      >
        Sign In as Admin
      </router-link>
    </div>

    <!-- Top Header (Hidden on Menu tab so menu workspace sits at top) -->
    <header v-if="activeTab !== 'menu'" class="admin-header">
      <div>
        <h1 class="admin-title">Admin Management Portal</h1>
      </div>
      <div class="admin-header-actions">
        <BaseButton
          v-if="isAuthenticated && isAdmin"
          variant="outline"
          size="md"
          @click="openQrModal"
        >
          📱 {{ gcashQrUrl ? 'Update GCash QR' : 'Upload GCash QR' }}
        </BaseButton>
      </div>
    </header>

    <!-- Tab 1: Sales Analytics & Reporting (T031) -->
    <section v-if="activeTab === 'reports'">
      <AdminSalesReport />
    </section>

    <!-- Tab 2: Menu Management (T030) -->
    <section v-else-if="activeTab === 'menu'">
      <AdminMenuManager />
    </section>

    <!-- Tab 3: Staff Management -->
    <section v-else-if="activeTab === 'staff'" class="staff-section">
      <div class="section-top-bar">
        <div>
          <h2 class="section-title">Staff Accounts & Permissions</h2>
          <p class="section-sub">Manage canteen personnel access to kitchen queue and POS</p>
        </div>
        <BaseButton variant="primary" size="md" @click="openCreateStaffModal">
          + Add Staff Member
        </BaseButton>
      </div>

      <div class="table-container">
        <table class="admin-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Status</th>
              <th class="text-right">Access Control</th>
            </tr>
          </thead>
          <tbody>
            <template v-if="isLoadingStaff">
              <tr v-for="n in 3" :key="'staff-skel-' + n">
                <td><div class="skel-line skel-w-md shimmer"></div></td>
                <td><div class="skel-line skel-w-lg shimmer"></div></td>
                <td><div class="skel-line skel-w-sm shimmer"></div></td>
                <td><div class="skel-line skel-w-sm shimmer"></div></td>
                <td class="text-right">
                  <div class="skel-line skel-w-sm skel-ml-auto shimmer"></div>
                </td>
              </tr>
            </template>
            <tr v-else-if="staffList.length === 0">
              <td colspan="5" class="table-empty-cell">No staff accounts found.</td>
            </tr>
            <tr v-else v-for="staff in staffList" :key="staff.id">
              <td class="font-bold">{{ staff.name }}</td>
              <td>{{ staff.email }}</td>
              <td>
                <span class="role-chip">{{ staff.role }}</span>
              </td>
              <td>
                <BaseBadge :variant="staff.is_active ? 'ready' : 'neutral'">
                  {{ staff.is_active ? 'Active' : 'Deactivated' }}
                </BaseBadge>
              </td>
              <td class="text-right">
                <button
                  type="button"
                  class="toggle-status-btn"
                  :class="{ deactivate: staff.is_active }"
                  @click="toggleStaffStatus(staff)"
                >
                  {{ staff.is_active ? 'Deactivate' : 'Activate' }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Tab 4: Audit Logs -->
    <section v-else-if="activeTab === 'audit'" class="audit-section">
      <div class="section-top-bar">
        <div>
          <h2 class="section-title">Transaction & Operations Audit Trail</h2>
          <p class="section-sub">
            Immutable log of cashier actions, order voids, and inventory updates
          </p>
        </div>
      </div>

      <div class="table-container">
        <table class="admin-table">
          <thead>
            <tr>
              <th>Timestamp</th>
              <th>Action</th>
              <th>Staff User</th>
              <th>Target Entity</th>
              <th>Audit Log Details</th>
            </tr>
          </thead>
          <tbody>
            <template v-if="isLoadingLogs">
              <tr v-for="n in 4" :key="'log-skel-' + n">
                <td><div class="skel-line skel-w-md shimmer"></div></td>
                <td><div class="skel-line skel-w-sm shimmer"></div></td>
                <td><div class="skel-line skel-w-md shimmer"></div></td>
                <td><div class="skel-line skel-w-sm shimmer"></div></td>
                <td><div class="skel-line skel-w-xl shimmer"></div></td>
              </tr>
            </template>
            <tr v-else-if="auditLogs.length === 0">
              <td colspan="5" class="table-empty-cell">No audit logs recorded yet.</td>
            </tr>
            <tr v-else v-for="log in auditLogs" :key="log.id">
              <td class="tabular-nums font-mono text-muted">{{ log.created_at }}</td>
              <td>
                <span class="action-tag" :class="log.action">{{ log.action }}</span>
              </td>
              <td class="font-bold">{{ log.user_name }}</td>
              <td>
                {{
                  log.entity_id !== null && log.entity_id !== undefined
                    ? `#${log.entity_id}`
                    : 'Bulk'
                }}
                ({{ log.entity_type }})
              </td>
              <td class="details-cell">{{ log.details }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Tab 5: Customer Reviews -->
    <section v-else-if="activeTab === 'reviews'">
      <AdminReviews />
    </section>

    <!-- Add Staff Modal -->
    <BaseModal
      :is-open="isStaffModalOpen"
      title="Create Staff Account"
      max-width="480px"
      @close="isStaffModalOpen = false"
    >
      <form class="staff-form" @submit.prevent="handleSaveStaff">
        <p v-if="staffModalError" class="modal-error-banner" role="alert">{{ staffModalError }}</p>
        <div class="form-group">
          <label for="staffName" class="form-label">Full Name *</label>
          <input
            id="staffName"
            v-model="newStaffName"
            type="text"
            class="form-input"
            placeholder="e.g., Alex Cruz"
            required
          />
        </div>

        <div class="form-group">
          <label for="staffEmail" class="form-label">Email Address *</label>
          <input
            id="staffEmail"
            v-model="newStaffEmail"
            type="email"
            class="form-input"
            placeholder="staff@canteena.local"
            required
          />
        </div>

        <div class="form-group">
          <label for="staffPassword" class="form-label">Temporary Password *</label>
          <input
            id="staffPassword"
            v-model="newStaffPassword"
            type="password"
            class="form-input"
            placeholder="••••••••"
            required
          />
        </div>
      </form>

      <template #footer>
        <BaseButton variant="ghost" size="md" @click="isStaffModalOpen = false">
          Cancel
        </BaseButton>
        <BaseButton variant="primary" size="md" :disabled="isSavingStaff" @click="handleSaveStaff">
          {{ isSavingStaff ? 'Creating...' : 'Create Account' }}
        </BaseButton>
      </template>
    </BaseModal>

    <!-- GCash QR Code Upload Modal -->
    <BaseModal
      :is-open="isQrModalOpen"
      title="GCash Payment QR Code"
      max-width="460px"
      @close="closeQrModal"
    >
      <div class="staff-form">
        <p class="qr-helper-text">
          Upload or replace the GCash QR code image shown to customers during GCash checkout.
        </p>

        <p v-if="qrError" class="modal-error-banner" role="alert">{{ qrError }}</p>
        <div v-if="qrSuccess" class="modal-success" role="status">{{ qrSuccess }}</div>

        <div class="qr-preview-box">
          <img
            v-if="qrPreviewUrl || gcashQrUrl"
            :src="qrPreviewUrl || gcashQrUrl"
            alt="GCash QR Code"
            class="qr-preview-img"
          />
          <div v-else class="qr-empty-state">No GCash QR code uploaded yet.</div>
        </div>

        <div class="form-group">
          <label for="adminGcashQrInput" class="form-label"
            >Select QR Image (PNG, JPG, JFIF, WebP, max 5MB)</label
          >
          <input
            id="adminGcashQrInput"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            class="form-input"
            @change="handleQrFileChange"
          />
        </div>
      </div>

      <template #footer>
        <BaseButton variant="ghost" size="md" @click="closeQrModal">Close</BaseButton>
        <BaseButton
          variant="primary"
          size="md"
          :disabled="!qrSelectedFile"
          :loading="isUploadingQr"
          @click="handleUploadGcashQr"
        >
          {{ isUploadingQr ? 'Uploading...' : 'Save GCash QR' }}
        </BaseButton>
      </template>
    </BaseModal>
  </div>
</template>

<style scoped>
.admin-dashboard {
  padding: var(--space-6);
  max-width: 1300px;
  margin: 0 auto;
}

.admin-dashboard.menu-top-compact {
  padding-top: var(--space-4);
}

.admin-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--space-5);
  flex-wrap: wrap;
  gap: var(--space-4);
  border-bottom: 1px solid var(--color-border-subtle);
  padding-bottom: var(--space-4);
}

.admin-title {
  font-size: 26px;
  font-weight: 800;
  color: var(--color-text-primary);
}

.section-top-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--space-4);
  flex-wrap: wrap;
  gap: var(--space-3);
}

.section-title {
  font-size: 20px;
  font-weight: 800;
  color: var(--color-text-primary);
}

.table-container {
  background-color: var(--color-bg-surface);
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border-subtle);
  box-shadow: var(--shadow-subtle);
  overflow-x: auto;
}

.admin-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
  font-size: 14px;
}

.admin-table th {
  background-color: var(--color-bg-subtle);
  padding: 12px 16px;
  font-weight: 700;
  color: var(--color-text-secondary);
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  border-bottom: 1px solid var(--color-border-default);
}

.admin-table td {
  padding: 14px 16px;
  border-bottom: 1px solid var(--color-border-subtle);
  color: var(--color-text-primary);
}

.admin-table tr:hover td {
  background-color: #faf8f5;
}

.font-bold {
  font-weight: 700;
}

.role-chip {
  background-color: var(--color-bg-subtle);
  padding: 4px 8px;
  border-radius: var(--radius-sm);
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
}

.text-right {
  text-align: right;
}

.toggle-status-btn {
  background: transparent;
  border: 1px solid var(--color-border-default);
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  color: var(--status-ready-accent);
}

.toggle-status-btn.deactivate {
  color: var(--status-danger-accent);
}

.action-tag {
  display: inline-block;
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
}

.action-tag.cancel_order {
  background-color: var(--status-danger-bg);
  color: var(--status-danger-text);
}

.action-tag.verify_payment {
  background-color: var(--status-ready-bg);
  color: var(--status-ready-text);
}

.action-tag.toggle_stockout {
  background-color: var(--status-pending-bg);
  color: var(--status-pending-text);
}

.details-cell {
  font-size: 13px;
  color: var(--color-text-secondary);
}

.staff-form {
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
  font-weight: 700;
  color: var(--color-text-primary);
}

.form-input {
  padding: 10px 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  background-color: var(--color-bg-subtle);
  font-size: 14px;
  outline: none;
}

.form-input:focus {
  border-color: var(--color-primary-base);
  background-color: var(--color-bg-surface);
}

.modal-error-banner {
  background-color: var(--status-danger-bg);
  color: var(--status-danger-text);
  padding: 10px 12px;
  border-radius: var(--radius-md);
  font-size: 13px;
  font-weight: 600;
  margin: 0;
}

.table-empty-cell {
  text-align: center;
  padding: 36px 16px !important;
  color: var(--color-text-muted) !important;
  font-size: 14px;
  font-weight: 500;
}

.shimmer {
  background: linear-gradient(
    90deg,
    #e2e8f0 0%,
    #f1f5f9 40%,
    #f8fafc 50%,
    #f1f5f9 60%,
    #e2e8f0 100%
  );
  background-size: 200% 100%;
  animation: admin-shimmer 1.6s linear infinite;
}

@keyframes admin-shimmer {
  0% {
    background-position: 200% 0;
  }
  100% {
    background-position: -200% 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .shimmer {
    animation: none;
  }
}

.skel-line {
  height: 14px;
  border-radius: var(--radius-sm, 4px);
}

.skel-w-sm {
  width: 72px;
}
.skel-w-md {
  width: 120px;
}
.skel-w-lg {
  width: 180px;
}
.skel-w-xl {
  width: 240px;
}
.skel-ml-auto {
  margin-left: auto;
}

.admin-header-actions {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.qr-helper-text {
  margin: 0;
  font-size: 13px;
  color: var(--color-text-muted);
  line-height: 1.5;
}

.qr-preview-box {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 220px;
  padding: var(--space-4);
  background: var(--color-bg-subtle);
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-lg);
}

.qr-preview-img {
  max-width: 220px;
  max-height: 220px;
  object-fit: contain;
  border-radius: var(--radius-md);
}

.qr-empty-state {
  font-size: 13px;
  color: var(--color-text-muted);
  text-align: center;
}

.modal-success {
  padding: 10px 12px;
  border-radius: var(--radius-md);
  background: #dcfce7;
  color: #166534;
  font-size: 13px;
  font-weight: 600;
}
</style>
