# ARUL JOTHI AUTO CONSULTING — RTO & Vehicle Tax Management System

A full-stack React, TypeScript, Tailwind CSS, and Firebase (Firestore + Firebase Authentication) RTO Vehicle & Quarterly Tax Management System featuring separate Admin and Customer portals.

## Features
- **Split-Screen Authentication**: Admin Login and Customer Login modes with Firebase Google Sign-In, Email/Password support, Forgot Password flow, and role-based access control enforced by `firestore.rules`.
- **Admin Dashboard**: 8 executive KPI cards, Document Expiry Health & Quarterly Tax Collection charts, dark navy sidebar navigation, global search, and live notification center.
- **Vehicle Registry**: Searchable, sortable, paginated 9-column table with Add/Edit/View/Delete, duplicate vehicle number prevention (`vehicle_numbers` unique index), and Excel/PDF exports.
- **Dependent Expiry Filters**: Two-stage Document Type (`FC Date`, `Insurance Date`, `Permit Date`, `National Permit Date`) + Time Period (`This Month`, `One Month`, `Today`, `Tomorrow`, `One Week`, `7 Days`, `One Day Before`) using strict local date comparisons.
- **Bulk Excel/CSV Import**: Upload `.xlsx`/`.csv`, preview row-level validation & duplicate checks before committing, and export failed rows as `.xlsx`.
- **Quarterly Tax Management**: Strict FY & Quarter (`Q1`–`Q4`) automatic filtering, foreign-key linkage (`vehicleId`) to live Vehicle Details, `All 4 Quarters` batch creation with independent amounts/dates, and Indian Rupee (`₹`) formatting.
- **PDF & Excel Reports**: Branded multi-page PDF reports with page numbers (`jsPDF` + `jspdf-autotable`) and formatted `.xlsx` workbooks (`xlsx`).
- **Customer Portal**: Clean light UI isolated strictly to the logged-in customer's assigned vehicles, expiry timeline, tax history, profile, and RTO service requests.

## Data Schema (`firebase-blueprint.json`)
- `users`: User profiles, role (`admin` | `customer`), and edit permission flag (`canEditOwn`).
- `admins`: Trusted admin lookup records.
- `customers`: Client directory records linked to vehicles and portal accounts.
- `vehicles` & `vehicle_numbers`: Master vehicle registry and uniqueness lock index.
- `tax_records`: Quarterly tax records referencing `vehicleId` with `financialYear` and `quarter`.
- `service_requests`: Customer RTO renewal & payment requests (`Pending`, `In Progress`, `Completed`, `Rejected`).
- `audit_logs`: Immutable administrative action log.
- `settings`: Global agency configuration.

## Development & Build
```bash
npm install
npm run dev
npm run lint
npm run build
```

## Security Notes
- Review and customize `firestore.rules` before broad production distribution.
- To enable Email/Password sign-in alongside Google Sign-In, enable the **Email/Password** provider in Firebase Console → Authentication → Sign-in method.
