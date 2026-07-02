"use client";

import { useState, useEffect } from "react";
import { useAccount, useDeployContract, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { InvoiceRegistryABI, InvoiceRegistryBytecode } from "../contracts/InvoiceRegistry";
import { PayrollEscrowABI, PayrollEscrowBytecode } from "../contracts/PayrollEscrow";
import { parseUnits, encodeFunctionData, decodeEventLog } from "viem";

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
  const [createdTxHash, setCreatedTxHash] = useState<`0x${string}` | undefined>(undefined);

  const { data: createReceipt, isSuccess: isCreateSuccess } = useWaitForTransactionReceipt({
    hash: createdTxHash,
  });

  useEffect(() => {
    if (isCreateSuccess && createReceipt) {
      for (const log of createReceipt.logs) {
        try {
          const decoded = decodeEventLog({
            abi: InvoiceRegistryABI,
            data: log.data,
            topics: log.topics,
          });
          if (decoded.eventName === 'InvoiceCreated') {
            const invId = (decoded.args as any).invoiceId;
            setActiveInvoiceId(invId);
            alert("✅ Success! Invoice ID Auto-Fetched: " + invId);
            break;
          }
        } catch (e) {
          // ignore logs from other contracts or invalid decoding
        }
      }
    }
  }, [isCreateSuccess, createReceipt]);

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
      setCreatedTxHash(hash as `0x${string}`);
      alert("⏳ Invoice Creating... Waiting for confirmation: " + hash);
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


  const [activeTab, setActiveTab] = useState<"setup" | "invoice">("setup");

  return (
    <div className="min-h-screen bg-[#050505] bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-900/20 via-[#050505] to-[#050505] text-white p-6 md:p-12 relative overflow-hidden">
      {/* Background Orbs */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-[120px] pointer-events-none"></div>
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-[120px] pointer-events-none"></div>

      <main className="max-w-4xl mx-auto space-y-12 relative z-10">
        <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 pb-8 border-b border-white/5">
          <div>
            <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight bg-gradient-to-r from-blue-400 via-indigo-400 to-purple-400 bg-clip-text text-transparent drop-shadow-sm mb-2">
              Arc Payroll
            </h1>
            <p className="text-zinc-400 font-medium">Global Web3 Payroll & Invoicing</p>
          </div>
          <div className="shadow-[0_0_30px_rgba(79,70,229,0.15)] rounded-xl">
            <ConnectButton />
          </div>
        </header>

        {!isConnected ? (
          <div className="flex flex-col items-center justify-center py-32 space-y-6">
            <div className="w-24 h-24 rounded-full bg-gradient-to-tr from-blue-500/20 to-purple-500/20 border border-white/10 flex items-center justify-center animate-pulse">
              <svg className="w-10 h-10 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
              </svg>
            </div>
            <p className="text-xl text-zinc-400 font-medium">Please connect your wallet to continue</p>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Tabs */}
            <div className="flex p-1 space-x-1 bg-white/5 backdrop-blur-md rounded-xl max-w-sm mx-auto border border-white/10">
              <button
                onClick={() => setActiveTab("setup")}
                className={`w-full py-2.5 text-sm font-medium rounded-lg transition-all duration-300 ${activeTab === "setup" ? "bg-white/10 text-white shadow-sm" : "text-zinc-400 hover:text-zinc-200 hover:bg-white/5"}`}
              >
                1. System Setup
              </button>
              <button
                onClick={() => setActiveTab("invoice")}
                className={`w-full py-2.5 text-sm font-medium rounded-lg transition-all duration-300 ${activeTab === "invoice" ? "bg-white/10 text-white shadow-sm" : "text-zinc-400 hover:text-zinc-200 hover:bg-white/5"}`}
              >
                2. Invoicing Flow
              </button>
            </div>

            <div className="group relative bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-8 md:p-12 shadow-2xl transition-all duration-500 max-w-3xl mx-auto">
              
              {activeTab === "setup" && (
                <div className="relative z-10 space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
                  <div className="text-center">
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-blue-500/20 text-blue-400 flex items-center justify-center mb-4">
                      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                    </div>
                    <h2 className="text-2xl font-bold text-white mb-2">Configure Contracts</h2>
                    <p className="text-zinc-400 text-sm">Deploy or attach your smart contracts on Arc Testnet to get started.</p>
                  </div>
                  
                  <div className="space-y-8">
                    <div className="bg-black/20 rounded-2xl p-6 border border-white/5 space-y-4">
                      <div className="flex justify-between items-center mb-2">
                        <h3 className="text-sm font-semibold text-blue-400 uppercase tracking-wider">Invoice Registry</h3>
                      </div>
                      <input 
                        type="text" 
                        placeholder="Paste Registry Address Here" 
                        className="w-full bg-black/40 border border-white/10 rounded-xl p-4 text-sm text-zinc-300 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all duration-300 placeholder:text-zinc-600 shadow-inner"
                        value={registryAddress}
                        onChange={(e) => setRegistryAddress(e.target.value)}
                      />
                      <button 
                        onClick={handleDeployRegistry}
                        disabled={isDeploying}
                        className="w-full bg-white/5 hover:bg-white/10 border border-white/10 text-white font-medium py-3.5 px-4 rounded-xl transition-all duration-300"
                      >
                        Deploy New Registry
                      </button>
                    </div>

                    <div className="bg-black/20 rounded-2xl p-6 border border-white/5 space-y-4">
                      <div className="flex justify-between items-center mb-2">
                        <h3 className="text-sm font-semibold text-indigo-400 uppercase tracking-wider">Payroll Escrow</h3>
                      </div>
                      <input 
                        type="text" 
                        placeholder="Paste Escrow Address Here" 
                        className="w-full bg-black/40 border border-white/10 rounded-xl p-4 text-sm text-zinc-300 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all duration-300 placeholder:text-zinc-600 shadow-inner"
                        value={escrowAddress}
                        onChange={(e) => setEscrowAddress(e.target.value)}
                      />
                      <button 
                        onClick={handleDeployEscrow}
                        disabled={isDeploying}
                        className="w-full bg-white/5 hover:bg-white/10 border border-white/10 text-white font-medium py-3.5 px-4 rounded-xl transition-all duration-300"
                      >
                        Deploy New Escrow
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "invoice" && (
                <div className="relative z-10 space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
                  <div className="absolute -inset-10 bg-gradient-to-r from-emerald-500 to-teal-600 rounded-[3rem] blur-2xl opacity-5 pointer-events-none"></div>

                  <div className="text-center relative z-10">
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mb-4">
                      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                    </div>
                    <h2 className="text-2xl font-bold text-white mb-2">B2B Invoice Flow</h2>
                    <p className="text-zinc-400 text-sm">Create on-chain invoices and settle them via Arc Memo.</p>
                  </div>
                  
                  <div className="space-y-6 relative z-10">
                    <div className="bg-black/20 rounded-2xl p-6 border border-white/5 space-y-5">
                      <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider mb-2">1. Issue Invoice</h3>
                      <input 
                        type="text" 
                        placeholder="Payer Address (0x...)" 
                        className="w-full bg-black/40 border border-white/10 rounded-xl p-4 text-sm text-zinc-300 outline-none focus:border-white/30 transition-all duration-300 placeholder:text-zinc-600 shadow-inner"
                        value={invoicePayer}
                        onChange={(e) => setInvoicePayer(e.target.value)}
                      />
                      <div className="flex gap-4">
                        <input 
                          type="text" 
                          placeholder="Amount (USDC)" 
                          className="w-1/2 bg-black/40 border border-white/10 rounded-xl p-4 text-sm text-zinc-300 outline-none focus:border-white/30 transition-all duration-300 placeholder:text-zinc-600 shadow-inner"
                          value={invoiceAmount}
                          onChange={(e) => setInvoiceAmount(e.target.value)}
                        />
                        <input 
                          type="text" 
                          placeholder="Description" 
                          className="w-1/2 bg-black/40 border border-white/10 rounded-xl p-4 text-sm text-zinc-300 outline-none focus:border-white/30 transition-all duration-300 placeholder:text-zinc-600 shadow-inner"
                          value={invoiceDesc}
                          onChange={(e) => setInvoiceDesc(e.target.value)}
                        />
                      </div>
                      <button 
                        onClick={handleCreateInvoice}
                        className="w-full bg-white/90 hover:bg-white text-black font-semibold py-4 px-4 rounded-xl shadow-[0_0_20px_rgba(255,255,255,0.1)] hover:shadow-[0_0_30px_rgba(255,255,255,0.2)] transition-all duration-300 transform hover:-translate-y-0.5 mt-2"
                      >
                        Create On-Chain Invoice
                      </button>
                    </div>

                    <div className="bg-black/20 rounded-2xl p-6 border border-emerald-500/20 space-y-5 mt-4 relative overflow-hidden">
                      <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/10 rounded-bl-full blur-xl pointer-events-none"></div>
                      <h3 className="text-sm font-semibold text-emerald-400 uppercase tracking-wider mb-2 relative z-10">2. Pay with Arc Memo</h3>
                      <input 
                        type="text" 
                        placeholder="Invoice ID (bytes32)" 
                        className="w-full relative z-10 bg-black/40 border border-emerald-500/20 rounded-xl p-4 text-sm text-emerald-100 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all duration-300 placeholder:text-emerald-900/50 shadow-inner"
                        value={activeInvoiceId}
                        onChange={(e) => setActiveInvoiceId(e.target.value)}
                      />
                      <button 
                        onClick={handlePayWithMemo}
                        className="w-full relative z-10 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-semibold py-4 px-4 rounded-xl shadow-[0_0_20px_rgba(16,185,129,0.3)] hover:shadow-[0_0_30px_rgba(16,185,129,0.5)] transition-all duration-300 transform hover:-translate-y-0.5 mt-2"
                      >
                        Pay & Attach Memo Log
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
