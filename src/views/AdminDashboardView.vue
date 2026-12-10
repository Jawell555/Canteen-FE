<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../services/api'
import { resolveMediaUrl } from '../services/media'
import { useAuth } from '../composables/useAuth'
import AdminSalesReport from '../components/admin/AdminSalesReport.vue'
import AdminMenuManager from '../components/admin/AdminMenuManager.vue'
import AdminReviews from '../components/admin/AdminReviews.vue'
import BaseButton from '../components/common/BaseButton.vue'
import BaseBadge from '../components/common/BaseBadge.vue'
import BaseModal from '../components/common/BaseModal.vue'
import ConfirmModal from '../components/common/ConfirmModal.vue'
import {
  AUDIT_ACTION_GROUPS,
  formatAuditLogRow,
  getActionMeta,
} from '../utils/auditLogFormatter'

const route = useRoute()
const { isAdmin, isAuthenticated } = useAuth()

const activeTab = computed(() =>
  ['menu', 'reports', 'staff', 'audit', 'reviews', 'inbox'].includes(route.query.tab)
    ? route.query.tab
    : 'reports',
)

const staffList = ref([])
const auditLogs = ref([])
const auditPagination = ref({ current_page: 1, per_page: 25, total: 0, last_page: 1 })
const isLoadingStaff = ref(false)
const isLoadingLogs = ref(false)

// Menu Sub-tab & Category CRUD
const menuSubTab = ref('items')
const menuRefreshKey = ref(0)
const categoriesList = ref([])
const isLoadingCategories = ref(false)
const categoryActionError = ref('')
const isCategoryModalOpen = ref(false)
const isEditingCategory = ref(false)
const isSavingCategory = ref(false)
const categoryModalError = ref('')
const editingCategoryId = ref(null)
const categoryFormName = ref('')
const categoryFormOrder = ref(0)
const categoryFormActive = ref(true)

// Staff Create & Edit/Reset Password Modals
const isStaffModalOpen = ref(false)
const isSavingStaff = ref(false)
const staffModalError = ref('')
const newStaffName = ref('')
const newStaffEmail = ref('')
const newStaffPassword = ref('')

const isEditStaffModalOpen = ref(false)
const isUpdatingStaff = ref(false)
const editStaffError = ref('')
const editingStaffId = ref(null)
const editStaffName = ref('')
const editStaffEmail = ref('')
const editStaffPhone = ref('')
const editStaffPassword = ref('')

// Transaction Logs & Audit Trail Sub-tabs & Filters
const auditSubTab = ref('transactions')
const transactionsList = ref([])
const txPagination = ref({ current_page: 1, per_page: 15, total: 0, last_page: 1 })
const isLoadingTransactions = ref(false)
const txSearch = ref('')
const txStatusFilter = ref('')
const txPaymentFilter = ref('')
const txStartDate = ref('')
const txEndDate = ref('')
const auditSearch = ref('')
const auditActionFilter = ref('')
const auditRoleFilter = ref('')
const auditStartDate = ref('')
const auditEndDate = ref('')
const selectedAuditEntry = ref(null)
const showRawAuditJson = ref(false)

const formattedAuditLogs = computed(() => auditLogs.value.map(formatAuditLogRow))
const hasActiveAuditFilters = computed(() =>
  Boolean(
    auditSearch.value.trim() ||
      auditActionFilter.value ||
      auditRoleFilter.value ||
      auditStartDate.value ||
      auditEndDate.value,
  ),
)

function openAuditInspector(entry) {
  selectedAuditEntry.value = entry
  showRawAuditJson.value = false
}

function closeAuditInspector() {
  selectedAuditEntry.value = null
  showRawAuditJson.value = false
}

// Support Tickets & Announcements (Inbox tab)
const inboxSubTab = ref('announcements')
const announcementsList = ref([])
const isLoadingAnnouncements = ref(false)
const annTypeFilter = ref('')
const annSearch = ref('')
const isAnnouncementModalOpen = ref(false)
const isEditingAnnouncement = ref(false)
const isSavingAnnouncement = ref(false)
const announcementError = ref('')
const editingAnnouncementId = ref(null)
const annFormTitle = ref('')
const annFormMessage = ref('')
const annFormType = ref('announcement')
const annFormActive = ref(true)

const supportTicketsList = ref([])
const ticketsPagination = ref({ current_page: 1, per_page: 15, total: 0, last_page: 1 })
const isLoadingTickets = ref(false)
const ticketStatusFilter = ref('')
const ticketCategoryFilter = ref('')
const ticketSearch = ref('')
const isTicketModalOpen = ref(false)
const isUpdatingTicket = ref(false)
const ticketModalError = ref('')
const selectedTicket = ref(null)
const ticketReplyStatus = ref('resolved')
const ticketAdminReply = ref('')

let txSearchTimer = null
let auditSearchTimer = null
let annSearchTimer = null
let ticketSearchTimer = null
let txAbortController = null
let auditAbortController = null
let annAbortController = null
let ticketAbortController = null

const confirmDialog = ref({
  isOpen: false,
  title: '',
  message: '',
  confirmLabel: 'Delete',
  actionType: '',
  target: null,
})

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
    gcashQrUrl.value = resolveMediaUrl(res.data?.gcash_qr_url) || null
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
    gcashQrUrl.value = resolveMediaUrl(res.data?.gcash_qr_url) || null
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

async function fetchCategories() {
  if (!isAuthenticated.value || !isAdmin.value) {
    categoriesList.value = []
    return
  }
  isLoadingCategories.value = true
  categoryActionError.value = ''
  try {
    const res = await api.get('/admin/categories', { skipDedup: true })
    categoriesList.value = Array.isArray(res.data?.categories) ? res.data.categories : []
  } catch {
    categoriesList.value = []
  } finally {
    isLoadingCategories.value = false
  }
}

async function fetchAuditLogs(page = 1) {
  if (!isAuthenticated.value || !isAdmin.value) {
    auditLogs.value = []
    return
  }
  if (auditAbortController) auditAbortController.abort()
  const controller = new AbortController()
  auditAbortController = controller
  isLoadingLogs.value = auditLogs.value.length === 0

  try {
    const params = new URLSearchParams({
      page: String(page),
      per_page: '25',
    })
    if (auditSearch.value.trim()) params.set('search', auditSearch.value.trim())
    if (auditActionFilter.value) params.set('action', auditActionFilter.value)
    if (auditRoleFilter.value) params.set('role', auditRoleFilter.value)
    if (auditStartDate.value) params.set('start_date', auditStartDate.value)
    if (auditEndDate.value) params.set('end_date', auditEndDate.value)

    const logsRes = await api.get(`/admin/audit-logs?${params.toString()}`, {
      skipDedup: true,
      signal: controller.signal,
    })
    if (controller.signal.aborted) return
    auditLogs.value = Array.isArray(logsRes.data?.logs) ? logsRes.data.logs : []
    if (logsRes.data?.pagination) {
      auditPagination.value = logsRes.data.pagination
    }
  } catch {
    if (controller.signal.aborted) return
    if (auditLogs.value.length === 0) auditLogs.value = []
  } finally {
    if (auditAbortController === controller) {
      auditAbortController = null
      isLoadingLogs.value = false
    }
  }
}

function resetAuditFilters() {
  auditSearch.value = ''
  auditActionFilter.value = ''
  auditRoleFilter.value = ''
  auditStartDate.value = ''
  auditEndDate.value = ''
  fetchAuditLogs(1)
}

function scheduleAuditSearch() {
  if (auditSearchTimer) clearTimeout(auditSearchTimer)
  auditSearchTimer = setTimeout(() => {
    fetchAuditLogs(1)
  }, 300)
}

function scheduleTxSearch() {
  if (txSearchTimer) clearTimeout(txSearchTimer)
  txSearchTimer = setTimeout(() => {
    fetchTransactions(1)
  }, 300)
}

async function fetchAnnouncements() {
  if (!isAuthenticated.value || !isAdmin.value) {
    announcementsList.value = []
    return
  }
  if (annAbortController) annAbortController.abort()
  const controller = new AbortController()
  annAbortController = controller
  isLoadingAnnouncements.value = announcementsList.value.length === 0
  try {
    const params = new URLSearchParams()
    if (annTypeFilter.value) params.set('type', annTypeFilter.value)
    if (annSearch.value.trim()) params.set('search', annSearch.value.trim())
    const res = await api.get(`/admin/announcements?${params.toString()}`, {
      skipDedup: true,
      signal: controller.signal,
    })
    if (controller.signal.aborted) return
    announcementsList.value = Array.isArray(res.data?.announcements) ? res.data.announcements : []
  } catch {
    if (controller.signal.aborted) return
    if (announcementsList.value.length === 0) announcementsList.value = []
  } finally {
    if (annAbortController === controller) {
      annAbortController = null
      isLoadingAnnouncements.value = false
    }
  }
}

function scheduleAnnSearch() {
  if (annSearchTimer) clearTimeout(annSearchTimer)
  annSearchTimer = setTimeout(() => {
    fetchAnnouncements()
  }, 300)
}

function resetAnnouncementFilters() {
  annTypeFilter.value = ''
  annSearch.value = ''
  fetchAnnouncements()
}

function openCreateAnnouncementModal() {
  isEditingAnnouncement.value = false
  editingAnnouncementId.value = null
  annFormTitle.value = ''
  annFormMessage.value = ''
  annFormType.value = 'announcement'
  annFormActive.value = true
  announcementError.value = ''
  isAnnouncementModalOpen.value = true
}

function openEditAnnouncementModal(item) {
  isEditingAnnouncement.value = true
  editingAnnouncementId.value = item.id
  annFormTitle.value = item.title || ''
  annFormMessage.value = item.message || ''
  annFormType.value = item.type || 'announcement'
  annFormActive.value = item.is_active !== false
  announcementError.value = ''
  isAnnouncementModalOpen.value = true
}

async function handleSaveAnnouncement() {
  if (isSavingAnnouncement.value) return
  if (!annFormTitle.value.trim() || !annFormMessage.value.trim()) {
    announcementError.value = 'Title and message are required.'
    return
  }
  announcementError.value = ''
  isSavingAnnouncement.value = true
  const payload = {
    title: annFormTitle.value.trim(),
    message: annFormMessage.value.trim(),
    type: annFormType.value,
    is_active: Boolean(annFormActive.value),
  }
  try {
    if (isEditingAnnouncement.value && editingAnnouncementId.value) {
      await api.put(`/admin/announcements/${editingAnnouncementId.value}`, payload)
    } else {
      await api.post('/admin/announcements', payload)
    }
    isAnnouncementModalOpen.value = false
    await Promise.all([fetchAnnouncements(), fetchAuditLogs(1)])
  } catch (err) {
    announcementError.value = err?.message || 'Could not save announcement.'
  } finally {
    isSavingAnnouncement.value = false
  }
}

function handleDeleteAnnouncement(item) {
  confirmDialog.value = {
    isOpen: true,
    title: 'Delete Announcement',
    message: `Delete "${item.title}"? Customers will no longer see it in notifications.`,
    confirmLabel: 'Delete',
    actionType: 'delete_announcement',
    target: item,
  }
}

async function fetchSupportTickets(page = 1) {
  if (!isAuthenticated.value || !isAdmin.value) {
    supportTicketsList.value = []
    return
  }
  if (ticketAbortController) ticketAbortController.abort()
  const controller = new AbortController()
  ticketAbortController = controller
  isLoadingTickets.value = supportTicketsList.value.length === 0
  try {
    const params = new URLSearchParams({
      page: String(page),
      per_page: '15',
    })
    if (ticketStatusFilter.value) params.set('status', ticketStatusFilter.value)
    if (ticketCategoryFilter.value) params.set('category', ticketCategoryFilter.value)
    if (ticketSearch.value.trim()) params.set('search', ticketSearch.value.trim())

    const res = await api.get(`/admin/support/tickets?${params.toString()}`, {
      skipDedup: true,
      signal: controller.signal,
    })
    if (controller.signal.aborted) return
    supportTicketsList.value = Array.isArray(res.data?.tickets) ? res.data.tickets : []
    if (res.data?.pagination) {
      ticketsPagination.value = res.data.pagination
    }
  } catch {
    if (controller.signal.aborted) return
    if (supportTicketsList.value.length === 0) supportTicketsList.value = []
  } finally {
    if (ticketAbortController === controller) {
      ticketAbortController = null
      isLoadingTickets.value = false
    }
  }
}

function scheduleTicketSearch() {
  if (ticketSearchTimer) clearTimeout(ticketSearchTimer)
  ticketSearchTimer = setTimeout(() => {
    fetchSupportTickets(1)
  }, 300)
}

function resetTicketFilters() {
  ticketStatusFilter.value = ''
  ticketCategoryFilter.value = ''
  ticketSearch.value = ''
  fetchSupportTickets(1)
}

function openTicketModal(ticket) {
  selectedTicket.value = ticket
  ticketReplyStatus.value = ticket.status === 'open' ? 'in_progress' : ticket.status
  ticketAdminReply.value = ticket.admin_reply || ''
  ticketModalError.value = ''
  isTicketModalOpen.value = true
}

async function handleUpdateTicket() {
  if (isUpdatingTicket.value || !selectedTicket.value) return
  ticketModalError.value = ''
  isUpdatingTicket.value = true
  try {
    await api.patch(`/admin/support/tickets/${selectedTicket.value.id}`, {
      status: ticketReplyStatus.value,
      admin_reply: ticketAdminReply.value.trim() || null,
    })
    isTicketModalOpen.value = false
    await Promise.all([
      fetchSupportTickets(ticketsPagination.value.current_page),
      fetchAuditLogs(1),
    ])
  } catch (err) {
    ticketModalError.value = err?.message || 'Failed to update support ticket.'
  } finally {
    isUpdatingTicket.value = false
  }
}

async function fetchTransactions(page = 1) {
  if (!isAuthenticated.value || !isAdmin.value) {
    transactionsList.value = []
    return
  }
  if (txAbortController) txAbortController.abort()
  const controller = new AbortController()
  txAbortController = controller
  isLoadingTransactions.value = transactionsList.value.length === 0
  try {
    const params = new URLSearchParams({
      page: String(page),
      per_page: '15',
    })
    if (txSearch.value.trim()) params.set('search', txSearch.value.trim())
    if (txStatusFilter.value) params.set('status', txStatusFilter.value)
    if (txPaymentFilter.value) params.set('payment_method', txPaymentFilter.value)
    if (txStartDate.value) params.set('start_date', txStartDate.value)
    if (txEndDate.value) params.set('end_date', txEndDate.value)

    const res = await api.get(`/admin/transactions?${params.toString()}`, {
      skipDedup: true,
      signal: controller.signal,
    })
    if (controller.signal.aborted) return
    transactionsList.value = Array.isArray(res.data?.transactions) ? res.data.transactions : []
    if (res.data?.pagination) {
      txPagination.value = res.data.pagination
    }
  } catch {
    if (controller.signal.aborted) return
    if (transactionsList.value.length === 0) transactionsList.value = []
  } finally {
    if (txAbortController === controller) {
      txAbortController = null
      isLoadingTransactions.value = false
    }
  }
}

function resetTransactionFilters() {
  txSearch.value = ''
  txStatusFilter.value = ''
  txPaymentFilter.value = ''
  txStartDate.value = ''
  txEndDate.value = ''
  fetchTransactions(1)
}

async function fetchStaffList() {
  if (!isAuthenticated.value || !isAdmin.value) {
    staffList.value = []
    return
  }
  isLoadingStaff.value = staffList.value.length === 0
  try {
    const staffRes = await api.get('/admin/staff', { cacheTtlMs: 15000 })
    staffList.value = Array.isArray(staffRes.data?.staff)
      ? staffRes.data.staff.filter((member) => member?.role === 'staff')
      : []
  } catch {
    if (staffList.value.length === 0) staffList.value = []
  } finally {
    isLoadingStaff.value = false
  }
}

function loadActiveTabData() {
  if (!isAuthenticated.value || !isAdmin.value) {
    staffList.value = []
    auditLogs.value = []
    transactionsList.value = []
    categoriesList.value = []
    announcementsList.value = []
    supportTicketsList.value = []
    return
  }

  if (activeTab.value === 'menu') {
    fetchCategories()
  } else if (activeTab.value === 'staff') {
    fetchStaffList()
  } else if (activeTab.value === 'audit') {
    if (auditSubTab.value === 'transactions') {
      fetchTransactions(txPagination.value.current_page || 1)
    } else {
      fetchAuditLogs(auditPagination.value.current_page || 1)
    }
  } else if (activeTab.value === 'inbox') {
    if (inboxSubTab.value === 'announcements') {
      fetchAnnouncements()
    } else {
      fetchSupportTickets(ticketsPagination.value.current_page || 1)
    }
  }
}

watch([isAuthenticated, isAdmin, activeTab, auditSubTab, inboxSubTab], () => {
  loadActiveTabData()
})

onMounted(() => {
  loadActiveTabData()
  fetchGcashQr()
})

function openCreateCategoryModal() {
  isEditingCategory.value = false
  editingCategoryId.value = null
  categoryFormName.value = ''
  categoryFormOrder.value = categoriesList.value.length + 1
  categoryFormActive.value = true
  categoryModalError.value = ''
  isCategoryModalOpen.value = true
}

function openEditCategoryModal(cat) {
  isEditingCategory.value = true
  editingCategoryId.value = cat.id
  categoryFormName.value = cat.name || ''
  categoryFormOrder.value = Number(cat.display_order || 0)
  categoryFormActive.value = cat.is_active !== false
  categoryModalError.value = ''
  isCategoryModalOpen.value = true
}

async function handleSaveCategory() {
  if (isSavingCategory.value) return
  if (!categoryFormName.value.trim()) {
    categoryModalError.value = 'Category name is required.'
    return
  }

  categoryModalError.value = ''
  isSavingCategory.value = true
  const payload = {
    name: categoryFormName.value.trim(),
    display_order: Number(categoryFormOrder.value || 0),
    is_active: Boolean(categoryFormActive.value),
  }

  try {
    if (isEditingCategory.value && editingCategoryId.value) {
      await api.put(`/admin/categories/${editingCategoryId.value}`, payload)
    } else {
      await api.post('/admin/categories', payload)
    }
    isCategoryModalOpen.value = false
    menuRefreshKey.value += 1
    await Promise.all([fetchCategories(), fetchAuditLogs(1)])
  } catch (err) {
    categoryModalError.value = err.message || 'Could not save category.'
  } finally {
    isSavingCategory.value = false
  }
}

function handleDeleteCategory(cat) {
  categoryActionError.value = ''
  confirmDialog.value = {
    isOpen: true,
    title: 'Delete Category',
    message: `Delete category "${cat.name}"?`,
    confirmLabel: 'Delete Category',
    actionType: 'delete_category',
    target: cat,
  }
}

async function executeConfirmDialog() {
  const { actionType, target } = confirmDialog.value
  confirmDialog.value.isOpen = false
  if (!target) return

  if (actionType === 'delete_category') {
    const prev = [...categoriesList.value]
    categoriesList.value = categoriesList.value.filter((c) => c.id !== target.id)
    try {
      await api.delete(`/admin/categories/${target.id}`)
      menuRefreshKey.value += 1
      fetchCategories()
    } catch (err) {
      categoriesList.value = prev
      categoryActionError.value = err.message || `Cannot delete category "${target.name}".`
    }
  } else if (actionType === 'delete_announcement') {
    const prev = [...announcementsList.value]
    announcementsList.value = announcementsList.value.filter((a) => a.id !== target.id)
    try {
      await api.delete(`/admin/announcements/${target.id}`)
      fetchAnnouncements()
    } catch {
      announcementsList.value = prev
    }
  }
}

function openCreateStaffModal() {
  newStaffName.value = ''
  newStaffEmail.value = ''
  newStaffPassword.value = ''
  staffModalError.value = ''
  isStaffModalOpen.value = true
}

function openEditStaffModal(staff) {
  editingStaffId.value = staff.id
  editStaffName.value = staff.name || ''
  editStaffEmail.value = staff.email || ''
  editStaffPhone.value = staff.phone_number || ''
  editStaffPassword.value = ''
  editStaffError.value = ''
  isEditStaffModalOpen.value = true
}

async function handleUpdateStaff() {
  if (isUpdatingStaff.value || !editingStaffId.value) return
  if (!editStaffName.value.trim() || !editStaffEmail.value.trim()) {
    editStaffError.value = 'Name and email address are required.'
    return
  }
  if (editStaffPassword.value && editStaffPassword.value.length < 8) {
    editStaffError.value = 'New password must be at least 8 characters.'
    return
  }

  editStaffError.value = ''
  isUpdatingStaff.value = true
  const payload = {
    name: editStaffName.value.trim(),
    email: editStaffEmail.value.trim(),
    phone_number: editStaffPhone.value.trim() || null,
  }
  if (editStaffPassword.value.trim()) {
    payload.password = editStaffPassword.value.trim()
  }

  try {
    const res = await api.put(`/admin/staff/${editingStaffId.value}`, payload)
    const updated = res.data
    if (updated?.id) {
      staffList.value = staffList.value.map((member) =>
        member.id === updated.id ? updated : member,
      )
    }
    isEditStaffModalOpen.value = false
    fetchAuditLogs(1)
  } catch (err) {
    editStaffError.value = err.message || 'Could not update staff account.'
  } finally {
    isUpdatingStaff.value = false
  }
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

    <!-- Tab 2: Menu Management & Category CRUD -->
    <section v-else-if="activeTab === 'menu'">
      <div class="subtab-bar" role="tablist" aria-label="Menu management sections">
        <button
          type="button"
          role="tab"
          class="subtab-btn"
          :class="{ active: menuSubTab === 'items' }"
          :aria-selected="menuSubTab === 'items'"
          @click="menuSubTab = 'items'"
        >
          🍽️ Menu Items
        </button>
        <button
          type="button"
          role="tab"
          class="subtab-btn"
          :class="{ active: menuSubTab === 'categories' }"
          :aria-selected="menuSubTab === 'categories'"
          @click="menuSubTab = 'categories'"
        >
          🏷️ Categories ({{ categoriesList.length }})
        </button>
      </div>

      <AdminMenuManager v-if="menuSubTab === 'items'" :key="menuRefreshKey" />

      <div v-else class="categories-panel">
        <div class="section-top-bar">
          <div>
            <h2 class="section-title">Menu Categories</h2>
            <p class="section-sub">
              Organize food categories shown in the storefront & menu editor
            </p>
          </div>
          <BaseButton variant="primary" size="md" @click="openCreateCategoryModal">
            + Add Category
          </BaseButton>
        </div>

        <p
          v-if="categoryActionError"
          class="modal-error-banner"
          style="margin-bottom: 16px"
          role="alert"
        >
          {{ categoryActionError }}
        </p>

        <div class="table-container">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Category Name</th>
                <th>Slug</th>
                <th>Menu Items</th>
                <th>Status</th>
                <th class="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="isLoadingCategories">
                <td colspan="6" class="table-empty-cell">Loading categories...</td>
              </tr>
              <tr v-else-if="categoriesList.length === 0">
                <td colspan="6" class="table-empty-cell">No categories found.</td>
              </tr>
              <tr v-else v-for="cat in categoriesList" :key="cat.id">
                <td class="tabular-nums font-bold">#{{ cat.display_order }}</td>
                <td class="font-bold">{{ cat.name }}</td>
                <td class="font-mono text-muted">{{ cat.slug }}</td>
                <td class="tabular-nums">{{ cat.menu_items_count ?? 0 }}</td>
                <td>
                  <BaseBadge :variant="cat.is_active ? 'ready' : 'neutral'">
                    {{ cat.is_active ? 'Active' : 'Hidden' }}
                  </BaseBadge>
                </td>
                <td class="text-right">
                  <div class="row-actions-inline">
                    <button
                      type="button"
                      class="action-link-btn"
                      @click="openEditCategoryModal(cat)"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      class="toggle-status-btn deactivate"
                      @click="handleDeleteCategory(cat)"
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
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
              <th>Phone</th>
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
                <td><div class="skel-line skel-w-sm shimmer"></div></td>
                <td class="text-right">
                  <div class="skel-line skel-w-sm skel-ml-auto shimmer"></div>
                </td>
              </tr>
            </template>
            <tr v-else-if="staffList.length === 0">
              <td colspan="6" class="table-empty-cell">No staff accounts found.</td>
            </tr>
            <tr v-else v-for="staff in staffList" :key="staff.id">
              <td class="font-bold">{{ staff.name }}</td>
              <td>{{ staff.email }}</td>
              <td class="tabular-nums">{{ staff.phone_number || '—' }}</td>
              <td>
                <span class="role-chip">{{ staff.role }}</span>
              </td>
              <td>
                <BaseBadge :variant="staff.is_active ? 'ready' : 'neutral'">
                  {{ staff.is_active ? 'Active' : 'Deactivated' }}
                </BaseBadge>
              </td>
              <td class="text-right">
                <div class="row-actions-inline">
                  <button type="button" class="action-link-btn" @click="openEditStaffModal(staff)">
                    Edit / Reset PW
                  </button>
                  <button
                    type="button"
                    class="toggle-status-btn"
                    :class="{ deactivate: staff.is_active }"
                    @click="toggleStaffStatus(staff)"
                  >
                    {{ staff.is_active ? 'Deactivate' : 'Activate' }}
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Tab 4: Transaction Logs & System Audit Trail -->
    <section v-else-if="activeTab === 'audit'" class="audit-section">
      <div class="subtab-bar" role="tablist" aria-label="Logs views">
        <button
          type="button"
          role="tab"
          class="subtab-btn"
          :class="{ active: auditSubTab === 'transactions' }"
          :aria-selected="auditSubTab === 'transactions'"
          @click="auditSubTab = 'transactions'"
        >
          💳 Order & Payment Transactions
        </button>
        <button
          type="button"
          role="tab"
          class="subtab-btn"
          :class="{ active: auditSubTab === 'audit' }"
          :aria-selected="auditSubTab === 'audit'"
          @click="auditSubTab = 'audit'"
        >
          🛡️ System Audit Trail
        </button>
      </div>

      <!-- Full Order & Payment Transaction Logs -->
      <div v-if="auditSubTab === 'transactions'">
        <div class="section-top-bar">
          <div>
            <h2 class="section-title">User ↔ Staff Transaction Logs</h2>
            <p class="section-sub">
              Complete record of orders, GCash reference numbers, counter cash sukli, and staff
              verifications
            </p>
          </div>
        </div>

        <form class="filter-toolbar" @submit.prevent="fetchTransactions(1)">
          <input
            v-model="txSearch"
            type="search"
            class="form-input filter-search"
            placeholder="Search queue #, customer, UUID, or GCash ref #..."
            aria-label="Search transactions"
            @input="scheduleTxSearch"
          />
          <select
            v-model="txStatusFilter"
            class="form-input filter-select"
            aria-label="Filter order status"
            @change="fetchTransactions(1)"
          >
            <option value="">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="preparing">Preparing</option>
            <option value="ready">Ready</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <select
            v-model="txPaymentFilter"
            class="form-input filter-select"
            aria-label="Filter payment method"
            @change="fetchTransactions(1)"
          >
            <option value="">All Payments</option>
            <option value="gcash">GCash</option>
            <option value="counter_cash">Counter Cash</option>
          </select>
          <input
            v-model="txStartDate"
            type="date"
            class="form-input filter-date"
            aria-label="Start date"
            @change="fetchTransactions(1)"
          />
          <input
            v-model="txEndDate"
            type="date"
            class="form-input filter-date"
            aria-label="End date"
            @change="fetchTransactions(1)"
          />
          <BaseButton type="submit" variant="primary" size="sm">Filter</BaseButton>
          <BaseButton type="button" variant="ghost" size="sm" @click="resetTransactionFilters"
            >Reset</BaseButton
          >
        </form>

        <div class="table-container">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Queue #</th>
                <th>Date / Time</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Payment & Ref / Sukli</th>
                <th>Status</th>
                <th>Verified By</th>
                <th class="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="isLoadingTransactions">
                <td colspan="8" class="table-empty-cell">Loading transaction logs...</td>
              </tr>
              <tr v-else-if="transactionsList.length === 0">
                <td colspan="8" class="table-empty-cell">No transactions matched your filters.</td>
              </tr>
              <tr v-else v-for="tx in transactionsList" :key="tx.order_id">
                <td class="font-bold tabular-nums">{{ tx.queue_number }}</td>
                <td class="tabular-nums text-muted" style="font-size: 12px">{{ tx.created_at }}</td>
                <td>
                  <div class="font-bold">{{ tx.customer_name }}</div>
                  <div class="text-muted" style="font-size: 11px">{{ tx.customer_type }}</div>
                </td>
                <td class="details-cell">{{ tx.items_summary }}</td>
                <td class="details-cell">
                  <div class="font-bold">
                    {{ tx.payment_method === 'gcash' ? 'GCash' : 'Counter Cash' }}
                    <span class="pay-chip" :class="tx.payment_status"
                      >({{ tx.payment_status }})</span
                    >
                  </div>
                  <div v-if="tx.reference_number" style="font-size: 12px">
                    Ref: {{ tx.reference_number }}
                  </div>
                  <div v-else-if="tx.cash_received !== null" style="font-size: 12px">
                    Cash: ₱{{ Number(tx.cash_received).toFixed(2) }} · Change: ₱{{
                      Number(tx.change_amount || 0).toFixed(2)
                    }}
                  </div>
                </td>
                <td>
                  <BaseBadge
                    :variant="
                      tx.status === 'completed' || tx.status === 'ready'
                        ? 'ready'
                        : tx.status === 'cancelled'
                          ? 'neutral'
                          : 'pending'
                    "
                  >
                    {{ tx.status }}
                  </BaseBadge>
                  <div
                    v-if="tx.cancellation_reason"
                    class="text-muted"
                    style="font-size: 11px; margin-top: 4px"
                  >
                    Reason: {{ tx.cancellation_reason }}
                  </div>
                </td>
                <td class="details-cell">{{ tx.verified_by || '—' }}</td>
                <td class="text-right font-bold tabular-nums">
                  ₱{{ Number(tx.total_amount).toFixed(2) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="txPagination.last_page > 1" class="admin-pagination">
          <BaseButton
            variant="outline"
            size="sm"
            :disabled="txPagination.current_page <= 1 || isLoadingTransactions"
            @click="fetchTransactions(txPagination.current_page - 1)"
          >
            ← Prev
          </BaseButton>
          <span class="pagination-info tabular-nums">
            Page {{ txPagination.current_page }} of {{ txPagination.last_page }} ({{
              txPagination.total
            }}
            records)
          </span>
          <BaseButton
            variant="outline"
            size="sm"
            :disabled="txPagination.current_page >= txPagination.last_page || isLoadingTransactions"
            @click="fetchTransactions(txPagination.current_page + 1)"
          >
            Next →
          </BaseButton>
        </div>
      </div>

      <!-- Immutable System Audit Trail -->
      <div v-else>
        <div class="section-top-bar">
          <div>
            <h2 class="section-title">System Audit Trail</h2>
            <p class="section-sub">
              Immutable log of cashier actions, order edits, category changes, and staff updates
            </p>
          </div>
          <span class="audit-count-pill tabular-nums">
            {{ auditPagination.total }} {{ auditPagination.total === 1 ? 'event' : 'events' }}
          </span>
        </div>

        <form class="filter-toolbar" @submit.prevent="fetchAuditLogs(1)">
          <input
            v-model="auditSearch"
            type="search"
            class="form-input filter-search"
            placeholder="Search action, actor name, entity, or details..."
            aria-label="Search audit logs"
            @input="scheduleAuditSearch"
          />
          <select
            v-model="auditActionFilter"
            class="form-input filter-select"
            aria-label="Filter audit action"
            @change="fetchAuditLogs(1)"
          >
            <option value="">All Actions</option>
            <optgroup
              v-for="group in AUDIT_ACTION_GROUPS"
              :key="group.label"
              :label="group.label"
            >
              <option v-for="actionCode in group.options" :key="actionCode" :value="actionCode">
                {{ getActionMeta(actionCode).label }}
              </option>
            </optgroup>
          </select>
          <select
            v-model="auditRoleFilter"
            class="form-input filter-select"
            aria-label="Filter actor role"
            @change="fetchAuditLogs(1)"
          >
            <option value="">All Roles</option>
            <option value="admin">Admin</option>
            <option value="staff">Staff</option>
            <option value="customer">Customer</option>
            <option value="system">System / Guest</option>
          </select>
          <input
            v-model="auditStartDate"
            type="date"
            class="form-input filter-date"
            aria-label="Audit start date"
            @change="fetchAuditLogs(1)"
          />
          <input
            v-model="auditEndDate"
            type="date"
            class="form-input filter-date"
            aria-label="Audit end date"
            @change="fetchAuditLogs(1)"
          />
          <BaseButton type="submit" variant="primary" size="sm">Filter</BaseButton>
          <BaseButton
            type="button"
            variant="ghost"
            size="sm"
            :disabled="!hasActiveAuditFilters"
            @click="resetAuditFilters"
            >Reset</BaseButton
          >
        </form>

        <div
          class="table-container audit-table-container"
          role="region"
          aria-label="System Audit Trail"
          tabindex="0"
        >
          <table class="admin-table audit-table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Action</th>
                <th>Actor</th>
                <th>Target</th>
                <th>Details</th>
                <th class="text-right">Inspect</th>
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
                  <td><div class="skel-line skel-w-sm skel-ml-auto shimmer"></div></td>
                </tr>
              </template>
              <tr v-else-if="formattedAuditLogs.length === 0">
                <td colspan="6" class="table-empty-cell">
                  {{
                    hasActiveAuditFilters
                      ? 'No audit logs match your current filters.'
                      : 'No audit logs recorded yet.'
                  }}
                </td>
              </tr>
              <tr v-else v-for="entry in formattedAuditLogs" :key="entry.raw.id">
                <td data-label="Timestamp" class="audit-col-time tabular-nums">
                  <div class="audit-date">{{ entry.timestamp.date }}</div>
                  <div v-if="entry.timestamp.time" class="audit-time">{{ entry.timestamp.time }}</div>
                </td>
                <td data-label="Action" class="audit-col-action">
                  <BaseBadge :variant="entry.actionMeta.variant" size="sm">
                    {{ entry.actionMeta.label }}
                  </BaseBadge>
                </td>
                <td data-label="Actor" class="audit-col-actor">
                  <div class="audit-actor-name">{{ entry.actor.name }}</div>
                  <div class="audit-actor-role">{{ entry.actor.roleLabel }}</div>
                </td>
                <td data-label="Target" class="audit-col-target tabular-nums">
                  <div class="audit-target-primary">{{ entry.target.primary }}</div>
                  <div v-if="entry.target.secondary" class="audit-target-secondary">
                    {{ entry.target.secondary }}
                  </div>
                </td>
                <td data-label="Details" class="audit-col-details">
                  <div class="audit-summary">{{ entry.formattedDetails.summary }}</div>
                  <div v-if="entry.formattedDetails.chips.length > 0" class="audit-chip-list">
                    <template
                      v-for="(chip, idx) in entry.formattedDetails.chips"
                      :key="`${entry.raw.id}-chip-${idx}`"
                    >
                      <a
                        v-if="chip.href"
                        :href="chip.href"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="audit-chip audit-chip-link"
                        :class="`tone-${chip.tone}`"
                      >
                        <span class="audit-chip-label">{{ chip.label }}:</span>
                        <span class="audit-chip-value">{{ chip.value }} ↗</span>
                      </a>
                      <span v-else class="audit-chip" :class="`tone-${chip.tone}`">
                        <span class="audit-chip-label">{{ chip.label }}:</span>
                        <span class="audit-chip-value">{{ chip.value }}</span>
                      </span>
                    </template>
                  </div>
                </td>
                <td data-label="Inspect" class="audit-col-inspect text-right">
                  <button
                    type="button"
                    class="action-link-btn audit-inspect-btn"
                    :aria-label="`Inspect audit log #${entry.raw.id}`"
                    @click="openAuditInspector(entry)"
                  >
                    Details
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="auditPagination.last_page > 1" class="admin-pagination">
          <BaseButton
            variant="outline"
            size="sm"
            :disabled="auditPagination.current_page <= 1 || isLoadingLogs"
            @click="fetchAuditLogs(auditPagination.current_page - 1)"
          >
            ← Prev
          </BaseButton>
          <span class="pagination-info tabular-nums">
            Page {{ auditPagination.current_page }} of {{ auditPagination.last_page }} ({{
              auditPagination.total
            }}
            logs)
          </span>
          <BaseButton
            variant="outline"
            size="sm"
            :disabled="auditPagination.current_page >= auditPagination.last_page || isLoadingLogs"
            @click="fetchAuditLogs(auditPagination.current_page + 1)"
          >
            Next →
          </BaseButton>
        </div>
      </div>
    </section>

    <!-- Tab 5: Customer Reviews -->
    <section v-else-if="activeTab === 'reviews'">
      <AdminReviews />
    </section>

    <!-- Tab 6: Announcements, Promotions & Help/Support Inbox -->
    <section v-else-if="activeTab === 'inbox'" class="inbox-section">
      <div class="subtab-bar" role="tablist" aria-label="Support and promotions tabs">
        <button
          type="button"
          role="tab"
          class="subtab-btn"
          :class="{ active: inboxSubTab === 'announcements' }"
          @click="inboxSubTab = 'announcements'"
        >
          📢 Promotions &amp; Announcements ({{ announcementsList.length }})
        </button>
        <button
          type="button"
          role="tab"
          class="subtab-btn"
          :class="{ active: inboxSubTab === 'tickets' }"
          @click="inboxSubTab = 'tickets'"
        >
          🆘 Support Requests ({{ ticketsPagination.total }})
        </button>
      </div>

      <!-- Announcements & Promotions Manager -->
      <div v-if="inboxSubTab === 'announcements'">
        <div class="section-top-bar">
          <div>
            <h2 class="section-title">Promotions &amp; Announcements</h2>
            <p class="section-sub">
              Broadcast canteen promos and news to users who have Promotions &amp; Announcements
              enabled
            </p>
          </div>
          <BaseButton variant="primary" size="md" @click="openCreateAnnouncementModal">
            + Post Announcement / Promo
          </BaseButton>
        </div>

        <form class="filter-toolbar" @submit.prevent="fetchAnnouncements">
          <input
            v-model="annSearch"
            type="search"
            class="form-input filter-search"
            placeholder="Search announcement title or message..."
            aria-label="Search announcements"
            @input="scheduleAnnSearch"
          />
          <select
            v-model="annTypeFilter"
            class="form-input filter-select"
            aria-label="Filter announcement type"
            @change="fetchAnnouncements"
          >
            <option value="">All Types</option>
            <option value="promotion">Promotion</option>
            <option value="announcement">Announcement</option>
          </select>
          <BaseButton type="submit" variant="primary" size="sm">Filter</BaseButton>
          <BaseButton type="button" variant="ghost" size="sm" @click="resetAnnouncementFilters">
            Reset
          </BaseButton>
        </form>

        <div class="table-container">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Title &amp; Message</th>
                <th>Status</th>
                <th>Posted</th>
                <th class="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="isLoadingAnnouncements">
                <td colspan="5" class="table-empty-cell">Loading announcements...</td>
              </tr>
              <tr v-else-if="announcementsList.length === 0">
                <td colspan="5" class="table-empty-cell">No announcements found.</td>
              </tr>
              <tr v-else v-for="ann in announcementsList" :key="ann.id">
                <td>
                  <BaseBadge :variant="ann.type === 'promotion' ? 'preparing' : 'pending'">
                    {{ ann.type }}
                  </BaseBadge>
                </td>
                <td>
                  <div class="font-bold">{{ ann.title }}</div>
                  <div class="details-cell">{{ ann.message }}</div>
                </td>
                <td>
                  <BaseBadge :variant="ann.is_active ? 'ready' : 'neutral'">
                    {{ ann.is_active ? 'Active' : 'Hidden' }}
                  </BaseBadge>
                </td>
                <td class="text-muted" style="font-size: 12px">{{ ann.created_at }}</td>
                <td class="text-right">
                  <div class="row-actions-inline">
                    <button
                      type="button"
                      class="action-link-btn"
                      @click="openEditAnnouncementModal(ann)"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      class="toggle-status-btn deactivate"
                      @click="handleDeleteAnnouncement(ann)"
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Support Tickets Inbox -->
      <div v-else>
        <div class="section-top-bar">
          <div>
            <h2 class="section-title">Help &amp; Support Inbox</h2>
            <p class="section-sub">Review and reply to support requests across all user roles</p>
          </div>
        </div>

        <form class="filter-toolbar" @submit.prevent="fetchSupportTickets(1)">
          <input
            v-model="ticketSearch"
            type="search"
            class="form-input filter-search"
            placeholder="Search subject, message, or sender..."
            aria-label="Search support tickets"
            @input="scheduleTicketSearch"
          />
          <select
            v-model="ticketStatusFilter"
            class="form-input filter-select"
            aria-label="Filter ticket status"
            @change="fetchSupportTickets(1)"
          >
            <option value="">All Statuses</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
          </select>
          <select
            v-model="ticketCategoryFilter"
            class="form-input filter-select"
            aria-label="Filter ticket category"
            @change="fetchSupportTickets(1)"
          >
            <option value="">All Categories</option>
            <option value="order_issue">Order Issue</option>
            <option value="payment">Payment</option>
            <option value="menu">Menu</option>
            <option value="account">Account</option>
            <option value="general">General</option>
          </select>
          <BaseButton type="submit" variant="primary" size="sm">Filter</BaseButton>
          <BaseButton type="button" variant="ghost" size="sm" @click="resetTicketFilters">
            Reset
          </BaseButton>
        </form>

        <div class="table-container">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Sender</th>
                <th>Topic</th>
                <th>Subject &amp; Message</th>
                <th>Status</th>
                <th>Date</th>
                <th class="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="isLoadingTickets">
                <td colspan="6" class="table-empty-cell">Loading support requests...</td>
              </tr>
              <tr v-else-if="supportTicketsList.length === 0">
                <td colspan="6" class="table-empty-cell">
                  No support requests matched your filters.
                </td>
              </tr>
              <tr v-else v-for="t in supportTicketsList" :key="t.id">
                <td>
                  <div class="font-bold">{{ t.sender_name }}</div>
                  <div class="text-muted" style="font-size: 11px">
                    {{ t.sender_role }} • {{ t.sender_email }}
                  </div>
                </td>
                <td style="text-transform: capitalize">{{ t.category.replace('_', ' ') }}</td>
                <td>
                  <div class="font-bold">{{ t.subject }}</div>
                  <div class="details-cell">{{ t.message }}</div>
                  <div v-if="t.admin_reply" class="details-cell" style="margin-top: 4px">
                    <strong>Reply:</strong> {{ t.admin_reply }}
                  </div>
                </td>
                <td>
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
                </td>
                <td class="text-muted" style="font-size: 12px">{{ t.created_at }}</td>
                <td class="text-right">
                  <button type="button" class="action-link-btn" @click="openTicketModal(t)">
                    Reply / Update
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="ticketsPagination.last_page > 1" class="admin-pagination">
          <BaseButton
            variant="outline"
            size="sm"
            :disabled="ticketsPagination.current_page <= 1 || isLoadingTickets"
            @click="fetchSupportTickets(ticketsPagination.current_page - 1)"
          >
            ← Prev
          </BaseButton>
          <span class="pagination-info tabular-nums">
            Page {{ ticketsPagination.current_page }} of {{ ticketsPagination.last_page }}
          </span>
          <BaseButton
            variant="outline"
            size="sm"
            :disabled="
              ticketsPagination.current_page >= ticketsPagination.last_page || isLoadingTickets
            "
            @click="fetchSupportTickets(ticketsPagination.current_page + 1)"
          >
            Next →
          </BaseButton>
        </div>
      </div>
    </section>

    <!-- Announcement / Promotion Modal -->
    <BaseModal
      :is-open="isAnnouncementModalOpen"
      :title="
        isEditingAnnouncement ? 'Edit Announcement / Promotion' : 'Post Announcement / Promotion'
      "
      max-width="500px"
      @close="isAnnouncementModalOpen = false"
    >
      <form class="staff-form" @submit.prevent="handleSaveAnnouncement">
        <p v-if="announcementError" class="modal-error-banner" role="alert">
          {{ announcementError }}
        </p>
        <div class="form-group">
          <label for="annTypeInput" class="form-label">Type *</label>
          <select id="annTypeInput" v-model="annFormType" class="form-input">
            <option value="announcement">Announcement</option>
            <option value="promotion">Promotion</option>
          </select>
        </div>
        <div class="form-group">
          <label for="annTitleInput" class="form-label">Title *</label>
          <input
            id="annTitleInput"
            v-model="annFormTitle"
            type="text"
            class="form-input"
            placeholder="e.g., Afternoon Merienda Combo Promo"
            required
          />
        </div>
        <div class="form-group">
          <label for="annMsgInput" class="form-label">Message *</label>
          <textarea
            id="annMsgInput"
            v-model="annFormMessage"
            rows="4"
            class="form-input"
            placeholder="Write the message shown in customers' notification bell panel..."
            required
          ></textarea>
        </div>
        <label class="checkbox-inline">
          <input v-model="annFormActive" type="checkbox" />
          <span>Active (visible in user notifications)</span>
        </label>
      </form>

      <template #footer>
        <BaseButton variant="ghost" size="md" @click="isAnnouncementModalOpen = false">
          Cancel
        </BaseButton>
        <BaseButton
          variant="primary"
          size="md"
          :disabled="isSavingAnnouncement"
          @click="handleSaveAnnouncement"
        >
          {{ isSavingAnnouncement ? 'Saving...' : 'Save Announcement' }}
        </BaseButton>
      </template>
    </BaseModal>

    <!-- Support Ticket Reply Modal -->
    <BaseModal
      :is-open="isTicketModalOpen"
      title="Respond to Support Request"
      max-width="500px"
      @close="isTicketModalOpen = false"
    >
      <form v-if="selectedTicket" class="staff-form" @submit.prevent="handleUpdateTicket">
        <p v-if="ticketModalError" class="modal-error-banner" role="alert">
          {{ ticketModalError }}
        </p>
        <div class="ticket-summary-box">
          <strong>{{ selectedTicket.subject }}</strong>
          <p>{{ selectedTicket.message }}</p>
        </div>
        <div class="form-group">
          <label for="ticketStatusInput" class="form-label">Status</label>
          <select id="ticketStatusInput" v-model="ticketReplyStatus" class="form-input">
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
          </select>
        </div>
        <div class="form-group">
          <label for="ticketReplyInput" class="form-label">Admin Reply</label>
          <textarea
            id="ticketReplyInput"
            v-model="ticketAdminReply"
            rows="4"
            class="form-input"
            placeholder="Write an update or resolution for the user..."
          ></textarea>
        </div>
      </form>

      <template #footer>
        <BaseButton variant="ghost" size="md" @click="isTicketModalOpen = false">Cancel</BaseButton>
        <BaseButton
          variant="primary"
          size="md"
          :disabled="isUpdatingTicket"
          @click="handleUpdateTicket"
        >
          {{ isUpdatingTicket ? 'Saving...' : 'Save Response' }}
        </BaseButton>
      </template>
    </BaseModal>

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

    <!-- Edit Staff / Reset Password Modal -->
    <BaseModal
      :is-open="isEditStaffModalOpen"
      title="Edit Staff Account & Password"
      max-width="480px"
      @close="isEditStaffModalOpen = false"
    >
      <form class="staff-form" @submit.prevent="handleUpdateStaff">
        <p v-if="editStaffError" class="modal-error-banner" role="alert">{{ editStaffError }}</p>
        <div class="form-group">
          <label for="editStaffName" class="form-label">Full Name *</label>
          <input
            id="editStaffName"
            v-model="editStaffName"
            type="text"
            class="form-input"
            required
          />
        </div>
        <div class="form-group">
          <label for="editStaffEmail" class="form-label">Email Address *</label>
          <input
            id="editStaffEmail"
            v-model="editStaffEmail"
            type="email"
            class="form-input"
            required
          />
        </div>
        <div class="form-group">
          <label for="editStaffPhone" class="form-label">Phone Number</label>
          <input
            id="editStaffPhone"
            v-model="editStaffPhone"
            type="tel"
            class="form-input"
            placeholder="e.g., 0917-123-4567"
          />
        </div>
        <div class="form-group">
          <label for="editStaffPassword" class="form-label">Reset Password (Optional)</label>
          <input
            id="editStaffPassword"
            v-model="editStaffPassword"
            type="password"
            class="form-input"
            placeholder="Leave blank to keep current password (min 8 chars)"
          />
        </div>
      </form>

      <template #footer>
        <BaseButton variant="ghost" size="md" @click="isEditStaffModalOpen = false">
          Cancel
        </BaseButton>
        <BaseButton
          variant="primary"
          size="md"
          :disabled="isUpdatingStaff"
          @click="handleUpdateStaff"
        >
          {{ isUpdatingStaff ? 'Saving...' : 'Save Changes' }}
        </BaseButton>
      </template>
    </BaseModal>

    <!-- Create / Edit Category Modal -->
    <BaseModal
      :is-open="isCategoryModalOpen"
      :title="isEditingCategory ? 'Edit Category' : 'Add Category'"
      max-width="440px"
      @close="isCategoryModalOpen = false"
    >
      <form class="staff-form" @submit.prevent="handleSaveCategory">
        <p v-if="categoryModalError" class="modal-error-banner" role="alert">
          {{ categoryModalError }}
        </p>
        <div class="form-group">
          <label for="categoryNameInput" class="form-label">Category Name *</label>
          <input
            id="categoryNameInput"
            v-model="categoryFormName"
            type="text"
            class="form-input"
            placeholder="e.g., Desserts"
            required
          />
        </div>
        <div class="form-group">
          <label for="categoryOrderInput" class="form-label">Display Order</label>
          <input
            id="categoryOrderInput"
            v-model.number="categoryFormOrder"
            type="number"
            min="0"
            max="999"
            class="form-input"
          />
        </div>
        <label class="checkbox-inline">
          <input v-model="categoryFormActive" type="checkbox" />
          <span>Active in menu storefront</span>
        </label>
      </form>

      <template #footer>
        <BaseButton variant="ghost" size="md" @click="isCategoryModalOpen = false">
          Cancel
        </BaseButton>
        <BaseButton
          variant="primary"
          size="md"
          :disabled="isSavingCategory"
          @click="handleSaveCategory"
        >
          {{
            isSavingCategory ? 'Saving...' : isEditingCategory ? 'Save Category' : 'Create Category'
          }}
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

    <!-- Audit Entry Inspector Modal -->
    <BaseModal
      :is-open="Boolean(selectedAuditEntry)"
      title="Audit Event Details"
      max-width="560px"
      @close="closeAuditInspector"
    >
      <div v-if="selectedAuditEntry" class="audit-modal-body">
        <div class="audit-modal-top">
          <BaseBadge :variant="selectedAuditEntry.actionMeta.variant" size="md">
            {{ selectedAuditEntry.actionMeta.label }}
          </BaseBadge>
          <span class="audit-modal-code tabular-nums">
            Event #{{ selectedAuditEntry.raw.id }} · {{ selectedAuditEntry.raw.action }}
          </span>
        </div>

        <p class="audit-modal-summary">{{ selectedAuditEntry.formattedDetails.summary }}</p>

        <dl class="audit-meta-grid">
          <div class="audit-meta-item">
            <dt>Timestamp</dt>
            <dd class="tabular-nums">{{ selectedAuditEntry.raw.created_at || '—' }}</dd>
          </div>
          <div class="audit-meta-item">
            <dt>Actor</dt>
            <dd>
              {{ selectedAuditEntry.actor.name }}
              <span class="audit-modal-role">({{ selectedAuditEntry.actor.roleLabel }})</span>
            </dd>
          </div>
          <div class="audit-meta-item">
            <dt>Target</dt>
            <dd class="tabular-nums">{{ selectedAuditEntry.target.primary }}</dd>
          </div>
          <div class="audit-meta-item">
            <dt>IP Address</dt>
            <dd class="tabular-nums">{{ selectedAuditEntry.raw.ip_address || '—' }}</dd>
          </div>
        </dl>

        <div v-if="selectedAuditEntry.rawFields.length > 0" class="audit-fields-box">
          <h4 class="audit-fields-heading">Recorded Properties</h4>
          <dl class="audit-fields-list">
            <div
              v-for="field in selectedAuditEntry.rawFields"
              :key="field.key"
              class="audit-field-row"
            >
              <dt>{{ field.label }}</dt>
              <dd class="tabular-nums">
                <a
                  v-if="field.isUrl"
                  :href="field.rawUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="audit-field-url"
                >
                  {{ field.rawUrl }} ↗
                </a>
                <span v-else>{{ field.value }}</span>
              </dd>
            </div>
          </dl>
        </div>

        <div class="audit-raw-toggle-row">
          <button
            type="button"
            class="action-link-btn"
            @click="showRawAuditJson = !showRawAuditJson"
          >
            {{ showRawAuditJson ? 'Hide Raw JSON' : 'View Raw JSON' }}
          </button>
        </div>

        <pre v-if="showRawAuditJson" class="audit-raw-json">{{
          JSON.stringify(selectedAuditEntry.details, null, 2)
        }}</pre>
      </div>

      <template #footer>
        <BaseButton variant="primary" size="md" @click="closeAuditInspector">Close</BaseButton>
      </template>
    </BaseModal>

    <!-- Non-blocking AJAX Delete Confirmation Modal -->
    <ConfirmModal
      :is-open="confirmDialog.isOpen"
      :title="confirmDialog.title"
      :message="confirmDialog.message"
      :confirm-label="confirmDialog.confirmLabel"
      confirm-variant="danger"
      @confirm="executeConfirmDialog"
      @cancel="confirmDialog.isOpen = false"
    />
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

@media (hover: hover) and (pointer: fine) {
  .admin-table tr:hover td {
    background-color: var(--color-bg-subtle);
  }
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
  padding: 6px 12px;
  min-height: 36px;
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
  width: 100%;
  max-width: 100%;
  min-width: 0;
  min-height: 44px;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  background-color: var(--color-bg-subtle);
  font-size: 15px;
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

.subtab-bar {
  display: inline-flex;
  flex-wrap: wrap;
  max-width: 100%;
  gap: var(--space-2);
  margin-bottom: var(--space-4);
  background-color: var(--color-bg-subtle);
  padding: 4px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-subtle);
}

.subtab-btn {
  border: none;
  background: transparent;
  min-height: 44px;
  padding: 8px 14px;
  border-radius: var(--radius-sm);
  font-size: 13px;
  font-weight: 700;
  color: var(--color-text-secondary);
  cursor: pointer;
}

.subtab-btn.active {
  background-color: var(--color-bg-surface);
  color: var(--color-primary-base);
  box-shadow: var(--shadow-subtle);
}

.row-actions-inline {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.action-link-btn {
  background: transparent;
  border: 1px solid var(--color-border-default);
  padding: 6px 12px;
  min-height: 36px;
  border-radius: var(--radius-sm);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  color: var(--color-primary-base);
}

.filter-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  margin-bottom: var(--space-4);
}

.filter-search {
  flex: 1 1 220px;
  min-width: 0;
}

.filter-select,
.filter-date {
  width: auto;
  flex: 0 1 auto;
  min-width: 140px;
}

@media (max-width: 640px) {
  .admin-dashboard {
    padding: var(--space-4) var(--space-3);
  }

  .admin-title {
    font-size: 22px;
  }

  .subtab-bar {
    display: flex;
    width: 100%;
  }

  .subtab-btn {
    flex: 1 1 auto;
  }

  .filter-search,
  .filter-select,
  .filter-date {
    width: 100%;
    flex: 1 1 100%;
  }
}

.pay-chip {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
}

.pay-chip.verified {
  color: var(--status-ready-accent);
}

.pay-chip.pending {
  color: var(--status-pending-text);
}

.admin-pagination {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: var(--space-4);
  margin-top: var(--space-4);
}

.pagination-info {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-secondary);
}

.checkbox-inline {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary);
}

.ticket-summary-box {
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background-color: var(--color-bg-subtle);
  border: 1px solid var(--color-border-subtle);
}

.ticket-summary-box strong {
  display: block;
  margin-bottom: 4px;
  color: var(--color-text-primary);
}

.ticket-summary-box p {
  margin: 0;
  font-size: 13px;
  color: var(--color-text-secondary);
}

/* System Audit Trail Organization & Responsive Table */
.audit-count-pill {
  display: inline-flex;
  align-items: center;
  padding: 6px 12px;
  border-radius: var(--radius-full);
  background-color: var(--color-bg-subtle);
  border: 1px solid var(--color-border-default);
  color: var(--color-text-secondary);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}

.audit-table-container {
  container-type: inline-size;
}

.audit-table {
  table-layout: auto;
}

.audit-table td {
  vertical-align: top;
}

.audit-col-time,
.audit-col-action,
.audit-col-target,
.audit-col-inspect {
  white-space: nowrap;
}

.audit-date {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary);
  line-height: 1.35;
}

.audit-time {
  font-size: 12px;
  color: var(--color-text-muted);
  margin-top: 2px;
}

.audit-actor-name {
  font-size: 13px;
  font-weight: 700;
  color: var(--color-text-primary);
  line-height: 1.35;
}

.audit-actor-role {
  font-size: 11px;
  font-weight: 600;
  color: var(--color-text-muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  margin-top: 2px;
}

.audit-target-primary {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary);
  line-height: 1.35;
}

.audit-target-secondary {
  font-size: 12px;
  color: var(--color-text-muted);
  margin-top: 2px;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.audit-col-details {
  min-width: 260px;
  max-width: 440px;
}

.audit-summary {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary);
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.audit-chip-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}

.audit-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: var(--radius-sm);
  background-color: var(--color-bg-subtle);
  border: 1px solid var(--color-border-subtle);
  font-size: 12px;
  line-height: 1.25;
  max-width: 100%;
  font-variant-numeric: tabular-nums;
  font-feature-settings: 'tnum';
}

.audit-chip-label {
  color: var(--color-text-muted);
  font-weight: 600;
}

.audit-chip-value {
  color: var(--color-text-primary);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.audit-chip.tone-accent {
  background-color: var(--color-primary-subtle);
  border-color: rgba(234, 88, 12, 0.28);
}

.audit-chip.tone-accent .audit-chip-value {
  color: var(--color-primary-base);
}

.audit-chip.tone-ready {
  background-color: var(--status-ready-bg);
  border-color: rgba(22, 163, 74, 0.25);
}

.audit-chip.tone-ready .audit-chip-value {
  color: var(--status-ready-text);
}

.audit-chip.tone-preparing {
  background-color: var(--status-preparing-bg);
  border-color: rgba(234, 88, 12, 0.25);
}

.audit-chip.tone-preparing .audit-chip-value {
  color: var(--status-preparing-text);
}

.audit-chip.tone-danger {
  background-color: var(--status-danger-bg);
  border-color: rgba(220, 38, 38, 0.25);
}

.audit-chip.tone-danger .audit-chip-value {
  color: var(--status-danger-text);
}

.audit-chip-link {
  text-decoration: none;
  transition:
    transform 150ms cubic-bezier(0.23, 1, 0.32, 1),
    border-color 150ms ease;
}

.audit-chip-link:active,
.audit-inspect-btn:active {
  transform: scale(0.97);
}

.audit-inspect-btn {
  min-height: 36px;
  padding: 6px 12px;
  transition:
    transform 150ms cubic-bezier(0.23, 1, 0.32, 1),
    background-color 150ms ease,
    border-color 150ms ease;
}

@media (hover: hover) {
  .audit-chip-link:hover {
    border-color: var(--color-primary-base);
  }

  .audit-inspect-btn:hover {
    background-color: var(--color-primary-subtle);
    border-color: var(--color-primary-base);
  }
}

/* Audit Inspector Modal */
.audit-modal-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.audit-modal-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.audit-modal-code {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-muted);
}

.audit-modal-summary {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--color-text-primary);
  line-height: 1.4;
}

.audit-meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-3);
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background-color: var(--color-bg-subtle);
  border: 1px solid var(--color-border-subtle);
}

.audit-meta-item dt {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--color-text-muted);
  margin-bottom: 2px;
}

.audit-meta-item dd {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary);
  overflow-wrap: anywhere;
}

.audit-modal-role {
  color: var(--color-text-muted);
  font-weight: 500;
}

.audit-fields-box {
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  padding: var(--space-3);
}

.audit-fields-heading {
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--color-text-secondary);
  margin-bottom: var(--space-2);
}

.audit-fields-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.audit-field-row {
  display: grid;
  grid-template-columns: minmax(110px, 140px) minmax(0, 1fr);
  gap: var(--space-2);
  font-size: 13px;
  padding-top: 6px;
  border-top: 1px solid var(--color-border-subtle);
}

.audit-field-row:first-child {
  padding-top: 0;
  border-top: none;
}

.audit-field-row dt {
  color: var(--color-text-muted);
  font-weight: 600;
}

.audit-field-row dd {
  color: var(--color-text-primary);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.audit-field-url {
  color: var(--color-primary-base);
  text-decoration: underline;
  text-underline-offset: 2px;
  word-break: break-all;
}

.audit-raw-toggle-row {
  display: flex;
  justify-content: flex-end;
}

.audit-raw-json {
  margin: 0;
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background-color: var(--color-bg-subtle);
  border: 1px solid var(--color-border-default);
  color: var(--color-text-secondary);
  font-size: 12px;
  line-height: 1.5;
  overflow-x: auto;
  max-height: 220px;
}

@container (width < 760px) {
  .audit-table,
  .audit-table thead,
  .audit-table tbody,
  .audit-table tr,
  .audit-table td {
    display: block;
    width: 100%;
  }

  .audit-table thead {
    display: none;
  }

  .audit-table tbody tr {
    padding: 12px 14px;
    border-bottom: 1px solid var(--color-border-default);
  }

  .audit-table tbody td {
    display: grid;
    grid-template-columns: 84px minmax(0, 1fr);
    column-gap: 12px;
    row-gap: 2px;
    align-items: start;
    padding: 6px 0;
    border-bottom: none;
    white-space: normal;
    text-align: left;
  }

  .audit-table tbody td::before {
    content: attr(data-label);
    grid-column: 1;
    grid-row: 1 / span 4;
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--color-text-muted);
    padding-top: 2px;
  }

  .audit-table tbody td > * {
    grid-column: 2;
    justify-self: start;
    min-width: 0;
    max-width: 100%;
  }

  .audit-table tbody td.table-empty-cell {
    display: block;
    text-align: center;
    padding: 28px 12px !important;
  }

  .audit-table tbody td.table-empty-cell::before {
    content: none;
  }

  .audit-col-details {
    min-width: 0;
    max-width: none;
  }

  .audit-col-inspect {
    padding-top: 8px;
  }

  .audit-inspect-btn {
    min-height: 44px;
    padding: 8px 14px;
  }
}

@media (max-width: 540px) {
  .audit-meta-grid {
    grid-template-columns: 1fr;
  }

  .audit-field-row {
    grid-template-columns: 1fr;
    gap: 2px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .audit-chip-link,
  .audit-inspect-btn {
    transition: none;
  }
}
</style>
