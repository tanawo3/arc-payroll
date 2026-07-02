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
  Lock,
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
        ease: [0.16, 1, 0.3, 1] // Wembi-like elegant easing
      }
    }),
    exit: { opacity: 0, y: -20, transition: { duration: 0.4 } }
  };

  return (
    <div className="min-h-screen bg-[#050505] text-[#ededed] font-sans selection:bg-[#ccff00] selection:text-black overflow-hidden flex flex-col">
      
      {/* Premium Minimalist Header */}
      <motion.header 
        custom={0} initial="hidden" animate="visible" variants={fadeUp}
        className="w-full border-b border-[#222] px-8 py-6 flex justify-between items-center bg-[#050505]/80 backdrop-blur-xl sticky top-0 z-50"
      >
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-full bg-[#ccff00] flex items-center justify-center text-black">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white leading-tight">ARC PAYROLL</h1>
            <p className="text-[10px] text-[#888] font-mono tracking-widest uppercase">Digital Twin of Finance</p>
          </div>
        </div>
        <div className="[&_button]:!bg-[#111] [&_button]:!border [&_button]:!border-[#333] [&_button]:!text-white [&_button]:!rounded-full [&_button]:!px-6 [&_button]:!py-2 [&_button]:hover:!bg-[#222] [&_button]:transition-all">
          <ConnectButton chainStatus="icon" showBalance={false} />
        </div>
      </motion.header>

      <main className="flex-grow flex flex-col items-center justify-center p-6 md:p-12 relative z-10 w-full max-w-7xl mx-auto">
        
        {!isConnected ? (
          <motion.div 
            custom={2} initial="hidden" animate="visible" variants={fadeUp}
            className="flex flex-col items-center justify-center text-center space-y-8 max-w-2xl"
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#222] bg-[#111] text-[#888] text-xs font-mono mb-4 uppercase tracking-widest">
              <span className="w-2 h-2 rounded-full bg-[#ccff00] animate-pulse"></span>
              System offline
            </div>
            <h2 className="text-5xl md:text-7xl font-semibold tracking-tighter text-white leading-[1.1]">
              Instant Digital Twin <br/>
              <span className="text-[#555]">of Your Payroll</span>
            </h2>
            <p className="text-[#888] text-lg max-w-lg font-light">
              Connect your wallet to deploy scalable smart contracts and execute decentralized workflows on the Arc Network.
            </p>
          </motion.div>
        ) : (
          <div className="w-full flex flex-col items-center">
            
            {/* Wembi Pill Tabs */}
            <motion.div 
              custom={1} initial="hidden" animate="visible" variants={fadeUp}
              className="flex p-1.5 space-x-1 bg-[#111] border border-[#222] rounded-full max-w-fit mx-auto mb-16"
            >
              <button
                onClick={() => setActiveTab("setup")}
                className={`px-8 py-3 text-sm font-medium rounded-full transition-all duration-500 relative z-10 flex items-center gap-2 ${activeTab === "setup" ? "text-black bg-[#ccff00]" : "text-[#888] hover:text-white"}`}
              >
                <TerminalSquare className="w-4 h-4" /> Core Infrastructure
              </button>
              <button
                onClick={() => setActiveTab("invoice")}
                className={`px-8 py-3 text-sm font-medium rounded-full transition-all duration-500 relative z-10 flex items-center gap-2 ${activeTab === "invoice" ? "text-black bg-[#ccff00]" : "text-[#888] hover:text-white"}`}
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
                    <div className="group relative bg-[#0a0a0a] border border-[#222] hover:border-[#ccff00]/50 transition-colors duration-500 rounded-[2rem] p-8 md:p-10 flex flex-col h-full overflow-hidden">
                      <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity duration-500 text-white">
                        <Database className="w-32 h-32" />
                      </div>
                      <div className="mb-10">
                        <div className="w-12 h-12 rounded-full border border-[#222] flex items-center justify-center mb-6 bg-[#111]">
                          <Database className="w-5 h-5 text-[#ccff00]" />
                        </div>
                        <h3 className="text-2xl font-semibold text-white tracking-tight mb-2">Registry Layer</h3>
                        <p className="text-[#666] font-light text-sm">Deploy the central data structure for B2B invoices.</p>
                      </div>
                      <div className="mt-auto space-y-4 relative z-10">
                        <div className="flex flex-col gap-2">
                          <label className="text-[10px] font-mono text-[#888] uppercase tracking-widest">Contract Address</label>
                          <input 
                            type="text" 
                            placeholder="0x..." 
                            className="w-full bg-[#111] border border-[#222] rounded-xl p-4 text-sm text-white outline-none focus:border-[#ccff00] transition-colors placeholder:text-[#444] font-mono"
                            value={registryAddress}
                            onChange={(e) => setRegistryAddress(e.target.value)}
                          />
                        </div>
                        <button 
                          onClick={handleDeployRegistry}
                          disabled={isDeploying}
                          className="w-full bg-white hover:bg-[#ccff00] text-black font-medium py-4 px-4 rounded-xl transition-colors duration-300 flex items-center justify-center gap-2"
                        >
                          Deploy System <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Escrow Block */}
                    <div className="group relative bg-[#0a0a0a] border border-[#222] hover:border-[#ccff00]/50 transition-colors duration-500 rounded-[2rem] p-8 md:p-10 flex flex-col h-full overflow-hidden">
                      <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity duration-500 text-white">
                        <ShieldCheck className="w-32 h-32" />
                      </div>
                      <div className="mb-10">
                        <div className="w-12 h-12 rounded-full border border-[#222] flex items-center justify-center mb-6 bg-[#111]">
                          <ShieldCheck className="w-5 h-5 text-[#ccff00]" />
                        </div>
                        <h3 className="text-2xl font-semibold text-white tracking-tight mb-2">Escrow Protocol</h3>
                        <p className="text-[#666] font-light text-sm">Secure, time-locked USDC payment settlements.</p>
                      </div>
                      <div className="mt-auto space-y-4 relative z-10">
                        <div className="flex flex-col gap-2">
                          <label className="text-[10px] font-mono text-[#888] uppercase tracking-widest">Contract Address</label>
                          <input 
                            type="text" 
                            placeholder="0x..." 
                            className="w-full bg-[#111] border border-[#222] rounded-xl p-4 text-sm text-white outline-none focus:border-[#ccff00] transition-colors placeholder:text-[#444] font-mono"
                            value={escrowAddress}
                            onChange={(e) => setEscrowAddress(e.target.value)}
                          />
                        </div>
                        <button 
                          onClick={handleDeployEscrow}
                          disabled={isDeploying}
                          className="w-full bg-[#111] hover:bg-[#ccff00] text-white hover:text-black border border-[#222] hover:border-transparent font-medium py-4 px-4 rounded-xl transition-colors duration-300 flex items-center justify-center gap-2"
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
                    <div className="bg-[#0a0a0a] border border-[#222] rounded-[2rem] p-8 md:p-12 relative overflow-hidden">
                      <div className="flex items-center gap-4 mb-8">
                        <div className="text-[10px] text-[#ccff00] border border-[#ccff00]/30 bg-[#ccff00]/10 px-3 py-1 rounded-full font-mono uppercase tracking-widest">Step 01</div>
                        <h3 className="text-2xl font-semibold text-white tracking-tight">Generate Invoice</h3>
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 relative z-10">
                        <div className="flex flex-col gap-2 md:col-span-2">
                          <label className="text-[10px] font-mono text-[#888] uppercase tracking-widest">Counterparty Address</label>
                          <input 
                            type="text" 
                            placeholder="0x..." 
                            className="w-full bg-[#111] border border-[#222] rounded-xl p-4 text-sm text-white outline-none focus:border-[#ccff00] transition-colors placeholder:text-[#444] font-mono"
                            value={invoicePayer}
                            onChange={(e) => setInvoicePayer(e.target.value)}
                          />
                        </div>
                        <div className="flex flex-col gap-2">
                          <label className="text-[10px] font-mono text-[#888] uppercase tracking-widest">Amount (USDC)</label>
                          <input 
                            type="text" 
                            placeholder="0.00" 
                            className="w-full bg-[#111] border border-[#222] rounded-xl p-4 text-sm text-white outline-none focus:border-[#ccff00] transition-colors placeholder:text-[#444] font-mono"
                            value={invoiceAmount}
                            onChange={(e) => setInvoiceAmount(e.target.value)}
                          />
                        </div>
                        <div className="flex flex-col gap-2">
                          <label className="text-[10px] font-mono text-[#888] uppercase tracking-widest">Description</label>
                          <input 
                            type="text" 
                            placeholder="e.g. Q3 Design Retainer" 
                            className="w-full bg-[#111] border border-[#222] rounded-xl p-4 text-sm text-white outline-none focus:border-[#ccff00] transition-colors placeholder:text-[#444]"
                            value={invoiceDesc}
                            onChange={(e) => setInvoiceDesc(e.target.value)}
                          />
                        </div>
                        <button 
                          onClick={handleCreateInvoice}
                          className="w-full md:col-span-2 bg-white hover:bg-[#ccff00] text-black font-medium py-4 px-4 rounded-xl transition-colors duration-300 flex items-center justify-center gap-2 mt-4"
                        >
                          Execute Generation <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Memo Payment */}
                    <div className="bg-[#0a0a0a] border border-[#222] rounded-[2rem] p-8 md:p-12 relative overflow-hidden">
                      <div className="flex items-center gap-4 mb-8">
                        <div className="text-[10px] text-[#ccff00] border border-[#ccff00]/30 bg-[#ccff00]/10 px-3 py-1 rounded-full font-mono uppercase tracking-widest">Step 02</div>
                        <h3 className="text-2xl font-semibold text-white tracking-tight">Memo Settlement</h3>
                      </div>
                      
                      {activeInvoiceId && (
                        <motion.div 
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          className="mb-6 p-4 bg-[#ccff00] rounded-xl flex items-center gap-4 relative z-10"
                        >
                          <div className="w-10 h-10 bg-black rounded-full flex items-center justify-center text-[#ccff00]">
                            <CheckCircle2 className="w-5 h-5" />
                          </div>
                          <div className="overflow-hidden">
                            <p className="text-xs text-black/60 uppercase font-bold tracking-widest mb-1">Invoice Fetched Automatically</p>
                            <p className="text-sm text-black font-mono truncate">{activeInvoiceId}</p>
                          </div>
                        </motion.div>
                      )}

                      <div className="space-y-4 relative z-10">
                        {!activeInvoiceId && (
                          <div className="flex flex-col gap-2">
                            <label className="text-[10px] font-mono text-[#888] uppercase tracking-widest">Manual Invoice ID</label>
                            <input 
                              type="text" 
                              placeholder="bytes32 hash" 
                              className="w-full bg-[#111] border border-[#222] rounded-xl p-4 text-sm text-white outline-none focus:border-[#ccff00] transition-colors placeholder:text-[#444] font-mono"
                              value={activeInvoiceId}
                              onChange={(e) => setActiveInvoiceId(e.target.value)}
                            />
                          </div>
                        )}
                        <button 
                          onClick={handlePayWithMemo}
                          className="w-full bg-[#111] border border-[#222] hover:bg-[#ccff00] hover:border-[#ccff00] text-white hover:text-black font-medium py-4 px-4 rounded-xl transition-colors duration-300 flex items-center justify-center gap-2"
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

      {/* Footer Grid lines */}
      <div className="h-[1px] w-full bg-[#222] mt-auto"></div>
      <footer className="w-full py-6 flex justify-between px-8 bg-[#050505] text-[10px] font-mono text-[#666] uppercase tracking-widest">
        <p>Built for Arc Hackathon</p>
        <p>System Status: <span className="text-[#ccff00]">Operational</span></p>
      </footer>
    </div>
  );
}
