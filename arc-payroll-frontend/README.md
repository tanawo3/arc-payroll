# ARC | Terminal: Digital Twin of Finance

> **Built for the Arc Hackathon (2026)**

Arc Terminal is an institutional-grade, decentralized payroll and B2B settlement infrastructure built natively on the **Arc Network**. Designed with a premium, Awwwards-tier aesthetic, it demonstrates the absolute cutting edge of Arc's on-chain ecosystem.

![Arc Terminal UI](https://via.placeholder.com/1200x600.png?text=ARC+TERMINAL+-+DIGITAL+TWIN+OF+FINANCE)

## 🏆 Hackathon Tracks & Integrations

This project was engineered specifically to align with the core architectural requirements and recent ecosystem announcements of the Arc Network:

1. **Dynamic Embedded Wallets:** Replaced legacy wallet adapters with the `@dynamic-labs` SDK for seamless, non-custodial onboarding via Email, Passkeys, and Social Logins—removing the friction from Web3 adoption.
2. **Arc Transaction Memos (v0.7.2):** Fully leverages Arc's latest hardfork to attach structured JSON metadata to EVM transfers. We use this for flawless reconciliation of invoice IDs and B2B settlements without deploying heavy indexing contracts.
3. **Arc Batch Disbursal (v0.7.2):** Implements single-click, multi-invoice batched disbursements, sending native grouped transactions to the Arc Memo Precompile (`0x5294...`).
4. **StableFX & QCAD:** Integrates multi-currency capabilities, allowing businesses to toggle between `USDC` and `QCAD` for frictionless cross-border FX settlements.
5. **Vyper Agent Stack (ERC-8004):** Built for the agentic economy. Users can deploy ERC-8004 AI Agent identities via Arc Memos, and instantly fund their programmable treasury wallets for autonomous recurring payroll.

## 🚀 Key Features

- **Fluid Cinematic UI:** Built with Framer Motion, featuring 3D magnetic tilt cards, custom spring-physics cursors, and deep OLED architectural styling.
- **Gasless-Ready:** Architecture supports paymaster delegation out of the box.
- **Strictly Typed:** Written in strict TypeScript with `viem` & `wagmi` for robust, type-safe EVM interactions.

## 💻 Running Locally

### Prerequisites
- Node.js (v18+)
- npm or pnpm

### Setup

1. **Clone the repository:**
   ```bash
   git clone https://github.com/your-username/arc-payroll.git
   cd arc-payroll/arc-payroll-frontend
   ```

2. **Install Dependencies:**
   ```bash
   npm install
   ```

3. **Environment Variables:**
   Create a `.env.local` file in the root directory:
   ```env
   NEXT_PUBLIC_DYNAMIC_ENVIRONMENT_ID="your_dynamic_env_id"
   ```
   *(Note: The app defaults to a sandbox environment ID if not provided).*

4. **Start the Development Server:**
   ```bash
   npm run dev
   ```

5. **Test the App:**
   - Open `http://localhost:3000`
   - Connect using the Dynamic modal
   - Ensure your wallet is connected to the **Arc Testnet** (Chain ID: `5042002`).

## 🏗️ Smart Contracts Used

While this repository focuses on the frontend, it interacts natively with:
- **USDC (Arc Testnet):** `0x3600000000000000000000000000000000000000`
- **Arc Memo Precompile:** `0x5294E9927c3306DcBaDb03fe70b92e01cCede505`
- **Invoice Registry & Escrow:** Local ABIs interacting dynamically with deployed addresses.

---
*Built with ❤️ for the Arc Ecosystem.*
