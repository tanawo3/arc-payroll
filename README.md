# Arc Payroll & B2B Invoicing

A Web3 Payroll & B2B Invoicing Platform built natively for **Arc Testnet**.
This project strictly adheres to Arc's architectural guardrails for EOA-based Memo precompile calls.

## Overview

Arc's native gas asset is USDC (18 decimals), but interacting with smart contracts requires using the USDC ERC-20 interface (6 decimals). Furthermore, Arc's anti-spoofing guardrails strictly prohibit routing `Memo.memo(...)` calls through intermediary smart contracts. 

This platform solves this by splitting the architecture into a verifiable on-chain registry and an EOA-driven frontend interface.

## Architecture

1. **Smart Contracts (`arc-payroll-contracts`)**:
   - `InvoiceRegistry.sol` (Deployed at: `0x1C4b30C6CadBf5E52fA245485bc8b2F7E234F76A`): Generates deterministic `invoiceId`s (bytes32).
   - `PayrollEscrow.sol` (Deployed at: `0x285c1CF0BC69E0419B10e950EF404d307c1a6216`): Manages USDC escrows and payment scheduling.
   - *Note: Escrow contracts do NOT call `Memo.memo` internally to prevent reverts.*

2. **Frontend (`arc-payroll-frontend`)**:
   - Next.js App Router + Wagmi v2 + RainbowKit + Viem.
   - The frontend orchestrates the `Multicall3From` or direct EOA transaction, ensuring the `msg.sender` calling `Memo.memo()` is the actual user's wallet.
   - Connects to Arc Testnet RPC (`https://rpc.testnet.arc.network`).

## Getting Started

### Smart Contracts
```bash
cd arc-payroll-contracts
npm install
npx hardhat compile
```
*Note: Contracts are compiled using `evmVersion: "paris"` to comply with Arc Network constraints.*

### Frontend
```bash
cd arc-payroll-frontend
npm install
npm run dev
```

## Built For
Built during the **Arc Discord Office Hours / Builder Submission**.
