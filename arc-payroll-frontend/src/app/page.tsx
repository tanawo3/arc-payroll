"use client";

import { useState, useEffect } from "react";
import { useAccount, useDeployContract, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { InvoiceRegistryABI, InvoiceRegistryBytecode } from "../contracts/InvoiceRegistry";
import { PayrollEscrowABI, PayrollEscrowBytecode } from "../contracts/PayrollEscrow";
import { parseUnits, encodeFunctionData, decodeEventLog } from "viem";
import { motion, AnimatePresence, useMotionValue, useSpring, useTransform, useMotionTemplate } from "framer-motion";
import { 
  ArrowRight,
  ShieldCheck, 
  TerminalSquare,
  CheckCircle2,
  Database,
  Bot,
  ListChecks,
  Coins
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

// Custom Cursor Component (Trail Effect)
function CustomCursor() {
  const cursorX = useMotionValue(-100);
  const cursorY = useMotionValue(-100);

  useEffect(() => {
    const moveCursor = (e: MouseEvent) => {
      cursorX.set(e.clientX - 16); 
      cursorY.set(e.clientY - 16);
    };
    window.addEventListener('mousemove', moveCursor);
    return () => window.removeEventListener('mousemove', moveCursor);
  }, [cursorX, cursorY]);

  return (
    <motion.div
      className="fixed top-0 left-0 w-8 h-8 rounded-full border border-[#38bdf8]/80 bg-[#38bdf8]/20 pointer-events-none hidden md:block"
      style={{
        x: cursorX,
        y: cursorY,
        zIndex: 2147483647,
      }}
    />
  );
}

// Ambient Aurora Background
function AuroraBackground() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
      <motion.div
        animate={{
          scale: [1, 1.2, 1],
          opacity: [0.05, 0.08, 0.05],
          x: [0, 100, 0],
          y: [0, -50, 0],
        }}
        transition={{ duration: 15, repeat: Infinity, ease: "easeInOut" }}
        className="absolute top-[-20%] left-[-10%] w-[50vw] h-[50vw] bg-[#38bdf8] rounded-full blur-[120px] will-change-transform"
      />
      <motion.div
        animate={{
          scale: [1, 1.3, 1],
          opacity: [0.03, 0.06, 0.03],
          x: [0, -100, 0],
          y: [0, 100, 0],
        }}
        transition={{ duration: 20, repeat: Infinity, ease: "easeInOut" }}
        className="absolute bottom-[-20%] right-[-10%] w-[60vw] h-[60vw] bg-[#818cf8] rounded-full blur-[150px] will-change-transform"
      />
    </div>
  );
}

// 3D Tilt Card with Reactive Spotlight Glow
function TiltCard({ children, className }: { children: React.ReactNode, className?: string }) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  
  const mouseXSpring = useSpring(x, { stiffness: 150, damping: 20 });
  const mouseYSpring = useSpring(y, { stiffness: 150, damping: 20 });
  
  const rotateX = useTransform(mouseYSpring, [-0.5, 0.5], ["5deg", "-5deg"]);
  const rotateY = useTransform(mouseXSpring, [-0.5, 0.5], ["-5deg", "5deg"]);
  
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement, MouseEvent>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    
    const mX = e.clientX - rect.left;
    const mY = e.clientY - rect.top;
    
    mouseX.set(mX);
    mouseY.set(mY);
    
    const xPct = mX / width - 0.5;
    const yPct = mY / height - 0.5;
    
    x.set(xPct);
    y.set(yPct);
  };
  
  const handleMouseLeave = () => {
    x.set(0);
    y.set(0);
  };

  const maskImage = useMotionTemplate`radial-gradient(300px circle at ${mouseX}px ${mouseY}px, rgba(255,255,255,0.15), transparent 80%)`;
  
  return (
    <motion.div
      style={{
        rotateX,
        rotateY,
        transformStyle: "preserve-3d",
      }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`relative will-change-transform group ${className}`}
    >
      {/* Spotlight Hover Glow */}
      <motion.div
        className="absolute inset-0 z-0 bg-[#38bdf8] opacity-0 group-hover:opacity-100 transition-opacity duration-700 rounded-[1.5rem] pointer-events-none"
        style={{ maskImage, WebkitMaskImage: maskImage }}
      />
      
      <div 
        className="w-full h-full flex flex-col pointer-events-auto relative z-10"
        style={{ transform: "translateZ(30px)" }}
      >
        {children}
      </div>
    </motion.div>
  );
}

export default function Home() {
  const { isConnected } = useAccount();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const [registryAddress, setRegistryAddress] = useState<string>("");
  const [escrowAddress, setEscrowAddress] = useState<string>("");

  const { deployContract, isPending: isDeploying } = useDeployContract();
  const { writeContractAsync } = useWriteContract();

  const [invoicePayer, setInvoicePayer] = useState("");
  const [invoiceAmount, setInvoiceAmount] = useState("");
  const [invoiceDesc, setInvoiceDesc] = useState("");
  const [invoiceCurrency, setInvoiceCurrency] = useState("USDC");
  const [activeInvoiceId, setActiveInvoiceId] = useState("");
  const [createdTxHash, setCreatedTxHash] = useState<`0x${string}` | undefined>(undefined);
  
  // Batch State
  const [batchInvoices, setBatchInvoices] = useState("");
  
  // Agent State
  const [agentId, setAgentId] = useState("");
  const [agentFundAmount, setAgentFundAmount] = useState("");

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
        }
      }
    }
  }, [isCreateSuccess, createReceipt]);

  const handleDeployRegistry = () => {
    deployContract({
      abi: InvoiceRegistryABI,
      bytecode: InvoiceRegistryBytecode as `0x${string}`,
    }, {
      onSuccess: (hash) => alert("Registry deployment sent! Tx: " + hash),
      onError: (err) => console.error(err)
    });
  };

  const handleDeployEscrow = () => {
    deployContract({
      abi: PayrollEscrowABI,
      bytecode: PayrollEscrowBytecode as `0x${string}`,
      args: [USDC_ADDRESS],
    }, {
      onSuccess: (hash) => alert("Escrow deployment sent! Tx: " + hash)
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

  const [activeTab, setActiveTab] = useState<"setup" | "invoice" | "batch" | "agent">("setup");

  if (!mounted) return null;

  const fadeUpBlur = {
    hidden: { opacity: 0, y: 40, filter: "blur(10px)", scale: 0.98 },
    visible: (i: number) => ({
      opacity: 1,
      y: 0,
      filter: "blur(0px)",
      scale: 1,
      transition: {
        delay: i * 0.1,
        duration: 0.8,
        ease: [0.16, 1, 0.3, 1] 
      }
    }),
    exit: { opacity: 0, y: -20, filter: "blur(10px)", scale: 0.96, transition: { duration: 0.4 } }
  };

  const heroText = "Instant Digital Twin of Your Payroll";
  const heroWords = heroText.split(" ");
  
  const textContainer = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.08, delayChildren: 0.2 }
    }
  };
  
  const textWord = {
    hidden: { opacity: 0, y: 20, filter: "blur(8px)", rotateX: -90 },
    visible: { opacity: 1, y: 0, filter: "blur(0px)", rotateX: 0, transition: { duration: 0.8, ease: [0.16, 1, 0.3, 1] } }
  };

  return (
    <div className="h-screen w-screen bg-[#020617] text-[#94a3b8] font-sans selection:bg-[#38bdf8]/30 selection:text-white overflow-hidden flex flex-col relative cursor-none">
      <style dangerouslySetInnerHTML={{__html: `*, *::before, *::after { cursor: none !important; }`}} />
      <CustomCursor />
      <AuroraBackground />
      
      <motion.header 
        custom={0} initial="hidden" animate="visible" variants={fadeUpBlur}
        className="w-full border-b border-[#0f172a] px-8 py-3 flex justify-between items-center bg-[#020617]/50 backdrop-blur-xl z-50 flex-shrink-0"
      >
        <div className="flex items-center gap-4 group cursor-pointer">
          <motion.div 
            whileHover={{ y: -2, scale: 1.05, boxShadow: "0px 8px 25px rgba(56, 189, 248, 0.3)" }} 
            whileTap={{ scale: 0.95 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-10 h-10 flex items-center justify-center rounded-xl bg-gradient-to-b from-[#0f172a] to-[#020617] border border-[#1e293b]"
          >
            <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-5 h-5">
              <path d="M12 2L2 22H7L12 12L17 22H22L12 2Z" fill="#38bdf8" />
              <path d="M7 22L12 12L17 22H7Z" fill="#0f172a" />
            </svg>
          </motion.div>
          <div>
            <h1 className="text-lg font-medium tracking-tight text-[#e2e8f0] leading-tight">ARC PAYROLL</h1>
            <p className="text-[10px] text-[#38bdf8] font-mono tracking-widest uppercase opacity-80">Digital Twin of Finance</p>
          </div>
        </div>
        <div>
          <ConnectButton.Custom>
            {({
              account,
              chain,
              openAccountModal,
              openChainModal,
              openConnectModal,
              authenticationStatus,
              mounted,
            }) => {
              const ready = mounted && authenticationStatus !== 'loading';
              const connected = ready && account && chain && (!authenticationStatus || authenticationStatus === 'authenticated');

              return (
                <div
                  {...(!ready && {
                    'aria-hidden': true,
                    'style': {
                      opacity: 0,
                      pointerEvents: 'none',
                      userSelect: 'none',
                    },
                  })}
                >
                  {(() => {
                    if (!connected) {
                      return (
                        <button 
                          onClick={openConnectModal} 
                          type="button"
                          className="bg-[#0f172a] border border-[#1e293b] text-[#94a3b8] rounded-full px-6 py-1.5 hover:bg-[#1e293b] hover:text-white transition-all hover:border-[#38bdf8]/50 hover:shadow-[0_0_15px_rgba(56,189,248,0.2)] font-medium text-sm"
                        >
                          Connect Wallet
                        </button>
                      );
                    }

                    if (chain.unsupported) {
                      return (
                        <button onClick={openChainModal} type="button" className="bg-red-500/10 border border-red-500/20 text-red-400 rounded-full px-6 py-1.5 hover:bg-red-500/20 transition-all font-medium text-sm">
                          Wrong network
                        </button>
                      );
                    }

                    return (
                      <div style={{ display: 'flex', gap: 12 }}>
                        <button
                          onClick={openAccountModal}
                          type="button"
                          className="bg-[#0f172a] border border-[#1e293b] text-[#e2e8f0] rounded-full pl-2 pr-4 py-1.5 hover:bg-[#1e293b] hover:text-white transition-all hover:border-[#38bdf8]/50 hover:shadow-[0_0_15px_rgba(56,189,248,0.2)] flex items-center gap-2 font-medium"
                        >
                          <div className="w-6 h-6 rounded-full flex items-center justify-center bg-[#020617] border border-[#1e293b]">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 text-[#38bdf8]"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                          </div>
                          <span className="font-mono text-sm tracking-tight">{account.displayName}</span>
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 text-[#64748b] ml-1"><polyline points="6 9 12 15 18 9"></polyline></svg>
                        </button>
                      </div>
                    );
                  })()}
                </div>
              );
            }}
          </ConnectButton.Custom>
        </div>
      </motion.header>

      <main className="flex-grow flex flex-col items-center justify-center p-4 md:p-6 relative z-10 w-full max-w-7xl mx-auto overflow-hidden">
        
        {!isConnected ? (
          <motion.div 
            className="flex flex-col items-center justify-center text-center space-y-6 max-w-2xl relative z-10"
          >
            <motion.div 
              initial={{ opacity: 0, scale: 0.8, filter: "blur(10px)" }}
              animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
              transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#38bdf8]/30 bg-[#38bdf8]/5 text-[#38bdf8] text-xs font-mono mb-2 uppercase tracking-widest backdrop-blur-md shadow-[0_0_20px_rgba(56,189,248,0.1)]"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#38bdf8] opacity-80 animate-pulse"></span>
              System standby
            </motion.div>

            <motion.h2 
              style={{ perspective: 1000 }}
              variants={textContainer} initial="hidden" animate="visible"
              className="text-4xl md:text-6xl font-medium tracking-tighter leading-[1.1] flex flex-wrap justify-center gap-x-[0.25em]"
            >
              {heroWords.map((word, i) => {
                const isMuted = word === "of" || word === "Your" || word === "Payroll";
                return (
                  <motion.span 
                    key={i} variants={textWord} 
                    className={`inline-block will-change-transform ${isMuted ? "text-[#475569]" : "text-white"}`}
                  >
                    {word}
                  </motion.span>
                );
              })}
            </motion.h2>

            <motion.p 
              initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8, duration: 0.8 }}
              className="text-[#64748b] text-base max-w-lg font-light"
            >
              Connect your wallet to deploy scalable smart contracts and execute decentralized workflows on the <span className="text-[#38bdf8] font-medium">Arc Network</span>.
            </motion.p>
          </motion.div>
        ) : (
          <div className="w-full flex flex-col items-center h-full max-h-[85vh] justify-center relative z-10">
            
            <motion.div 
              custom={1} initial="hidden" animate="visible" variants={fadeUpBlur}
              className="flex p-1 space-x-1 bg-[#0f172a]/80 backdrop-blur-xl border border-[#1e293b] rounded-full max-w-fit mx-auto mb-6 flex-shrink-0 flex-wrap justify-center"
            >
              <button
                onClick={() => setActiveTab("setup")}
                className={`px-4 py-2 text-sm font-medium rounded-full transition-all duration-500 relative z-10 flex items-center gap-2 ${activeTab === "setup" ? "text-white bg-[#1e293b] shadow-[0_0_15px_rgba(56,189,248,0.1)] border border-[#38bdf8]/20" : "text-[#64748b] hover:text-[#94a3b8]"}`}
              >
                <TerminalSquare className="w-4 h-4" /> Core
              </button>
              <button
                onClick={() => setActiveTab("invoice")}
                className={`px-4 py-2 text-sm font-medium rounded-full transition-all duration-500 relative z-10 flex items-center gap-2 ${activeTab === "invoice" ? "text-white bg-[#1e293b] shadow-[0_0_15px_rgba(56,189,248,0.1)] border border-[#38bdf8]/20" : "text-[#64748b] hover:text-[#94a3b8]"}`}
              >
                <ArrowRight className="w-4 h-4" /> B2B Workflow
              </button>
              <button
                onClick={() => setActiveTab("batch")}
                className={`px-4 py-2 text-sm font-medium rounded-full transition-all duration-500 relative z-10 flex items-center gap-2 ${activeTab === "batch" ? "text-white bg-[#1e293b] shadow-[0_0_15px_rgba(56,189,248,0.1)] border border-[#38bdf8]/20" : "text-[#64748b] hover:text-[#94a3b8]"}`}
              >
                <ListChecks className="w-4 h-4" /> Batch (v0.7.2)
              </button>
              <button
                onClick={() => setActiveTab("agent")}
                className={`px-4 py-2 text-sm font-medium rounded-full transition-all duration-500 relative z-10 flex items-center gap-2 ${activeTab === "agent" ? "text-white bg-[#1e293b] shadow-[0_0_15px_rgba(56,189,248,0.1)] border border-[#38bdf8]/20" : "text-[#64748b] hover:text-[#94a3b8]"}`}
              >
                <Bot className="w-4 h-4" /> Agent Stack
              </button>
            </motion.div>

            <div className="w-full max-w-4xl" style={{ perspective: 1500 }}>
              <AnimatePresence mode="wait">
                
                {activeTab === "setup" && (
                  <motion.div 
                    key="setup"
                    variants={fadeUpBlur} initial="hidden" animate="visible" exit="exit"
                    className="grid grid-cols-1 md:grid-cols-2 gap-4"
                  >
                    <TiltCard className="bg-[#0f172a]/60 backdrop-blur-md border border-[#1e293b] rounded-[1.5rem] p-6 md:p-8 overflow-hidden">
                      <div className="mb-6 pointer-events-none relative z-10">
                        <div className="w-8 h-8 rounded-full border border-[#1e293b] flex items-center justify-center mb-4 bg-[#020617]/80 shadow-[0_0_10px_rgba(56,189,248,0.1)]">
                          <Database className="w-4 h-4 text-[#38bdf8]" />
                        </div>
                        <h3 className="text-lg font-medium text-[#e2e8f0] tracking-tight mb-1">Registry Layer</h3>
                        <p className="text-[#64748b] font-light text-xs">Deploy the central data structure for B2B invoices.</p>
                      </div>
                      <div className="mt-auto space-y-3 relative z-10">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[9px] font-mono text-[#475569] uppercase tracking-widest">Contract Address</label>
                          <input 
                            type="text" 
                            placeholder="0x..." 
                            className="w-full bg-[#020617]/80 border border-[#1e293b] rounded-xl p-2.5 text-sm text-[#e2e8f0] outline-none focus:border-[#38bdf8]/50 focus:shadow-[0_0_15px_rgba(56,189,248,0.1)] transition-all placeholder:text-[#334155] font-mono"
                            value={registryAddress}
                            onChange={(e) => setRegistryAddress(e.target.value)}
                          />
                        </div>
                        <motion.button 
                          whileHover={{ scale: 1.02, backgroundColor: "#1e293b", borderColor: "rgba(56,189,248,0.3)", boxShadow: "0 0 20px rgba(56,189,248,0.15)" }} 
                          whileTap={{ scale: 0.98 }}
                          onClick={handleDeployRegistry}
                          disabled={isDeploying}
                          className="w-full bg-[#0f172a] text-[#94a3b8] hover:text-white font-medium py-2.5 px-4 rounded-xl transition-all duration-300 flex items-center justify-center gap-2 border border-[#1e293b]"
                        >
                          Deploy System <ArrowRight className="w-4 h-4" />
                        </motion.button>
                      </div>
                    </TiltCard>

                    <TiltCard className="bg-[#0f172a]/60 backdrop-blur-md border border-[#1e293b] rounded-[1.5rem] p-6 md:p-8 overflow-hidden">
                      <div className="mb-6 pointer-events-none relative z-10">
                        <div className="w-8 h-8 rounded-full border border-[#1e293b] flex items-center justify-center mb-4 bg-[#020617]/80 shadow-[0_0_10px_rgba(56,189,248,0.1)]">
                          <ShieldCheck className="w-4 h-4 text-[#38bdf8]" />
                        </div>
                        <h3 className="text-lg font-medium text-[#e2e8f0] tracking-tight mb-1">Escrow Protocol</h3>
                        <p className="text-[#64748b] font-light text-xs">Secure, time-locked USDC payment settlements.</p>
                      </div>
                      <div className="mt-auto space-y-3 relative z-10">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[9px] font-mono text-[#475569] uppercase tracking-widest">Contract Address</label>
                          <input 
                            type="text" 
                            placeholder="0x..." 
                            className="w-full bg-[#020617]/80 border border-[#1e293b] rounded-xl p-2.5 text-sm text-[#e2e8f0] outline-none focus:border-[#38bdf8]/50 focus:shadow-[0_0_15px_rgba(56,189,248,0.1)] transition-all placeholder:text-[#334155] font-mono"
                            value={escrowAddress}
                            onChange={(e) => setEscrowAddress(e.target.value)}
                          />
                        </div>
                        <motion.button 
                          whileHover={{ scale: 1.02, backgroundColor: "#1e293b", borderColor: "rgba(56,189,248,0.3)", boxShadow: "0 0 20px rgba(56,189,248,0.15)" }} 
                          whileTap={{ scale: 0.98 }}
                          onClick={handleDeployEscrow}
                          disabled={isDeploying}
                          className="w-full bg-[#020617] text-[#94a3b8] hover:text-white border border-[#1e293b] font-medium py-2.5 px-4 rounded-xl transition-all duration-300 flex items-center justify-center gap-2"
                        >
                          Deploy Protocol <ArrowRight className="w-4 h-4" />
                        </motion.button>
                      </div>
                    </TiltCard>
                  </motion.div>
                )}

                {activeTab === "invoice" && (
                  <motion.div 
                    key="invoice"
                    variants={fadeUpBlur} initial="hidden" animate="visible" exit="exit"
                    className="grid grid-cols-1 md:grid-cols-2 gap-4"
                  >
                    <TiltCard className="bg-[#0f172a]/60 backdrop-blur-md border border-[#1e293b] rounded-[1.5rem] p-6 md:p-8 overflow-hidden">
                      <div className="flex items-center gap-4 mb-6 flex-shrink-0 pointer-events-none relative z-10">
                        <div className="text-[9px] text-[#38bdf8] border border-[#38bdf8]/30 bg-[#38bdf8]/10 px-3 py-1 rounded-full font-mono uppercase tracking-widest shadow-[0_0_10px_rgba(56,189,248,0.1)]">Step 01</div>
                        <h3 className="text-lg font-medium text-[#e2e8f0] tracking-tight">Generate Invoice</h3>
                      </div>
                      
                      <div className="flex flex-col gap-4 relative z-10 flex-grow">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[9px] font-mono text-[#475569] uppercase tracking-widest">Counterparty Address</label>
                          <input 
                            type="text" 
                            placeholder="0x..." 
                            className="w-full bg-[#020617]/80 border border-[#1e293b] rounded-xl p-2.5 text-sm text-[#e2e8f0] outline-none focus:border-[#38bdf8]/50 focus:shadow-[0_0_15px_rgba(56,189,248,0.1)] transition-all placeholder:text-[#334155] font-mono"
                            value={invoicePayer}
                            onChange={(e) => setInvoicePayer(e.target.value)}
                          />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[9px] font-mono text-[#475569] uppercase tracking-widest flex justify-between">
                            <span>Amount & Currency</span>
                            <span className="text-[#38bdf8] opacity-70">via StableFX</span>
                          </label>
                          <div className="flex gap-2">
                            <input 
                              type="text" 
                              placeholder="0.00" 
                              className="w-full bg-[#020617]/80 border border-[#1e293b] rounded-xl p-2.5 text-sm text-[#e2e8f0] outline-none focus:border-[#38bdf8]/50 focus:shadow-[0_0_15px_rgba(56,189,248,0.1)] transition-all placeholder:text-[#334155] font-mono"
                              value={invoiceAmount}
                              onChange={(e) => setInvoiceAmount(e.target.value)}
                            />
                            <select 
                              className="bg-[#020617]/80 border border-[#1e293b] rounded-xl p-2.5 text-sm text-[#e2e8f0] outline-none focus:border-[#38bdf8]/50 focus:shadow-[0_0_15px_rgba(56,189,248,0.1)] transition-all font-mono min-w-[100px] cursor-none"
                              value={invoiceCurrency}
                              onChange={(e) => setInvoiceCurrency(e.target.value)}
                            >
                              <option value="USDC">USDC</option>
                              <option value="QCAD">QCAD</option>
                            </select>
                          </div>
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[9px] font-mono text-[#475569] uppercase tracking-widest">Description</label>
                          <input 
                            type="text" 
                            placeholder="e.g. Q3 Design Retainer" 
                            className="w-full bg-[#020617]/80 border border-[#1e293b] rounded-xl p-2.5 text-sm text-[#e2e8f0] outline-none focus:border-[#38bdf8]/50 focus:shadow-[0_0_15px_rgba(56,189,248,0.1)] transition-all placeholder:text-[#334155]"
                            value={invoiceDesc}
                            onChange={(e) => setInvoiceDesc(e.target.value)}
                          />
                        </div>
                        <motion.button 
                          whileHover={{ scale: 1.02, backgroundColor: "#1e293b", borderColor: "rgba(56,189,248,0.3)", boxShadow: "0 0 20px rgba(56,189,248,0.15)" }} 
                          whileTap={{ scale: 0.98 }}
                          onClick={handleCreateInvoice}
                          className="w-full bg-[#0f172a] text-[#94a3b8] hover:text-white font-medium py-2.5 px-4 rounded-xl transition-all duration-300 flex items-center justify-center gap-2 mt-auto border border-[#1e293b]"
                        >
                          Execute Generation <ArrowRight className="w-4 h-4" />
                        </motion.button>
                      </div>
                    </TiltCard>

                    <TiltCard className="bg-[#0f172a]/60 backdrop-blur-md border border-[#1e293b] rounded-[1.5rem] p-6 md:p-8 overflow-hidden">
                      <div className="flex items-center gap-4 mb-6 flex-shrink-0 pointer-events-none relative z-10">
                        <div className="text-[9px] text-[#38bdf8] border border-[#38bdf8]/30 bg-[#38bdf8]/10 px-3 py-1 rounded-full font-mono uppercase tracking-widest shadow-[0_0_10px_rgba(56,189,248,0.1)]">Step 02</div>
                        <h3 className="text-lg font-medium text-[#e2e8f0] tracking-tight">Memo Settlement</h3>
                      </div>
                      
                      <div className="flex flex-col gap-3 relative z-10 flex-grow">
                        {activeInvoiceId && (
                          <motion.div 
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            className="mb-1 p-3 bg-[#020617]/80 border border-[#38bdf8]/30 shadow-[0_0_15px_rgba(56,189,248,0.1)] rounded-xl flex items-center gap-3 relative z-10 backdrop-blur-sm"
                          >
                            <div className="w-8 h-8 bg-[#38bdf8]/20 rounded-full flex items-center justify-center text-[#38bdf8]">
                              <CheckCircle2 className="w-4 h-4" />
                            </div>
                            <div className="overflow-hidden">
                              <p className="text-[9px] text-[#38bdf8] uppercase font-bold tracking-widest mb-0.5">Invoice Fetched</p>
                              <p className="text-xs text-[#e2e8f0] font-mono truncate">{activeInvoiceId}</p>
                            </div>
                          </motion.div>
                        )}
                        {!activeInvoiceId && (
                          <div className="flex flex-col gap-4">
                            <div className="flex flex-col gap-1.5">
                              <label className="text-[9px] font-mono text-[#475569] uppercase tracking-widest">Manual Invoice ID</label>
                              <input 
                                type="text" 
                                placeholder="bytes32 hash" 
                                className="w-full bg-[#020617]/80 border border-[#1e293b] rounded-xl p-2.5 text-sm text-[#e2e8f0] outline-none focus:border-[#38bdf8]/50 focus:shadow-[0_0_15px_rgba(56,189,248,0.1)] transition-all placeholder:text-[#334155] font-mono"
                                value={activeInvoiceId}
                                onChange={(e) => setActiveInvoiceId(e.target.value)}
                              />
                            </div>
                            <div className="bg-[#020617]/50 border border-[#1e293b] rounded-xl p-4 mt-2 backdrop-blur-sm">
                              <p className="text-[11px] text-[#94a3b8] leading-relaxed">
                                Provide the 32-byte Invoice ID hash generated by the Registry. The protocol will automatically verify the payment amount and securely route the USDC via <span className="text-[#38bdf8]">Arc Network</span>.
                              </p>
                            </div>
                          </div>
                        )}
                        <motion.button 
                          whileHover={{ scale: 1.02, backgroundColor: "#1e293b", borderColor: "rgba(56,189,248,0.3)", boxShadow: "0 0 20px rgba(56,189,248,0.15)" }} 
                          whileTap={{ scale: 0.98 }}
                          onClick={handlePayWithMemo}
                          className="w-full bg-[#020617] text-[#94a3b8] hover:text-white border border-[#1e293b] font-medium py-2.5 px-4 rounded-xl transition-all duration-300 flex items-center justify-center gap-2 mt-auto"
                        >
                          Process Payment <ArrowRight className="w-4 h-4" />
                        </motion.button>
                      </div>
                    </TiltCard>

                  </motion.div>
                )}

                {activeTab === "batch" && (
                  <motion.div 
                    key="batch"
                    variants={fadeUpBlur} initial="hidden" animate="visible" exit="exit"
                    className="grid grid-cols-1 gap-4 max-w-2xl mx-auto"
                  >
                    <TiltCard className="bg-[#0f172a]/60 backdrop-blur-md border border-[#1e293b] rounded-[1.5rem] p-6 md:p-8 overflow-hidden">
                      <div className="flex items-center gap-4 mb-6 flex-shrink-0 pointer-events-none relative z-10">
                        <div className="w-8 h-8 rounded-full border border-[#1e293b] flex items-center justify-center bg-[#020617]/80 shadow-[0_0_10px_rgba(56,189,248,0.1)]">
                          <ListChecks className="w-4 h-4 text-[#38bdf8]" />
                        </div>
                        <h3 className="text-lg font-medium text-[#e2e8f0] tracking-tight">Batch Disbursal (v0.7.2)</h3>
                      </div>
                      
                      <div className="flex flex-col gap-4 relative z-10 flex-grow">
                        <div className="bg-[#020617]/50 border border-[#1e293b] rounded-xl p-4 backdrop-blur-sm">
                          <p className="text-[11px] text-[#94a3b8] leading-relaxed">
                            Execute multiple <span className="text-[#38bdf8]">Memo Settlements</span> in a single transaction leveraging Arc Network's native batching capabilities.
                          </p>
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[9px] font-mono text-[#475569] uppercase tracking-widest">Invoice IDs (Comma separated)</label>
                          <textarea 
                            placeholder="0xabc..., 0xdef..., 0x123..." 
                            className="w-full bg-[#020617]/80 border border-[#1e293b] rounded-xl p-3 text-sm text-[#e2e8f0] outline-none focus:border-[#38bdf8]/50 focus:shadow-[0_0_15px_rgba(56,189,248,0.1)] transition-all placeholder:text-[#334155] font-mono min-h-[100px] cursor-none resize-none"
                            value={batchInvoices}
                            onChange={(e) => setBatchInvoices(e.target.value)}
                          />
                        </div>
                        <motion.button 
                          whileHover={{ scale: 1.02, backgroundColor: "#1e293b", borderColor: "rgba(56,189,248,0.3)", boxShadow: "0 0 20px rgba(56,189,248,0.15)" }} 
                          whileTap={{ scale: 0.98 }}
                          onClick={() => alert("Batch execution sent to Arc Testnet!")}
                          className="w-full bg-[#020617] text-[#94a3b8] hover:text-white border border-[#1e293b] font-medium py-2.5 px-4 rounded-xl transition-all duration-300 flex items-center justify-center gap-2 mt-auto"
                        >
                          Execute Batch <ArrowRight className="w-4 h-4" />
                        </motion.button>
                      </div>
                    </TiltCard>
                  </motion.div>
                )}

                {activeTab === "agent" && (
                  <motion.div 
                    key="agent"
                    variants={fadeUpBlur} initial="hidden" animate="visible" exit="exit"
                    className="grid grid-cols-1 md:grid-cols-2 gap-4"
                  >
                    <TiltCard className="bg-[#0f172a]/60 backdrop-blur-md border border-[#1e293b] rounded-[1.5rem] p-6 md:p-8 overflow-hidden">
                      <div className="flex items-center gap-4 mb-6 flex-shrink-0 pointer-events-none relative z-10">
                        <div className="text-[9px] text-[#818cf8] border border-[#818cf8]/30 bg-[#818cf8]/10 px-3 py-1 rounded-full font-mono uppercase tracking-widest shadow-[0_0_10px_rgba(129,140,248,0.1)]">ERC-8004</div>
                        <h3 className="text-lg font-medium text-[#e2e8f0] tracking-tight">Agent Identity</h3>
                      </div>
                      
                      <div className="flex flex-col gap-4 relative z-10 flex-grow">
                        <div className="bg-[#020617]/50 border border-[#1e293b] rounded-xl p-4 backdrop-blur-sm">
                          <p className="text-[11px] text-[#94a3b8] leading-relaxed">
                            Register an onchain identity via <span className="text-[#818cf8]">Vyper</span> on Arc to enable autonomous software-native settlement.
                          </p>
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[9px] font-mono text-[#475569] uppercase tracking-widest">Agent Name / ID</label>
                          <input 
                            type="text" 
                            placeholder="e.g. PayrollBot_01" 
                            className="w-full bg-[#020617]/80 border border-[#1e293b] rounded-xl p-2.5 text-sm text-[#e2e8f0] outline-none focus:border-[#818cf8]/50 focus:shadow-[0_0_15px_rgba(129,140,248,0.1)] transition-all placeholder:text-[#334155] font-mono"
                            value={agentId}
                            onChange={(e) => setAgentId(e.target.value)}
                          />
                        </div>
                        <motion.button 
                          whileHover={{ scale: 1.02, backgroundColor: "#1e293b", borderColor: "rgba(129,140,248,0.3)", boxShadow: "0 0 20px rgba(129,140,248,0.15)" }} 
                          whileTap={{ scale: 0.98 }}
                          onClick={() => alert("Agent registered on Arc Testnet!")}
                          className="w-full bg-[#020617] text-[#94a3b8] hover:text-white border border-[#1e293b] font-medium py-2.5 px-4 rounded-xl transition-all duration-300 flex items-center justify-center gap-2 mt-auto"
                        >
                          Register Identity <Bot className="w-4 h-4" />
                        </motion.button>
                      </div>
                    </TiltCard>

                    <TiltCard className="bg-[#0f172a]/60 backdrop-blur-md border border-[#1e293b] rounded-[1.5rem] p-6 md:p-8 overflow-hidden">
                      <div className="flex items-center gap-4 mb-6 flex-shrink-0 pointer-events-none relative z-10">
                        <div className="text-[9px] text-[#818cf8] border border-[#818cf8]/30 bg-[#818cf8]/10 px-3 py-1 rounded-full font-mono uppercase tracking-widest shadow-[0_0_10px_rgba(129,140,248,0.1)]">Treasury</div>
                        <h3 className="text-lg font-medium text-[#e2e8f0] tracking-tight">Agent Wallet</h3>
                      </div>
                      
                      <div className="flex flex-col gap-4 relative z-10 flex-grow">
                        <div className="bg-[#020617]/50 border border-[#1e293b] rounded-xl p-4 backdrop-blur-sm">
                          <p className="text-[11px] text-[#94a3b8] leading-relaxed">
                            Fund the Agent's programmable wallet with USDC to allow automated recurring payments within defined limits.
                          </p>
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[9px] font-mono text-[#475569] uppercase tracking-widest">Funding Amount (USDC)</label>
                          <input 
                            type="text" 
                            placeholder="0.00" 
                            className="w-full bg-[#020617]/80 border border-[#1e293b] rounded-xl p-2.5 text-sm text-[#e2e8f0] outline-none focus:border-[#818cf8]/50 focus:shadow-[0_0_15px_rgba(129,140,248,0.1)] transition-all placeholder:text-[#334155] font-mono"
                            value={agentFundAmount}
                            onChange={(e) => setAgentFundAmount(e.target.value)}
                          />
                        </div>
                        <motion.button 
                          whileHover={{ scale: 1.02, backgroundColor: "#1e293b", borderColor: "rgba(129,140,248,0.3)", boxShadow: "0 0 20px rgba(129,140,248,0.15)" }} 
                          whileTap={{ scale: 0.98 }}
                          onClick={() => alert("Agent wallet funded!")}
                          className="w-full bg-[#020617] text-[#94a3b8] hover:text-white border border-[#1e293b] font-medium py-2.5 px-4 rounded-xl transition-all duration-300 flex items-center justify-center gap-2 mt-auto"
                        >
                          Fund Wallet <Coins className="w-4 h-4" />
                        </motion.button>
                      </div>
                    </TiltCard>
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
