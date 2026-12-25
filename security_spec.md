# Sweetpot Products — Security Specification & Data Invariants

## 1. Data Invariants
1. **Identity & Privilege Isolation**: No user may set or mutate admin or delivery-staff roles from client writes. Admin privileges require either a verified Firebase Auth token matching the bootstrapped owner email (`bmwbhargava@gmail.com`) or an existing record under `/admins/{uid}`.
2. **Order Ownership**: Every order must belong to `request.auth.uid` on creation with initial `status == 'pending'`, and `paymentStatus` restricted to `'pending'`, `'cod'`, or `'verification_pending'`.
3. **Delivery Scope**: Delivery staff may only read orders where `resource.data.assignedTo == request.auth.uid` and may only mutate `status`, `cashCollected`, and `updatedAt`.
4. **PII Protection**: `/users/{userId}`, `/orders/{orderId}`, `/subscriptions/{subId}`, `/monthlyBills/{billId}`, and `/enquiries/{enquiryId}` never allow blanket reads by unrelated signed-in users.
5. **Terminal State Locking**: Once an order reaches `delivered` or `cancelled`, non-admins cannot alter its fields.
6. **Temporal Integrity**: All `createdAt` on create and `updatedAt` on update must equal `request.time`.
7. **Volumetric Bounds**: Every string field enforces strict `.size()` limits, every list enforces bounded size, and document IDs match `^[a-zA-Z0-9_\-]+$`.
8. **Shadow Field Rejection**: Every `create` uses `hasAll(...) && hasOnly(...)` and every `update` uses `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Self-assign Admin**: Client writes `/admins/{uid}` with `{ email: "attacker@example.com" }`.
2. **Spoofed Admin Email (Unverified)**: Token has `email: "bmwbhargava@gmail.com"`, `email_verified: false` reading `/orders`.
3. **Order Ownership Hijack**: User A creates `/orders/o1` with `userId: "userB"`.
4. **Order Payment Forgery**: User creates `/orders/o2` with `paymentStatus: "paid"`.
5. **Shadow Ghost Field**: User updates `/users/{uid}` adding `{ isAdmin: true }`.
6. **PII Scrape**: User A calls `list` on `/users` or `get` on `/users/userB`.
7. **Cross-Driver Read**: Delivery staff A reads order assigned to delivery staff B.
8. **Delivery Price Tamper**: Delivery staff updates `total` on an assigned order.
9. **Terminal Order Reopen**: Customer modifies `status` from `delivered` back to `pending`.
10. **Catalog Sabotage**: Non-admin creates or updates `/products/water-20l`.
11. **Oversized ID Poisoning**: Client writes document with 300-character ID or invalid chars (`../bad`).
12. **Timestamp Forgery**: Client creates `/orders/o3` with backdated `createdAt`.
