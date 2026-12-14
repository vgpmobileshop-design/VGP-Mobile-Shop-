# Security Specification — VGP MOBILE SHOP POS (Phase 1 + Phase 2 + Phase 3)

## 1. Phase 1 Invariants (Preserved)
1. **Single Authoritative Owner**: Only the verified Google account `vgpmobileshop@gmail.com` (`request.auth.token.email_verified == true`) holds Owner authority and can initialize `/system/owner`.
2. **No Self-Granted Admin Access**: Non-owner users creating `/users/{uid}` are strictly forced to `role: 'staff'` and `approvalStatus: 'pending'`. They can never create or modify `/admins/{uid}`.
3. **Owner-Only Admin Grants & Revocations**: Only the Owner can create, update, or delete `/admins/{adminId}` documents or change another user's `role` / `approvalStatus` in `/users/{userId}`.
4. **Permanent Admin Access Until Revoked**: An approved Admin's access is derived from `/admins/{uid}.status == 'approved'`. Revoked users cannot self-reset back to `'pending'`.
5. **PII Isolation**: `/users/{userId}` and `/admins/{adminId}` are strictly restricted to `isOwner() || isSelf(uid)`.

## 2. Phase 2 Invariants (Preserved)
1. **Strict Owner/Admin Module Gating**: Every Phase 2 collection (`customers`, `repairJobs`, `products`, `modelGroups`, `suppliers`, `purchases`, `stockMovements`, `servicePrices`, `invoices`, `counters`) denies all unauthenticated, pending, rejected, and revoked users.
2. **Granular Admin Permission Checks**: Approved Admins can only read/write modules for which their `/admins/{uid}.permissions` map grants access (`manageCustomers`, `manageJobCards`, `manageStock`, `manageBilling`).
3. **Private Rate Protection**: Supplier purchase rates (`purchases`, `products.latestPurchaseRate`) and private repair rates (`servicePrices`) are strictly unreadable by non-admin/public callers.
4. **Immutable Ledgers**: `purchases`, `stockMovements`, and `auditLogs` are append-only (`update, delete: if false;`) to guarantee historical rate and inventory integrity.
5. **No Negative Inventory**: `products.quantity >= 0` is enforced on every create and update.
6. **Idempotent Invoices**: `invoices/{invoiceId}` prevents duplicate creation via unique client-generated `submissionKey` IDs and disallows deleting finalized bills.

## 3. Phase 3 Invariants (Public Storefront, Analytics, Ads, Backup)
1. **Public Website Isolation**: Unauthenticated visitors to the Customer Website can ONLY query `advertisements` where `enabled == true` and create validated `repairEnquiries` with `status == 'New'`. All private collections (`products`, `purchases`, `suppliers`, `servicePrices`, `customers`, `invoices`, `repairJobs`, `expenses`, `backups`, `users`, `admins`, `auditLogs`) remain strictly blocked for unauthenticated or unapproved callers.
2. **Expense Ledger Integrity**: `expenses` can only be read by `isOwnerOrAdmin()`, created by `hasPerm('viewReports') || hasPerm('manageBilling')`, never overwritten (`update: false`), and deleted only by `isOwner()`.
3. **Public Enquiry Privacy**: `repairEnquiries` allows public `create` (strict field bounds + forced `status == 'New'`) so customers can submit enquiries, while `get`, `list`, and `update` (status tracking) are restricted to `isOwnerOrAdmin()`.
4. **Owner-Only Backup & Restore**: `backups/{backupId}` and `system/backupPolicy` are strictly locked to `isOwner()`. No service account credentials or Admin SDK secrets are ever placed in frontend code.
5. **Centralized Shop Contact Settings**: `shopSettings/default` allows public `get` (no `list`) for official shop Call (`7810099711`) and WhatsApp (`9486738815`) numbers while `create` and `update` are strictly restricted to `isOwner()` with regex-validated phone strings.
6. **Multi-Branch Location & Record Isolation**: `branches/{branchId}` allows public read ONLY for `isActive == true` branches; `create` and `update` are restricted to `isOwnerOrAdmin()` with validated `https://` Google Maps URLs, regex-checked phone numbers, and deterministic branch IDs (`payur`, `sappanipatti`) preventing duplicates. All new `repairJobs`, `products`, `purchases`, `stockMovements`, and `invoices` enforce `branchId` validation on creation, and `admins/{adminId}` tracks Owner-assigned `branchId`.

## 4. Red Team Matrix
- **Pending/Revoked Staff Accessing Phase 2/3 POS Data**: Fails (`isOwnerOrAdmin()` requires `isOwner()` or `/admins/{uid}.status == 'approved'`).
- **Customer Website Reading Private Purchase Rates or Service Prices**: Fails (`servicePrices`, `purchases`, `products`, `suppliers` require `isOwnerOrAdmin()`).
- **Public Caller Reading Customer Enquiries or Disabled Ads**: Fails (`repairEnquiries` requires `isOwnerOrAdmin()` for reads; `advertisements` requires `resource.data.enabled == true || isOwnerOrAdmin()`).
- **Public Caller Editing or Creating Branch Records**: Fails (`branches` create and update strictly require `isOwnerOrAdmin()`, `delete: false`).
- **JavaScript URL Injection in Google Maps Link**: Fails (`googleMapsUrl` must match `^https://.*`).
- **Admin Without Owner Role Accessing Backup / Restore**: Fails (`backups` and `system/backupPolicy` require `isOwner()`).
- **Overwriting Purchase History**: Fails (`allow update, delete: if false` on `purchases`).
- **Stock Negative Quantity Injection**: Fails (`data.quantity >= 0` enforced).

