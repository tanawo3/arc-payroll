"use client";

import { useState } from "react";
import { useAccount, useDeployContract, useWriteContract, useReadContract, useWaitForTransactionReceipt } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { InvoiceRegistryABI, InvoiceRegistryBytecode } from "../contracts/InvoiceRegistry";
import { PayrollEscrowABI, PayrollEscrowBytecode } from "../contracts/PayrollEscrow";
import { parseUnits, encodeFunctionData } from "viem";

const USDC_ADDRESS = "0x3600000000000000000000000000000000000000"; // Mock USDC on Testnet (or testnet actual)
const MEMO_PRECOMPILE = "0x5294E9927c3306DcBaDb03fe70b92e01cCede505"; // Arc Memo Precompile

// Simple ABI for USDC transfer to use with Memo
const usdcAbi = [{
  "inputs": [
    { "internalType": "address", "name": "to", "type": "address" },
    { "internalType": "uint256", "name": "amount", "type": "uint256" }
  ],
  "name": "transfer",
  "outputs": [{ "internalType": "bool", "name": "", "type": "bool" }],
  "stateMutability": "nonpayable",
  "type": "function"
}];

export default function Home() {
  const { isConnected, address } = useAccount();

  // Deployment states
  const [registryAddress, setRegistryAddress] = useState<string>("");
  const [escrowAddress, setEscrowAddress] = useState<string>("");

  const { deployContract, isPending: isDeploying } = useDeployContract();
  const { writeContractAsync } = useWriteContract();

  // Form states
  const [invoicePayer, setInvoicePayer] = useState("");
  const [invoiceAmount, setInvoiceAmount] = useState("");
  const [invoiceDesc, setInvoiceDesc] = useState("");
  const [activeInvoiceId, setActiveInvoiceId] = useState("");
  const [escrowDeposit, setEscrowDeposit] = useState("");

  const handleDeployRegistry = () => {
    deployContract({
      abi: InvoiceRegistryABI,
      bytecode: InvoiceRegistryBytecode as `0x${string}`,
    }, {
      onSuccess: (hash) => {
        console.log("Registry deployed at tx:", hash);
        // Normally you wait for receipt to get address. For simplicity, we just prompt the user or watch the tx.
        alert("Registry deployment sent! Please check your wallet for the contract address once confirmed.");
      },
      onError: (err) => console.error(err)
    });
  };

  const handleDeployEscrow = () => {
    deployContract({
      abi: PayrollEscrowABI,
      bytecode: PayrollEscrowBytecode as `0x${string}`,
      args: [USDC_ADDRESS],
    }, {
      onSuccess: (hash) => {
        alert("Escrow deployment sent!");
      }
    });
  };

  const handleCreateInvoice = async () => {
    if (!registryAddress) return alert("Please set the Registry address first");
    try {
      const amount = parseUnits(invoiceAmount, 6);
      const dueDate = Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60; // 7 days from now
      
      const hash = await writeContractAsync({
        address: registryAddress as `0x${string}`,
        abi: InvoiceRegistryABI,
        functionName: 'createInvoice',
        args: [invoicePayer as `0x${string}`, amount, BigInt(dueDate), invoiceDesc]
      });
      alert("Invoice Created! Tx: " + hash);
    } catch (e) {
      console.error(e);
      alert("Failed to create invoice");
    }
  };

  const handlePayWithMemo = async () => {
    if (!activeInvoiceId || !invoicePayer) return alert("Missing Invoice ID or Recipient");
    try {
      const amount = parseUnits(invoiceAmount, 6);
      // Construct the calldata for USDC.transfer(recipient, amount)
      const callData = encodeFunctionData({
        abi: usdcAbi,
        functionName: 'transfer',
        args: [invoicePayer as `0x${string}`, amount]
      });

      // Encode memo string
      // e.g. "INV-PAYROLL"
      const memoData = "0x" + Buffer.from("INV-PAYROLL", "utf8").toString("hex");

      const hash = await writeContractAsync({
        address: MEMO_PRECOMPILE,
        abi: [{
          "inputs": [
            { "internalType": "address", "name": "target", "type": "address" },
            { "internalType": "bytes", "name": "callData", "type": "bytes" },
            { "internalType": "bytes32", "name": "memoId", "type": "bytes32" },
            { "internalType": "bytes", "name": "memoData", "type": "bytes" }
          ],
          "name": "memo",
          "outputs": [{ "internalType": "bytes", "name": "", "type": "bytes" }],
          "stateMutability": "nonpayable",
          "type": "function"
        }],
        functionName: 'memo',
        args: [USDC_ADDRESS, callData, activeInvoiceId as `0x${string}`, memoData as `0x${string}`]
      });
      alert("Paid with Memo! Tx: " + hash);
    } catch (e) {
      console.error(e);
      alert("Failed to pay with memo");
    }
  };


  return (
    <main className="p-8 max-w-4xl mx-auto space-y-8">
      <header className="flex justify-between items-center pb-6 border-b border-zinc-800">
        <div>
          <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-indigo-400 bg-clip-text text-transparent">Arc Payroll</h1>
          <p className="text-zinc-400 mt-1">Global Web3 Payroll & Invoicing</p>
        </div>
        <ConnectButton />
      </header>

      {!isConnected ? (
        <div className="text-center py-20 text-zinc-500">
          Please connect your wallet to continue.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Setup / Deployment */}
          <div className="bg-zinc-900 p-6 rounded-xl border border-zinc-800 space-y-6">
            <h2 className="text-xl font-semibold text-white">System Setup</h2>
            
            <div className="space-y-4">
              <div>
                <button 
                  onClick={handleDeployRegistry}
                  disabled={isDeploying}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
                >
                  Deploy Invoice Registry
                </button>
                <input 
                  type="text" 
                  placeholder="Paste Registry Address Here" 
                  className="mt-2 w-full bg-zinc-950 border border-zinc-800 rounded p-2 text-sm text-zinc-300 outline-none focus:border-blue-500"
                  value={registryAddress}
                  onChange={(e) => setRegistryAddress(e.target.value)}
                />
              </div>

              <div>
                <button 
                  onClick={handleDeployEscrow}
                  disabled={isDeploying}
                  className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
                >
                  Deploy Payroll Escrow
                </button>
                <input 
                  type="text" 
                  placeholder="Paste Escrow Address Here" 
                  className="mt-2 w-full bg-zinc-950 border border-zinc-800 rounded p-2 text-sm text-zinc-300 outline-none focus:border-indigo-500"
                  value={escrowAddress}
                  onChange={(e) => setEscrowAddress(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Workflow */}
          <div className="bg-zinc-900 p-6 rounded-xl border border-zinc-800 space-y-6">
            <h2 className="text-xl font-semibold text-white">B2B Invoice Flow</h2>
            
            <div className="space-y-4">
              <h3 className="text-sm font-medium text-zinc-400">1. Issue Invoice</h3>
              <input 
                type="text" 
                placeholder="Payer Address (0x...)" 
                className="w-full bg-zinc-950 border border-zinc-800 rounded p-2 text-sm text-zinc-300 outline-none focus:border-blue-500"
                value={invoicePayer}
                onChange={(e) => setInvoicePayer(e.target.value)}
              />
              <input 
                type="text" 
                placeholder="Amount (USDC)" 
                className="w-full bg-zinc-950 border border-zinc-800 rounded p-2 text-sm text-zinc-300 outline-none focus:border-blue-500"
                value={invoiceAmount}
                onChange={(e) => setInvoiceAmount(e.target.value)}
              />
              <input 
                type="text" 
                placeholder="Description" 
                className="w-full bg-zinc-950 border border-zinc-800 rounded p-2 text-sm text-zinc-300 outline-none focus:border-blue-500"
                value={invoiceDesc}
                onChange={(e) => setInvoiceDesc(e.target.value)}
              />
              <button 
                onClick={handleCreateInvoice}
                className="w-full bg-white text-black font-medium py-2 px-4 rounded-lg hover:bg-zinc-200 transition-colors"
              >
                Create On-Chain Invoice
              </button>
            </div>

            <div className="space-y-4 pt-4 border-t border-zinc-800">
              <h3 className="text-sm font-medium text-zinc-400">2. Pay with Arc Memo</h3>
              <input 
                type="text" 
                placeholder="Invoice ID (bytes32)" 
                className="w-full bg-zinc-950 border border-zinc-800 rounded p-2 text-sm text-zinc-300 outline-none focus:border-blue-500"
                value={activeInvoiceId}
                onChange={(e) => setActiveInvoiceId(e.target.value)}
              />
              <button 
                onClick={handlePayWithMemo}
                className="w-full bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
              >
                Pay & Attach Memo Log
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
