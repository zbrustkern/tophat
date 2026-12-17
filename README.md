# Tophat Financial

Tophat Financial is a comprehensive, highly interactive personal finance and tactical portfolio planner. It enables users to project their income, visualize their savings trajectory, plan for college expenses, and dynamically allocate their tactical portfolio—all synchronized securely with a serverless backend.

## Optional NotZeke sign-in

Regular Google and email sign-in remain available. An approved pilot member can use **Continue with NotZeke** to open an existing TopHat account linked to the same Google provider ID. Email alone cannot select a plan. Unmatched accounts and accounts with MFA must use regular sign-in. No data or roles are copied.

1. Configure the exact TopHat origin and enable `tophat` on the matching NotZeke backend. The staging project `planner-cac2a` uses `https://staging.notzeke.com`. Production `tophat-financial` uses `https://notzeke.com`.
2. Verify that the TopHat server runtime can look up Firebase Auth users and [sign custom tokens](https://firebase.google.com/docs/auth/admin/create-custom-tokens) with its own project's managed identity. Scope signing permission to the intended service account. Keep private keys out of the repository.
3. Set the **staging** GitHub environment variable `NEXT_PUBLIC_NOTZEKE_SIGNIN=enabled` and rebuild. The deploy workflow passes it through build and deploy. Test a matched account, a different Google account and a revoked enrollment. Verify the matched UID and plan permissions before considering production.

To roll back, remove `tophat` from the platform allowlist and rebuild TopHat without the variable. Revoking pilot access stops future exchanges. Existing TopHat sessions remain subject to [TopHat Firebase session controls](https://firebase.google.com/docs/auth/admin/manage-sessions).

## Product design

Read the [Tophat Financial design system](docs/design-system.md) before changing the interface. It is the canonical standard for Art Deco styling, shared components, financial displays, interaction states and accessibility. Use the [review checklist](docs/design-system.md#review-checklist) for UI changes.

## 🚀 Core Modules

- **Income Planner**: Project your take-home pay, savings, and capital income over a 25-year horizon with advanced, customizable auto-escalation toggles ("Save Your Raise").
- **Savings Planner**: Work backwards from your desired retirement income to calculate the exact required monthly contributions needed today.
- **College Planner**: Dynamically switch between "Target Goal" and "Monthly Contribution" modes to seamlessly balance your 529 education planning.
- **Deployment Dashboard**: A robust tactical allocation module that calculates asset weightings, highlights real-time rebalancing requirements, and visualizes your portfolio health against your targets.

## 🛠️ Tech Stack

- **Frontend Framework**: Next.js (React), written in TypeScript
- **Styling & UI**: Tailwind CSS, beautifully crafted with `shadcn/ui` components
- **Data Visualization**: Recharts for dynamic, responsive charting
- **Backend Infrastructure**: Firebase Authentication, Cloud Firestore
- **API/Functions**: Handled by the companion Python Gen-2 Cloud Functions backend (`plannerpy`)

## 🏗️ Local Development

### Prerequisites
- Node.js (v18+)
- npm 

### Quick Start
1. **Install dependencies**
   ```bash
   npm install
   ```
2. **Set up Environment Variables**
   Create a `.env.local` file at the root of the project with your Firebase configuration:
   ```env
   NEXT_PUBLIC_FIREBASE_API_KEY=your_api_key
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your_project_domain
   NEXT_PUBLIC_FIREBASE_PROJECT_ID=your_project_id
   NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your_storage_bucket
   NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
   NEXT_PUBLIC_FIREBASE_APP_ID=your_app_id
   ```
3. **Run the development server**
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000) to view the application in your browser.

## 🤝 Architecture Notes
This repository contains the frontend Tophat application. The accompanying serverless Python backend (`plannerpy`) handles all backend logic, enforcing strict user-auth isolation and managing the nested Firestore subcollection architecture.

---
*Built for financial clarity and independence.*
