import type { Condition, FieldAccess } from 'payload'

export const tripRows = {
  initCollapsed: true,
  components: { RowLabel: '/collections/TripRowLabel#TripRowLabel' },
}

// Keep validation enabled for trusted imports that run without a logged-in user.
const advanced: Condition = (_data, _siblingData, { user }) => user?.role !== 'editor'
export const advancedSettings = { initCollapsed: true, condition: advanced }
export const administrator: FieldAccess = ({ req }) => req.user?.role === 'admin'
export const adminChanges = { create: administrator, update: administrator }
export const technicalField = {
  disableBulkEdit: true,
  disableListColumn: true,
  disableListFilter: true,
}
