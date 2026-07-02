"use client";

import { useState, useEffect } from "react";
import { useAccount, useDeployContract, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { InvoiceRegistryABI, InvoiceRegistryBytecode } from "../contracts/InvoiceRegistry";
import { PayrollEscrowABI, PayrollEscrowBytecode } from "../contracts/PayrollEscrow";
import { parseUnits, encodeFunctionData, decodeEventLog } from "viem";
import { motion, AnimatePresence } from "framer-motion";
import { 
  ArrowRight,
  ShieldCheck, 
  TerminalSquare,
  CheckCircle2,
  Database
} from "lucide-react";

const USDC_ADDRESS = "0x3600000000000000000000000000000000000000";
const MEMO_PRECOMPILE = "0x5294E9927c3306DcBaDb03fe70b92e01cCede505";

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
  const { isConnected } = useAccount();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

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
            break;
          }
        } catch (e) {
          // ignore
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
        alert("Registry deployment sent! Tx: " + hash);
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
        alert("Escrow deployment sent! Tx: " + hash);
      }
    });
  };

  const handleCreateInvoice = async () => {
    if (!registryAddress) return alert("Please set the Registry address first");
    try {
      const amount = parseUnits(invoiceAmount, 6);
      const dueDate = Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60;
      
      const hash = await writeContractAsync({
        address: registryAddress as `0x${string}`,
        abi: InvoiceRegistryABI,
        functionName: 'createInvoice',
        args: [invoicePayer as `0x${string}`, amount, BigInt(dueDate), invoiceDesc]
      });
      setCreatedTxHash(hash as `0x${string}`);
    } catch (e) {
      console.error(e);
      alert("Failed to create invoice");
    }
  };

  const handlePayWithMemo = async () => {
    if (!activeInvoiceId || !invoicePayer) return alert("Missing Invoice ID or Recipient");
    try {
      const amount = parseUnits(invoiceAmount, 6);
      const callData = encodeFunctionData({
        abi: usdcAbi,
        functionName: 'transfer',
        args: [invoicePayer as `0x${string}`, amount]
      });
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
      alert("Paid with Arc Memo! Tx: " + hash);
    } catch (e) {
      console.error(e);
      alert("Failed to pay with memo");
    }
  };

  const [activeTab, setActiveTab] = useState<"setup" | "invoice">("setup");

  if (!mounted) return null;

  const fadeUp = {
    hidden: { opacity: 0, y: 40 },
    visible: (i: number) => ({
      opacity: 1,
      y: 0,
      transition: {
        delay: i * 0.1,
        duration: 0.8,
        ease: [0.16, 1, 0.3, 1] 
      }
    }),
    exit: { opacity: 0, y: -20, transition: { duration: 0.4 } }
  };

  return (
    <div className="min-h-screen bg-[#020617] text-[#e2e8f0] font-sans selection:bg-[#2563eb] selection:text-white overflow-hidden flex flex-col relative">
      
      {/* Muted Ambient Background */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-[#2563eb]/5 rounded-full blur-[200px] pointer-events-none z-0"></div>

      {/* Premium Minimalist Header */}
      <motion.header 
        custom={0} initial="hidden" animate="visible" variants={fadeUp}
        className="w-full border-b border-[#0f172a] px-8 py-6 flex justify-between items-center bg-[#020617]/90 backdrop-blur-xl sticky top-0 z-50"
      >
        <div className="flex items-center gap-4">
          <div className="relative w-10 h-10 flex items-center justify-center rounded-xl bg-gradient-to-b from-[#0f172a] to-[#020617] border border-[#1e293b]">
            <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-5 h-5">
              <path d="M12 2L2 22H7L12 12L17 22H22L12 2Z" fill="#64748b" />
              <path d="M7 22L12 12L17 22H7Z" fill="#334155" />
            </svg>
          </div>
          <div>
            <h1 className="text-lg font-medium tracking-tight text-[#f1f5f9] leading-tight">ARC PAYROLL</h1>
            <p className="text-[10px] text-[#64748b] font-mono tracking-widest uppercase">Digital Twin of Finance</p>
          </div>
        </div>
        <div className="[&_button]:!bg-[#0f172a] [&_button]:!border [&_button]:!border-[#1e293b] [&_button]:!text-[#cbd5e1] [&_button]:!rounded-full [&_button]:!px-6 [&_button]:!py-2 [&_button]:hover:!bg-[#1e293b] [&_button]:transition-all">
          <ConnectButton chainStatus="icon" showBalance={false} />
        </div>
      </motion.header>

      <main className="flex-grow flex flex-col items-center justify-center p-6 md:p-12 relative z-10 w-full max-w-7xl mx-auto">
        
        {!isConnected ? (
          <motion.div 
            custom={2} initial="hidden" animate="visible" variants={fadeUp}
            className="flex flex-col items-center justify-center text-center space-y-8 max-w-2xl"
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#1e293b] bg-[#0f172a]/50 text-[#64748b] text-xs font-mono mb-4 uppercase tracking-widest">
              <span className="w-1.5 h-1.5 rounded-full bg-[#64748b] opacity-50"></span>
              System standby
            </div>
            <h2 className="text-5xl md:text-7xl font-medium tracking-tighter text-[#f1f5f9] leading-[1.1]">
              Instant Digital Twin <br/>
              <span className="text-[#475569]">of Your Payroll</span>
            </h2>
            <p className="text-[#64748b] text-lg max-w-lg font-light">
              Connect your wallet to deploy scalable smart contracts and execute decentralized workflows on the Arc Network.
            </p>
          </motion.div>
        ) : (
          <div className="w-full flex flex-col items-center">
            
            {/* Wembi Pill Tabs with Muted Colors */}
            <motion.div 
              custom={1} initial="hidden" animate="visible" variants={fadeUp}
              className="flex p-1 space-x-1 bg-[#0f172a]/40 border border-[#1e293b] rounded-full max-w-fit mx-auto mb-16"
            >
              <button
                onClick={() => setActiveTab("setup")}
                className={`px-8 py-2.5 text-sm font-medium rounded-full transition-all duration-500 relative z-10 flex items-center gap-2 ${activeTab === "setup" ? "text-white bg-[#1e293b]" : "text-[#64748b] hover:text-[#cbd5e1]"}`}
              >
                <TerminalSquare className="w-4 h-4" /> Core Infrastructure
              </button>
              <button
                onClick={() => setActiveTab("invoice")}
                className={`px-8 py-2.5 text-sm font-medium rounded-full transition-all duration-500 relative z-10 flex items-center gap-2 ${activeTab === "invoice" ? "text-white bg-[#1e293b]" : "text-[#64748b] hover:text-[#cbd5e1]"}`}
              >
                <ArrowRight className="w-4 h-4" /> B2B Workflow
              </button>
            </motion.div>

            <div className="w-full max-w-4xl">
              <AnimatePresence mode="wait">
                
                {activeTab === "setup" && (
                  <motion.div 
                    key="setup"
                    variants={fadeUp} initial="hidden" animate="visible" exit="exit"
                    className="grid grid-cols-1 md:grid-cols-2 gap-6"
                  >
                    {/* Registry Block */}
                    <div className="group relative bg-[#0f172a]/40 border border-[#1e293b] hover:border-[#334155] transition-colors duration-500 rounded-[2rem] p-8 md:p-10 flex flex-col h-full overflow-hidden shadow-2xl shadow-black/40">
                      <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity duration-500 text-white">
                        <Database className="w-32 h-32" />
                      </div>
                      <div className="mb-10">
                        <div className="w-10 h-10 rounded-full border border-[#1e293b] flex items-center justify-center mb-6 bg-[#020617]/50">
                          <Database className="w-4 h-4 text-[#94a3b8]" />
                        </div>
                        <h3 className="text-xl font-medium text-[#f1f5f9] tracking-tight mb-2">Registry Layer</h3>
                        <p className="text-[#64748b] font-light text-sm">Deploy the central data structure for B2B invoices.</p>
                      </div>
                      <div className="mt-auto space-y-4 relative z-10">
                        <div className="flex flex-col gap-2">
                          <label className="text-[10px] font-mono text-[#475569] uppercase tracking-widest">Contract Address</label>
                          <input 
                            type="text" 
                            placeholder="0x..." 
                            className="w-full bg-[#020617]/50 border border-[#1e293b] rounded-xl p-3.5 text-sm text-[#cbd5e1] outline-none focus:border-[#475569] transition-colors placeholder:text-[#334155] font-mono shadow-inner"
                            value={registryAddress}
                            onChange={(e) => setRegistryAddress(e.target.value)}
                          />
                        </div>
                        <button 
                          onClick={handleDeployRegistry}
                          disabled={isDeploying}
                          className="w-full bg-[#1e293b] hover:bg-[#334155] text-white font-medium py-3.5 px-4 rounded-xl transition-colors duration-300 flex items-center justify-center gap-2 border border-[#334155]"
                        >
                          Deploy System <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Escrow Block */}
                    <div className="group relative bg-[#0f172a]/40 border border-[#1e293b] hover:border-[#334155] transition-colors duration-500 rounded-[2rem] p-8 md:p-10 flex flex-col h-full overflow-hidden shadow-2xl shadow-black/40">
                      <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity duration-500 text-white">
                        <ShieldCheck className="w-32 h-32" />
                      </div>
                      <div className="mb-10">
                        <div className="w-10 h-10 rounded-full border border-[#1e293b] flex items-center justify-center mb-6 bg-[#020617]/50">
                          <ShieldCheck className="w-4 h-4 text-[#94a3b8]" />
                        </div>
                        <h3 className="text-xl font-medium text-[#f1f5f9] tracking-tight mb-2">Escrow Protocol</h3>
                        <p className="text-[#64748b] font-light text-sm">Secure, time-locked USDC payment settlements.</p>
                      </div>
                      <div className="mt-auto space-y-4 relative z-10">
                        <div className="flex flex-col gap-2">
                          <label className="text-[10px] font-mono text-[#475569] uppercase tracking-widest">Contract Address</label>
                          <input 
                            type="text" 
                            placeholder="0x..." 
                            className="w-full bg-[#020617]/50 border border-[#1e293b] rounded-xl p-3.5 text-sm text-[#cbd5e1] outline-none focus:border-[#475569] transition-colors placeholder:text-[#334155] font-mono shadow-inner"
                            value={escrowAddress}
                            onChange={(e) => setEscrowAddress(e.target.value)}
                          />
                        </div>
                        <button 
                          onClick={handleDeployEscrow}
                          disabled={isDeploying}
                          className="w-full bg-[#020617] hover:bg-[#0f172a] text-[#94a3b8] hover:text-white border border-[#1e293b] font-medium py-3.5 px-4 rounded-xl transition-colors duration-300 flex items-center justify-center gap-2"
                        >
                          Deploy Protocol <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeTab === "invoice" && (
                  <motion.div 
                    key="invoice"
                    variants={fadeUp} initial="hidden" animate="visible" exit="exit"
                    className="w-full space-y-6"
                  >
                    {/* Invoice Generation */}
                    <div className="bg-[#0f172a]/40 border border-[#1e293b] rounded-[2rem] p-8 md:p-12 relative overflow-hidden shadow-2xl shadow-black/40">
                      <div className="flex items-center gap-4 mb-8">
                        <div className="text-[10px] text-[#64748b] border border-[#1e293b] bg-[#0f172a]/50 px-3 py-1 rounded-full font-mono uppercase tracking-widest">Step 01</div>
                        <h3 className="text-xl font-medium text-[#f1f5f9] tracking-tight">Generate Invoice</h3>
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 relative z-10">
                        <div className="flex flex-col gap-2 md:col-span-2">
                          <label className="text-[10px] font-mono text-[#475569] uppercase tracking-widest">Counterparty Address</label>
                          <input 
                            type="text" 
                            placeholder="0x..." 
                            className="w-full bg-[#020617]/50 border border-[#1e293b] rounded-xl p-3.5 text-sm text-[#cbd5e1] outline-none focus:border-[#475569] transition-colors placeholder:text-[#334155] font-mono shadow-inner"
                            value={invoicePayer}
                            onChange={(e) => setInvoicePayer(e.target.value)}
                          />
                        </div>
                        <div className="flex flex-col gap-2">
                          <label className="text-[10px] font-mono text-[#475569] uppercase tracking-widest">Amount (USDC)</label>
                          <input 
                            type="text" 
                            placeholder="0.00" 
                            className="w-full bg-[#020617]/50 border border-[#1e293b] rounded-xl p-3.5 text-sm text-[#cbd5e1] outline-none focus:border-[#475569] transition-colors placeholder:text-[#334155] font-mono shadow-inner"
                            value={invoiceAmount}
                            onChange={(e) => setInvoiceAmount(e.target.value)}
                          />
                        </div>
                        <div className="flex flex-col gap-2">
                          <label className="text-[10px] font-mono text-[#475569] uppercase tracking-widest">Description</label>
                          <input 
                            type="text" 
                            placeholder="e.g. Q3 Design Retainer" 
                            className="w-full bg-[#020617]/50 border border-[#1e293b] rounded-xl p-3.5 text-sm text-[#cbd5e1] outline-none focus:border-[#475569] transition-colors placeholder:text-[#334155] shadow-inner"
                            value={invoiceDesc}
                            onChange={(e) => setInvoiceDesc(e.target.value)}
                          />
                        </div>
                        <button 
                          onClick={handleCreateInvoice}
                          className="w-full md:col-span-2 bg-[#2563eb] hover:bg-[#1d4ed8] text-white font-medium py-3.5 px-4 rounded-xl transition-colors duration-300 flex items-center justify-center gap-2 mt-4 shadow-lg border border-[#1e40af]"
                        >
                          Execute Generation <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Memo Payment */}
                    <div className="bg-[#0f172a]/40 border border-[#1e293b] rounded-[2rem] p-8 md:p-12 relative overflow-hidden shadow-2xl shadow-black/40">
                      <div className="flex items-center gap-4 mb-8">
                        <div className="text-[10px] text-[#64748b] border border-[#1e293b] bg-[#0f172a]/50 px-3 py-1 rounded-full font-mono uppercase tracking-widest">Step 02</div>
                        <h3 className="text-xl font-medium text-[#f1f5f9] tracking-tight">Memo Settlement</h3>
                      </div>
                      
                      {activeInvoiceId && (
                        <motion.div 
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          className="mb-6 p-4 bg-[#1e293b] border border-[#334155] rounded-xl flex items-center gap-4 relative z-10"
                        >
                          <div className="w-10 h-10 bg-[#020617]/50 rounded-full flex items-center justify-center text-[#94a3b8]">
                            <CheckCircle2 className="w-5 h-5" />
                          </div>
                          <div className="overflow-hidden">
                            <p className="text-[10px] text-[#64748b] uppercase font-bold tracking-widest mb-1">Invoice Fetched Automatically</p>
                            <p className="text-sm text-[#cbd5e1] font-mono truncate">{activeInvoiceId}</p>
                          </div>
                        </motion.div>
                      )}

                      <div className="space-y-4 relative z-10">
                        {!activeInvoiceId && (
                          <div className="flex flex-col gap-2">
                            <label className="text-[10px] font-mono text-[#475569] uppercase tracking-widest">Manual Invoice ID</label>
                            <input 
                              type="text" 
                              placeholder="bytes32 hash" 
                              className="w-full bg-[#020617]/50 border border-[#1e293b] rounded-xl p-3.5 text-sm text-[#cbd5e1] outline-none focus:border-[#475569] transition-colors placeholder:text-[#334155] font-mono shadow-inner"
                              value={activeInvoiceId}
                              onChange={(e) => setActiveInvoiceId(e.target.value)}
                            />
                          </div>
                        )}
                        <button 
                          onClick={handlePayWithMemo}
                          className="w-full bg-[#020617] border border-[#1e293b] hover:bg-[#0f172a] hover:border-[#334155] text-[#94a3b8] hover:text-white font-medium py-3.5 px-4 rounded-xl transition-colors duration-300 flex items-center justify-center gap-2"
                        >
                          Process Payment <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
