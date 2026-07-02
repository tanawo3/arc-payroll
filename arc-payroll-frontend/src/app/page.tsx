"use client";

import { useState, useEffect } from "react";
import { useAccount, useDeployContract, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { InvoiceRegistryABI, InvoiceRegistryBytecode } from "../contracts/InvoiceRegistry";
import { PayrollEscrowABI, PayrollEscrowBytecode } from "../contracts/PayrollEscrow";
import { parseUnits, encodeFunctionData, decodeEventLog } from "viem";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Rocket, 
  ShieldCheck, 
  Zap, 
  CheckCircle2, 
  Send,
  Database,
  Briefcase,
  Globe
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
        alert("🚀 Registry deployment sent! Tx: " + hash);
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
        alert("🚀 Escrow deployment sent! Tx: " + hash);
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
      alert("💸 Paid with Arc Memo! Tx: " + hash);
    } catch (e) {
      console.error(e);
      alert("Failed to pay with memo");
    }
  };

  const [activeTab, setActiveTab] = useState<"setup" | "invoice">("setup");

  if (!mounted) return null;

  return (
    <div className="min-h-screen bg-[#022c22] bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#064e3b] via-[#022c22] to-[#011b15] text-white p-6 md:p-12 relative overflow-hidden font-sans">
      
      {/* Namekian Planet Atmosphere Orbs (Dragon Balls / Stars) */}
      <motion.div 
        animate={{ y: [0, -20, 0], scale: [1, 1.1, 1] }} 
        transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
        className="absolute top-10 left-1/4 w-[500px] h-[500px] bg-[#34d399]/20 rounded-full blur-[150px] pointer-events-none"
      />
      <motion.div 
        animate={{ y: [0, 30, 0], scale: [1, 1.2, 1] }} 
        transition={{ duration: 15, repeat: Infinity, ease: "easeInOut", delay: 2 }}
        className="absolute bottom-10 right-1/4 w-[600px] h-[600px] bg-[#2dd4bf]/20 rounded-full blur-[180px] pointer-events-none"
      />
      <motion.div 
        animate={{ x: [0, 40, 0] }} 
        transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-[#10b981]/10 rounded-full blur-[200px] pointer-events-none"
      />

      <main className="max-w-4xl mx-auto space-y-12 relative z-10">
        
        {/* Header */}
        <motion.header 
          initial={{ opacity: 0, y: -50 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, type: "spring" }}
          className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 pb-8 border-b border-[#34d399]/20"
        >
          <div>
            <h1 className="text-4xl md:text-5xl font-black tracking-tighter bg-gradient-to-br from-[#6ee7b7] via-[#34d399] to-[#059669] bg-clip-text text-transparent drop-shadow-[0_0_20px_rgba(52,211,153,0.3)] mb-2">
              ARC PAYROLL
            </h1>
            <p className="text-[#a7f3d0] font-medium tracking-wide flex items-center gap-2">
              <Zap className="w-4 h-4 text-[#34d399]" /> 
              Planet Namek Edition
            </p>
          </div>
          <div className="shadow-[0_0_40px_rgba(16,185,129,0.3)] rounded-xl border border-[#34d399]/30 bg-[#064e3b]/50 backdrop-blur-md p-1">
            <ConnectButton />
          </div>
        </motion.header>

        {!isConnected ? (
          <motion.div 
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="flex flex-col items-center justify-center py-32 space-y-8"
          >
            <motion.div 
              animate={{ rotate: 360 }}
              transition={{ duration: 10, repeat: Infinity, ease: "linear" }}
              className="w-32 h-32 rounded-full bg-gradient-to-tr from-[#34d399]/20 to-[#059669]/20 border-2 border-[#34d399]/40 flex items-center justify-center shadow-[0_0_50px_rgba(52,211,153,0.3)]"
            >
              <Globe className="w-16 h-16 text-[#6ee7b7]" />
            </motion.div>
            <p className="text-2xl text-[#a7f3d0] font-bold tracking-wider">Connect to Arc Network</p>
          </motion.div>
        ) : (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="space-y-10"
          >
            {/* Custom Tabs */}
            <div className="flex p-1.5 space-x-2 bg-[#064e3b]/40 backdrop-blur-xl rounded-2xl max-w-sm mx-auto border border-[#34d399]/20 shadow-[0_0_30px_rgba(0,0,0,0.5)] relative overflow-hidden">
              <motion.div 
                layout
                className="absolute inset-y-1.5 rounded-xl bg-gradient-to-r from-[#10b981] to-[#059669] shadow-[0_0_20px_rgba(16,185,129,0.5)] z-0"
                style={{
                  width: "calc(50% - 6px)",
                  left: activeTab === "setup" ? "6px" : "calc(50% + 2px)",
                }}
                transition={{ type: "spring", stiffness: 300, damping: 25 }}
              />
              <button
                onClick={() => setActiveTab("setup")}
                className={`w-full py-3 text-sm font-bold rounded-xl transition-all duration-300 relative z-10 flex items-center justify-center gap-2 ${activeTab === "setup" ? "text-white" : "text-[#a7f3d0]/60 hover:text-[#a7f3d0]"}`}
              >
                <Database className="w-4 h-4" /> Setup
              </button>
              <button
                onClick={() => setActiveTab("invoice")}
                className={`w-full py-3 text-sm font-bold rounded-xl transition-all duration-300 relative z-10 flex items-center justify-center gap-2 ${activeTab === "invoice" ? "text-white" : "text-[#a7f3d0]/60 hover:text-[#a7f3d0]"}`}
              >
                <Briefcase className="w-4 h-4" /> Workflow
              </button>
            </div>

            <AnimatePresence mode="wait">
              {activeTab === "setup" && (
                <motion.div 
                  key="setup"
                  initial={{ opacity: 0, y: 20, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -20, scale: 0.95 }}
                  transition={{ duration: 0.4 }}
                  className="bg-[#022c22]/60 backdrop-blur-2xl border border-[#34d399]/30 rounded-[2rem] p-8 md:p-12 shadow-[0_20px_50px_rgba(0,0,0,0.5)] max-w-3xl mx-auto relative group overflow-hidden"
                >
                  <div className="absolute top-0 right-0 w-64 h-64 bg-[#10b981]/10 rounded-bl-full blur-3xl opacity-50 group-hover:opacity-100 transition-opacity duration-700"></div>

                  <div className="text-center relative z-10 mb-10">
                    <motion.div 
                      whileHover={{ rotate: 180, scale: 1.1 }}
                      transition={{ duration: 0.5 }}
                      className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-br from-[#10b981] to-[#047857] shadow-[0_0_30px_rgba(16,185,129,0.4)] flex items-center justify-center mb-6"
                    >
                      <ShieldCheck className="w-8 h-8 text-white" />
                    </motion.div>
                    <h2 className="text-3xl font-black text-white mb-3 tracking-wide">Core Infrastructure</h2>
                    <p className="text-[#a7f3d0]/80">Deploy the backbone contracts onto the Arc Testnet.</p>
                  </div>
                  
                  <div className="space-y-8 relative z-10">
                    <motion.div whileHover={{ scale: 1.02 }} className="bg-[#064e3b]/50 rounded-2xl p-6 border border-[#34d399]/20 hover:border-[#34d399]/50 transition-all duration-300">
                      <h3 className="text-sm font-bold text-[#6ee7b7] uppercase tracking-[0.2em] mb-4 flex items-center gap-2">
                        <Database className="w-4 h-4" /> Registry
                      </h3>
                      <input 
                        type="text" 
                        placeholder="Registry Contract Address (0x...)" 
                        className="w-full bg-[#022c22]/80 border border-[#34d399]/30 rounded-xl p-4 text-sm text-[#a7f3d0] outline-none focus:border-[#34d399] focus:ring-1 focus:ring-[#34d399] transition-all placeholder:text-[#a7f3d0]/30 shadow-inner mb-4 font-mono"
                        value={registryAddress}
                        onChange={(e) => setRegistryAddress(e.target.value)}
                      />
                      <button 
                        onClick={handleDeployRegistry}
                        disabled={isDeploying}
                        className="w-full bg-gradient-to-r from-[#10b981] to-[#059669] hover:from-[#34d399] hover:to-[#10b981] text-white font-bold py-4 px-4 rounded-xl shadow-[0_10px_20px_rgba(16,185,129,0.2)] hover:shadow-[0_15px_30px_rgba(16,185,129,0.4)] transition-all transform active:scale-95"
                      >
                        Deploy New Registry
                      </button>
                    </motion.div>

                    <motion.div whileHover={{ scale: 1.02 }} className="bg-[#064e3b]/50 rounded-2xl p-6 border border-[#34d399]/20 hover:border-[#34d399]/50 transition-all duration-300">
                      <h3 className="text-sm font-bold text-[#6ee7b7] uppercase tracking-[0.2em] mb-4 flex items-center gap-2">
                        <Rocket className="w-4 h-4" /> Escrow
                      </h3>
                      <input 
                        type="text" 
                        placeholder="Escrow Contract Address (0x...)" 
                        className="w-full bg-[#022c22]/80 border border-[#34d399]/30 rounded-xl p-4 text-sm text-[#a7f3d0] outline-none focus:border-[#34d399] focus:ring-1 focus:ring-[#34d399] transition-all placeholder:text-[#a7f3d0]/30 shadow-inner mb-4 font-mono"
                        value={escrowAddress}
                        onChange={(e) => setEscrowAddress(e.target.value)}
                      />
                      <button 
                        onClick={handleDeployEscrow}
                        disabled={isDeploying}
                        className="w-full bg-gradient-to-r from-[#10b981] to-[#059669] hover:from-[#34d399] hover:to-[#10b981] text-white font-bold py-4 px-4 rounded-xl shadow-[0_10px_20px_rgba(16,185,129,0.2)] hover:shadow-[0_15px_30px_rgba(16,185,129,0.4)] transition-all transform active:scale-95"
                      >
                        Deploy New Escrow
                      </button>
                    </motion.div>
                  </div>
                </motion.div>
              )}

              {activeTab === "invoice" && (
                <motion.div 
                  key="invoice"
                  initial={{ opacity: 0, y: 20, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -20, scale: 0.95 }}
                  transition={{ duration: 0.4 }}
                  className="bg-[#022c22]/60 backdrop-blur-2xl border border-[#34d399]/30 rounded-[2rem] p-8 md:p-12 shadow-[0_20px_50px_rgba(0,0,0,0.5)] max-w-3xl mx-auto relative overflow-hidden"
                >
                  <div className="absolute bottom-0 left-0 w-64 h-64 bg-[#34d399]/10 rounded-tr-full blur-3xl opacity-50"></div>

                  <div className="text-center relative z-10 mb-10">
                    <motion.div 
                      whileHover={{ scale: 1.1, rotate: -10 }}
                      className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-br from-[#34d399] to-[#059669] shadow-[0_0_30px_rgba(52,211,153,0.4)] flex items-center justify-center mb-6"
                    >
                      <Briefcase className="w-8 h-8 text-white" />
                    </motion.div>
                    <h2 className="text-3xl font-black text-white mb-3 tracking-wide">B2B Settelment</h2>
                    <p className="text-[#a7f3d0]/80">Create on-chain invoices and execute Arc Memo payments.</p>
                  </div>
                  
                  <div className="space-y-6 relative z-10">
                    <motion.div whileHover={{ scale: 1.01 }} className="bg-[#064e3b]/60 rounded-3xl p-8 border border-[#34d399]/20 shadow-xl relative overflow-hidden">
                      <div className="absolute top-0 right-0 p-4 opacity-10">
                        <Database className="w-32 h-32 text-[#34d399]" />
                      </div>
                      <h3 className="text-sm font-bold text-[#6ee7b7] uppercase tracking-[0.2em] mb-6 flex items-center gap-2 relative z-10">
                        1. Issue Invoice
                      </h3>
                      <div className="space-y-4 relative z-10">
                        <input 
                          type="text" 
                          placeholder="Payer Address (0x...)" 
                          className="w-full bg-[#022c22]/80 border border-[#34d399]/30 rounded-xl p-4 text-sm text-[#a7f3d0] outline-none focus:border-[#34d399] focus:ring-1 focus:ring-[#34d399] transition-all placeholder:text-[#a7f3d0]/30 font-mono"
                          value={invoicePayer}
                          onChange={(e) => setInvoicePayer(e.target.value)}
                        />
                        <div className="flex gap-4">
                          <input 
                            type="text" 
                            placeholder="Amount (USDC)" 
                            className="w-1/2 bg-[#022c22]/80 border border-[#34d399]/30 rounded-xl p-4 text-sm text-[#a7f3d0] outline-none focus:border-[#34d399] focus:ring-1 focus:ring-[#34d399] transition-all placeholder:text-[#a7f3d0]/30 font-mono"
                            value={invoiceAmount}
                            onChange={(e) => setInvoiceAmount(e.target.value)}
                          />
                          <input 
                            type="text" 
                            placeholder="Description" 
                            className="w-1/2 bg-[#022c22]/80 border border-[#34d399]/30 rounded-xl p-4 text-sm text-[#a7f3d0] outline-none focus:border-[#34d399] focus:ring-1 focus:ring-[#34d399] transition-all placeholder:text-[#a7f3d0]/30"
                            value={invoiceDesc}
                            onChange={(e) => setInvoiceDesc(e.target.value)}
                          />
                        </div>
                        <button 
                          onClick={handleCreateInvoice}
                          className="w-full bg-white text-[#064e3b] hover:bg-[#a7f3d0] font-black tracking-wide py-4 px-4 rounded-xl shadow-[0_10px_25px_rgba(255,255,255,0.1)] transition-all transform active:scale-95 mt-4"
                        >
                          GENERATE INVOICE
                        </button>
                      </div>
                    </motion.div>

                    <motion.div whileHover={{ scale: 1.01 }} className="bg-gradient-to-br from-[#10b981]/20 to-[#047857]/20 rounded-3xl p-8 border border-[#34d399]/40 shadow-[0_0_40px_rgba(16,185,129,0.1)] relative overflow-hidden backdrop-blur-md">
                      <div className="absolute -bottom-10 -right-10 opacity-20">
                        <Send className="w-48 h-48 text-[#34d399] transform -rotate-12" />
                      </div>
                      <h3 className="text-sm font-bold text-white uppercase tracking-[0.2em] mb-6 flex items-center gap-2 relative z-10">
                        <CheckCircle2 className="w-5 h-5 text-[#34d399]" /> 2. Pay & Attach Memo
                      </h3>
                      
                      {activeInvoiceId && (
                        <motion.div 
                          initial={{ opacity: 0, scale: 0.8 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className="mb-4 p-4 bg-[#064e3b]/80 border border-[#34d399]/50 rounded-xl flex items-center gap-3 relative z-10"
                        >
                          <Zap className="w-5 h-5 text-[#34d399] animate-pulse" />
                          <div className="overflow-hidden">
                            <p className="text-xs text-[#a7f3d0]/70 uppercase font-bold tracking-widest mb-1">Auto-Fetched Invoice ID</p>
                            <p className="text-sm text-white font-mono truncate">{activeInvoiceId}</p>
                          </div>
                        </motion.div>
                      )}

                      <div className="relative z-10 space-y-4">
                        {!activeInvoiceId && (
                          <input 
                            type="text" 
                            placeholder="Invoice ID (bytes32)" 
                            className="w-full bg-[#022c22]/90 border border-[#34d399]/50 rounded-xl p-4 text-sm text-white outline-none focus:border-white focus:ring-1 focus:ring-white transition-all placeholder:text-[#a7f3d0]/50 font-mono shadow-inner"
                            value={activeInvoiceId}
                            onChange={(e) => setActiveInvoiceId(e.target.value)}
                          />
                        )}
                        <button 
                          onClick={handlePayWithMemo}
                          className="w-full bg-gradient-to-r from-[#10b981] to-[#047857] hover:from-[#34d399] hover:to-[#10b981] text-white font-black tracking-widest py-4 px-4 rounded-xl shadow-[0_15px_30px_rgba(16,185,129,0.3)] hover:shadow-[0_20px_40px_rgba(16,185,129,0.5)] transition-all transform active:scale-95 flex items-center justify-center gap-3"
                        >
                          <Send className="w-5 h-5" /> EXECUTE MEMO PAY
                        </button>
                      </div>
                    </motion.div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </main>
    </div>
  );
}
