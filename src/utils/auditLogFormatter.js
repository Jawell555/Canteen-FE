const ACTION_META = {
  place_order: { label: 'Order Placed', variant: 'neutral', category: 'Orders' },
  verify_payment: { label: 'Payment Verified', variant: 'ready', category: 'Payments' },
  reject_payment: { label: 'Payment Rejected', variant: 'danger', category: 'Payments' },
  update_order_status: { label: 'Order Status', variant: 'preparing', category: 'Orders' },
  edit_order_items: { label: 'Order Edited', variant: 'pending', category: 'Orders' },
  cancel_order: { label: 'Order Cancelled', variant: 'danger', category: 'Orders' },
  create_menu_item: { label: 'Menu Created', variant: 'ready', category: 'Menu' },
  update_menu_item: { label: 'Menu Updated', variant: 'neutral', category: 'Menu' },
  toggle_menu_active: { label: 'Menu Visibility', variant: 'pending', category: 'Menu' },
  toggle_sold_out: { label: 'Stock Toggled', variant: 'pending', category: 'Menu' },
  reset_daily_stock: { label: 'Stock Reset', variant: 'preparing', category: 'Menu' },
  delete_menu_item: { label: 'Menu Deleted', variant: 'danger', category: 'Menu' },
  create_category: { label: 'Category Created', variant: 'ready', category: 'Categories' },
  update_category: { label: 'Category Updated', variant: 'neutral', category: 'Categories' },
  delete_category: { label: 'Category Deleted', variant: 'danger', category: 'Categories' },
  create_staff_account: { label: 'Staff Created', variant: 'ready', category: 'Staff' },
  update_staff_account: { label: 'Staff Updated', variant: 'neutral', category: 'Staff' },
  reset_staff_password: { label: 'Password Reset', variant: 'pending', category: 'Staff' },
  toggle_staff_active: { label: 'Staff Status', variant: 'pending', category: 'Staff' },
  create_announcement: { label: 'Announcement Posted', variant: 'ready', category: 'Inbox' },
  update_announcement: { label: 'Announcement Updated', variant: 'neutral', category: 'Inbox' },
  delete_announcement: { label: 'Announcement Deleted', variant: 'danger', category: 'Inbox' },
  create_support_ticket: { label: 'Ticket Opened', variant: 'neutral', category: 'Support' },
  update_support_ticket: { label: 'Ticket Updated', variant: 'preparing', category: 'Support' },
  update_gcash_qr: { label: 'GCash QR Updated', variant: 'preparing', category: 'Settings' },
}

export const AUDIT_ACTION_GROUPS = [
  {
    label: 'Orders & Payments',
    options: [
      'place_order',
      'verify_payment',
      'reject_payment',
      'update_order_status',
      'edit_order_items',
      'cancel_order',
    ],
  },
  {
    label: 'Menu & Inventory',
    options: [
      'create_menu_item',
      'update_menu_item',
      'toggle_menu_active',
      'toggle_sold_out',
      'reset_daily_stock',
      'delete_menu_item',
    ],
  },
  {
    label: 'Categories',
    options: ['create_category', 'update_category', 'delete_category'],
  },
  {
    label: 'Staff & Accounts',
    options: [
      'create_staff_account',
      'update_staff_account',
      'reset_staff_password',
      'toggle_staff_active',
    ],
  },
  {
    label: 'Announcements & Support',
    options: [
      'create_announcement',
      'update_announcement',
      'delete_announcement',
      'create_support_ticket',
      'update_support_ticket',
    ],
  },
  {
    label: 'System Settings',
    options: ['update_gcash_qr'],
  },
]

const ENTITY_LABELS = {
  orders: 'Order',
  menu_items: 'Menu Item',
  categories: 'Category',
  users: 'Staff Account',
  announcements: 'Announcement',
  support_tickets: 'Support Ticket',
  AppSetting: 'Payment Setting',
}

const TOKEN_OVERRIDES = {
  gcash: 'GCash',
  gcash_qr_url: 'GCash QR URL',
  counter_cash: 'Counter Cash',
  bulk_active_items: 'Active Menu Items',
  uuid: 'UUID',
  ip: 'IP',
  url: 'URL',
}

function isPresent(value) {
  return value !== null && value !== undefined && value !== ''
}

function isSafeHttpUrl(value) {
  if (typeof value !== 'string') return false
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function formatPeso(value) {
  const num = Number(value)
  if (!Number.isFinite(num)) return String(value ?? '—')
  return `₱${num.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function humanizeToken(value) {
  if (!isPresent(value)) return '—'
  const str = String(value).trim()
  if (TOKEN_OVERRIDES[str]) return TOKEN_OVERRIDES[str]
  return str
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

function formatFieldValue(key, value) {
  if (!isPresent(value)) return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (
    key === 'amount' ||
    key === 'price' ||
    key === 'total_amount' ||
    key === 'previous_total' ||
    key === 'new_total' ||
    key === 'cash_received' ||
    key === 'change_amount'
  ) {
    return formatPeso(value)
  }
  if (key === 'method' || key === 'payment_method') {
    return humanizeToken(value)
  }
  if (typeof value === 'object') {
    return JSON.stringify(value)
  }
  return String(value)
}

function shortenUrlLabel(url) {
  try {
    const parsed = new URL(url)
    const fileName = parsed.pathname.split('/').filter(Boolean).pop() || parsed.hostname
    return fileName.length > 28 ? `${fileName.slice(0, 25)}...` : fileName
  } catch {
    return 'View link'
  }
}

export function parseAuditDetails(log) {
  if (log?.details_data && typeof log.details_data === 'object' && !Array.isArray(log.details_data)) {
    return log.details_data
  }
  if (log?.details && typeof log.details === 'object' && !Array.isArray(log.details)) {
    return log.details
  }
  if (typeof log?.details === 'string' && log.details.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(log.details)
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    } catch {
      return {}
    }
  }
  return {}
}

export function getActionMeta(action, details = {}) {
  if (action === 'update_order_status') {
    const target = String(details?.to || '').toLowerCase()
    const variant =
      target === 'completed' || target === 'ready'
        ? 'ready'
        : target === 'cancelled'
          ? 'danger'
          : 'preparing'
    return { label: 'Order Status', variant, category: 'Orders' }
  }
  if (ACTION_META[action]) return ACTION_META[action]
  return {
    label: humanizeToken(action || 'unknown_action'),
    variant: 'neutral',
    category: 'System',
  }
}

export function formatAuditTimestamp(log) {
  if (log?.created_date || log?.created_time) {
    return {
      date: log.created_date || '—',
      time: log.created_time || '',
    }
  }
  const raw = String(log?.created_at || '')
  const parts = raw.split('•').map((s) => s.trim())
  return {
    date: parts[0] || '—',
    time: parts[1] || '',
  }
}

export function formatAuditActor(log) {
  if (log?.actor_name) {
    return {
      name: log.actor_name,
      roleLabel: humanizeToken(log.actor_role || 'system'),
      roleKey: log.actor_role || 'system',
    }
  }
  const raw = String(log?.user_name || 'System / Guest')
  const match = raw.match(/^(.*)\s+\(([^)]+)\)$/)
  if (match) {
    return {
      name: match[1].trim(),
      roleLabel: match[2].trim(),
      roleKey: match[2].trim().toLowerCase(),
    }
  }
  return {
    name: raw,
    roleLabel: raw === 'System / Guest' ? 'Guest / System' : 'User',
    roleKey: 'system',
  }
}

export function formatAuditTarget(log, details = {}) {
  const entityLabel = ENTITY_LABELS[log?.entity_type] || humanizeToken(log?.entity_type || 'Record')
  const id = log?.entity_id

  if (log?.entity_type === 'AppSetting' && (id === '0' || id === 0 || !isPresent(id))) {
    return {
      primary: 'Payment Settings',
      secondary: details.key ? humanizeToken(details.key) : 'Global Config',
    }
  }

  if (!isPresent(id)) {
    return {
      primary: `Bulk ${entityLabel}`,
      secondary: details.scope ? humanizeToken(details.scope) : '',
    }
  }

  const secondary = details.queue_number
    ? `Queue ${details.queue_number}`
    : details.item_name || details.name || details.title || ''

  return {
    primary: `${entityLabel} #${id}`,
    secondary: String(secondary || ''),
  }
}

function buildChip(label, value, tone = 'neutral', href = null) {
  return { label, value, tone, href }
}

const DETAIL_BUILDERS = {
  place_order: (d) => {
    const chips = []
    if (isPresent(d.queue_number)) chips.push(buildChip('Queue', d.queue_number, 'accent'))
    if (isPresent(d.customer_name)) chips.push(buildChip('Customer', d.customer_name))
    if (isPresent(d.total_amount)) chips.push(buildChip('Total', formatPeso(d.total_amount), 'strong'))
    if (isPresent(d.payment_method)) chips.push(buildChip('Method', humanizeToken(d.payment_method)))
    return {
      summary: `New order placed${d.customer_name ? ` by ${d.customer_name}` : ''}`,
      chips,
    }
  },
  verify_payment: (d) => {
    const chips = []
    if (isPresent(d.queue_number)) chips.push(buildChip('Queue', d.queue_number, 'accent'))
    if (isPresent(d.method)) chips.push(buildChip('Method', humanizeToken(d.method)))
    if (isPresent(d.amount)) chips.push(buildChip('Paid', formatPeso(d.amount), 'ready'))
    if (isPresent(d.cash_received)) chips.push(buildChip('Cash', formatPeso(d.cash_received)))
    if (isPresent(d.change_amount)) chips.push(buildChip('Change', formatPeso(d.change_amount)))
    return {
      summary: `Payment verified${isPresent(d.amount) ? ` (${formatPeso(d.amount)})` : ''}`,
      chips,
    }
  },
  reject_payment: (d) => ({
    summary: isPresent(d.reason) ? `Reason: ${d.reason}` : 'Payment verification rejected',
    chips: [],
  }),
  update_order_status: (d) => {
    const fromLabel = humanizeToken(d.from)
    const toLabel = humanizeToken(d.to)
    const chips = []
    if (isPresent(d.queue_number)) chips.push(buildChip('Queue', d.queue_number, 'accent'))
    if (isPresent(d.from) || isPresent(d.to)) {
      chips.push(buildChip('Stage', `${fromLabel} → ${toLabel}`, d.to === 'completed' ? 'ready' : 'preparing'))
    }
    return {
      summary: `Moved order from ${fromLabel} to ${toLabel}`,
      chips,
    }
  },
  edit_order_items: (d) => {
    const chips = []
    if (isPresent(d.items_count)) {
      const count = Number(d.items_count)
      chips.push(buildChip('Items', `${count} ${count === 1 ? 'item' : 'items'}`))
    }
    if (isPresent(d.previous_total) && isPresent(d.new_total)) {
      const prev = formatPeso(d.previous_total)
      const next = formatPeso(d.new_total)
      chips.push(buildChip('Total', prev === next ? next : `${prev} → ${next}`, 'strong'))
    }
    if (isPresent(d.reason)) {
      chips.push(buildChip('Note', String(d.reason)))
    }
    return {
      summary: 'Order line items modified by staff',
      chips,
    }
  },
  cancel_order: (d) => ({
    summary: isPresent(d.reason) ? `Cancelled: ${d.reason}` : 'Order was cancelled',
    chips: [],
  }),
  create_menu_item: (d) => {
    const chips = []
    if (isPresent(d.price)) chips.push(buildChip('Price', formatPeso(d.price), 'strong'))
    if (isPresent(d.quantity)) chips.push(buildChip('Stock', `${d.quantity} units`))
    return {
      summary: `Added menu item "${d.name || 'Unnamed'}"`,
      chips,
    }
  },
  update_menu_item: (d) => {
    const keys = Object.keys(d).filter((k) => isPresent(d[k]))
    const chips = keys.slice(0, 4).map((k) => buildChip(humanizeToken(k), formatFieldValue(k, d[k])))
    if (keys.length > 4) {
      chips.push(buildChip('More', `+${keys.length - 4} fields`))
    }
    return {
      summary: `Updated ${keys.length} menu ${keys.length === 1 ? 'field' : 'fields'}${d.name ? ` for "${d.name}"` : ''}`,
      chips,
    }
  },
  toggle_menu_active: (d) => {
    const active = Boolean(d.is_active)
    const chips = [buildChip('Status', active ? 'Active' : 'Hidden', active ? 'ready' : 'neutral')]
    if (isPresent(d.active_date)) chips.push(buildChip('Date', String(d.active_date)))
    return {
      summary: `${d.item_name || 'Menu item'} marked ${active ? 'active on menu' : 'inactive'}`,
      chips,
    }
  },
  toggle_sold_out: (d) => {
    const soldOut = Boolean(d.is_sold_out)
    return {
      summary: `${d.item_name || 'Menu item'} marked ${soldOut ? 'Sold Out' : 'Available'}`,
      chips: [buildChip('Availability', soldOut ? 'Sold Out' : 'In Stock', soldOut ? 'danger' : 'ready')],
    }
  },
  reset_daily_stock: (d) => {
    const chips = []
    if (isPresent(d.updated_count)) chips.push(buildChip('Updated', `${d.updated_count} items`, 'accent'))
    if (isPresent(d.active_date)) chips.push(buildChip('Date', String(d.active_date)))
    return {
      summary: 'Daily stock quantities reset for active menu',
      chips,
    }
  },
  delete_menu_item: (d) => ({
    summary: `Removed menu item "${d.name || 'Item'}"`,
    chips: [],
  }),
  create_category: (d) => ({
    summary: `Created category "${d.name || 'Category'}"`,
    chips: isPresent(d.slug) ? [buildChip('Slug', d.slug)] : [],
  }),
  update_category: (d) => {
    const chips = []
    if (isPresent(d.display_order)) chips.push(buildChip('Order', `#${d.display_order}`))
    if (typeof d.is_active === 'boolean') {
      chips.push(buildChip('Status', d.is_active ? 'Active' : 'Inactive', d.is_active ? 'ready' : 'neutral'))
    }
    return {
      summary: `Updated category "${d.name || 'Category'}"`,
      chips,
    }
  },
  delete_category: (d) => ({
    summary: `Deleted category "${d.name || 'Category'}"`,
    chips: [],
  }),
  create_staff_account: (d) => {
    const chips = []
    if (isPresent(d.email)) chips.push(buildChip('Email', d.email))
    if (isPresent(d.role)) chips.push(buildChip('Role', humanizeToken(d.role), 'accent'))
    return {
      summary: `Created staff account for ${d.name || 'staff member'}`,
      chips,
    }
  },
  update_staff_account: (d) => {
    const chips = []
    if (isPresent(d.email)) chips.push(buildChip('Email', d.email))
    return {
      summary: `Updated account details for ${d.name || 'staff member'}`,
      chips,
    }
  },
  reset_staff_password: (d) => {
    const chips = []
    if (isPresent(d.email)) chips.push(buildChip('Email', d.email))
    return {
      summary: `Reset password for ${d.name || 'staff member'}`,
      chips,
    }
  },
  toggle_staff_active: (d) => {
    const active = Boolean(d.is_active)
    return {
      summary: `Staff account ${active ? 'activated' : 'deactivated'}`,
      chips: [buildChip('Account', active ? 'Active' : 'Disabled', active ? 'ready' : 'danger')],
    }
  },
  create_announcement: (d) => ({
    summary: `Published "${d.title || 'Announcement'}"`,
    chips: isPresent(d.type) ? [buildChip('Type', humanizeToken(d.type), 'accent')] : [],
  }),
  update_announcement: (d) => {
    const chips = []
    if (isPresent(d.type)) chips.push(buildChip('Type', humanizeToken(d.type)))
    if (typeof d.is_active === 'boolean') {
      chips.push(buildChip('Status', d.is_active ? 'Active' : 'Hidden', d.is_active ? 'ready' : 'neutral'))
    }
    return {
      summary: `Updated "${d.title || 'Announcement'}"`,
      chips,
    }
  },
  delete_announcement: (d) => ({
    summary: `Deleted announcement "${d.title || 'Announcement'}"`,
    chips: [],
  }),
  create_support_ticket: (d) => {
    const chips = []
    if (isPresent(d.category)) chips.push(buildChip('Category', humanizeToken(d.category)))
    if (isPresent(d.sender_role)) chips.push(buildChip('From', humanizeToken(d.sender_role)))
    return {
      summary: `Ticket: "${d.subject || 'Support request'}"`,
      chips,
    }
  },
  update_support_ticket: (d) => {
    const chips = []
    if (isPresent(d.status)) chips.push(buildChip('Status', humanizeToken(d.status), 'accent'))
    if (typeof d.has_reply === 'boolean') {
      chips.push(buildChip('Admin Reply', d.has_reply ? 'Included' : 'None'))
    }
    return {
      summary: `Support ticket updated${isPresent(d.status) ? ` (${humanizeToken(d.status)})` : ''}`,
      chips,
    }
  },
  update_gcash_qr: (d) => {
    const url = d.gcash_qr_url
    const chips = []
    if (isSafeHttpUrl(url)) {
      chips.push(buildChip('QR Asset', shortenUrlLabel(url), 'accent', url))
    }
    return {
      summary: 'Uploaded new GCash payment QR image',
      chips,
    }
  },
}

export function formatAuditDetails(log, parsedDetails = null) {
  const details = parsedDetails || parseAuditDetails(log)
  const builder = DETAIL_BUILDERS[log?.action]
  if (builder) {
    return builder(details)
  }

  const entries = Object.entries(details).filter(([, value]) => isPresent(value))
  if (entries.length === 0) {
    return {
      summary: typeof log?.details === 'string' && log.details ? log.details : 'No additional details recorded',
      chips: [],
    }
  }

  return {
    summary: 'Recorded event metadata',
    chips: entries.slice(0, 4).map(([key, value]) => {
      if (isSafeHttpUrl(value)) {
        return buildChip(humanizeToken(key), shortenUrlLabel(value), 'accent', value)
      }
      return buildChip(humanizeToken(key), formatFieldValue(key, value))
    }),
  }
}

export function buildRawAuditFields(details) {
  return Object.entries(details || {}).map(([key, value]) => ({
    key,
    label: humanizeToken(key),
    value: formatFieldValue(key, value),
    isUrl: isSafeHttpUrl(value),
    rawUrl: isSafeHttpUrl(value) ? value : null,
  }))
}

export function formatAuditLogRow(log) {
  const details = parseAuditDetails(log)
  return {
    raw: log,
    details,
    actionMeta: getActionMeta(log?.action, details),
    timestamp: formatAuditTimestamp(log),
    actor: formatAuditActor(log),
    target: formatAuditTarget(log, details),
    formattedDetails: formatAuditDetails(log, details),
    rawFields: buildRawAuditFields(details),
  }
}
