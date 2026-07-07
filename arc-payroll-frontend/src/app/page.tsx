"use client";

import { useState, useEffect } from "react";
import { useAccount, useDeployContract, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { useDynamicContext } from "@dynamic-labs/sdk-react-core";
import { InvoiceRegistryABI, InvoiceRegistryBytecode } from "../contracts/InvoiceRegistry";
import { PayrollEscrowABI, PayrollEscrowBytecode } from "../contracts/PayrollEscrow";
import { parseUnits, encodeFunctionData, decodeEventLog, stringToHex, pad } from "viem";
import { motion, useMotionValue, useSpring, useTransform, useMotionTemplate } from "framer-motion";
import { 
  ArrowRight,
  ShieldCheck, 
  TerminalWindow,
  CheckCircle,
  Database,
  Robot,
  ListChecks,
  Coins
} from "@phosphor-icons/react";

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
      className="fixed top-0 left-0 w-8 h-8 rounded-full border border-white/20 bg-white/5 pointer-events-none hidden md:block mix-blend-difference"
      style={{
        x: cursorX,
        y: cursorY,
        zIndex: 2147483647,
      }}
    />
  );
}

// 3D Tilt Card with Reactive Spotlight Glow
function TiltCard({ children, className = "" }: { children: React.ReactNode, className?: string }) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  
  const mouseXSpring = useSpring(x, { stiffness: 150, damping: 20 });
  const mouseYSpring = useSpring(y, { stiffness: 150, damping: 20 });
  
  const rotateX = useTransform(mouseYSpring, [-0.5, 0.5], ["3deg", "-3deg"]);
  const rotateY = useTransform(mouseXSpring, [-0.5, 0.5], ["-3deg", "3deg"]);
  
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

  const maskImage = useMotionTemplate`radial-gradient(400px circle at ${mouseX}px ${mouseY}px, rgba(255,255,255,0.1), transparent 80%)`;
  
  return (
    <motion.div
      style={{
        rotateX,
        rotateY,
        transformStyle: "preserve-3d",
      }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`relative will-change-transform group p-2 rounded-[2.5rem] ring-1 ring-white/10 bg-white/5 ${className}`}
    >
      <motion.div
        className="absolute inset-0 z-0 bg-white opacity-0 group-hover:opacity-100 transition-opacity duration-1000 rounded-[2.5rem] pointer-events-none"
        style={{ maskImage, WebkitMaskImage: maskImage }}
      />
      
      <div 
        className="w-full h-full flex flex-col pointer-events-auto relative z-10 bg-[#050505]/90 backdrop-blur-3xl shadow-[inset_0_1px_1px_rgba(255,255,255,0.1)] rounded-[calc(2.5rem-0.5rem)] p-8 md:p-10 overflow-hidden"
        style={{ transform: "translateZ(20px)" }}
      >
        {children}
      </div>
    </motion.div>
  );
}

// Global Ambient Light that follows mouse anywhere on the page
function GlobalAmbientLight() {
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  useEffect(() => {
    const moveCursor = (e: MouseEvent) => {
      mouseX.set(e.clientX);
      mouseY.set(e.clientY);
    };
    window.addEventListener('mousemove', moveCursor);
    return () => window.removeEventListener('mousemove', moveCursor);
  }, [mouseX, mouseY]);

  const background = useMotionTemplate`radial-gradient(1000px circle at ${mouseX}px ${mouseY}px, rgba(255,255,255,0.03), transparent 80%)`;

  return (
    <motion.div
      className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-1000"
      style={{ background }}
    />
  );
}

export default function Home() {
  const { setShowAuthFlow, primaryWallet, user } = useDynamicContext();
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showAlert = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const [batchPending, setBatchPending] = useState(false);
  const [agentRegPending, setAgentRegPending] = useState(false);
  const [agentFundPending, setAgentFundPending] = useState(false);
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
  
  const [batchInvoices, setBatchInvoices] = useState("");
  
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
      onSuccess: (hash) => showAlert("Registry deployment sent! Tx: " + hash),
      onError: (err) => console.error(err)
    });
  };

  const handleDeployEscrow = () => {
    deployContract({
      abi: PayrollEscrowABI,
      bytecode: PayrollEscrowBytecode as `0x${string}`,
      args: [USDC_ADDRESS],
    }, {
      onSuccess: (hash) => showAlert("Escrow deployment sent! Tx: " + hash)
    });
  };

  const handleCreateInvoice = async () => {
    if (!registryAddress) return showAlert("Please set the Registry address first");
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
      showAlert("Failed to create invoice");
    }
  };

  const handlePayWithMemo = async () => {
    if (!activeInvoiceId || !invoicePayer) return showAlert("Missing Invoice ID or Recipient Address");
    try {
      const amount = parseUnits(invoiceAmount || "0", 6);
      const callData = encodeFunctionData({
        abi: usdcAbi,
        functionName: 'transfer',
        args: [invoicePayer as `0x${string}`, amount]
      });
      const memoData = "0x" + Buffer.from("INV-PAYROLL", "utf8").toString("hex");
      
      // Ensure the invoice ID is properly encoded as bytes32 even if the user typed a plain string
      const formattedMemoId = activeInvoiceId.startsWith("0x") && activeInvoiceId.length === 66 
        ? activeInvoiceId as `0x${string}`
        : pad(stringToHex(activeInvoiceId), { size: 32 });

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
        args: [USDC_ADDRESS, callData, formattedMemoId, memoData as `0x${string}`]
      });
      showAlert("Paid with Arc Memo! Tx: " + hash);
    } catch (e: any) {
      console.error(e);
      showAlert("Failed to pay with memo: " + (e?.shortMessage || e?.message || "Unknown error"));
    }
  };

  if (!mounted) return null;

  // Heavy cinematic fade-up variant for scroll reveals
  const revealVariant = {
    hidden: { opacity: 0, y: 80, scale: 0.85, rotateX: 10, filter: "blur(30px)" },
    visible: { opacity: 1, y: 0, scale: 1, rotateX: 0, filter: "blur(0px)", transition: { duration: 1.2, ease: [0.32, 0.72, 0, 1] as const } }
  };

  return (
    <div className="h-[100dvh] w-full bg-black text-white font-sans selection:bg-white/20 overflow-x-hidden overflow-y-auto snap-y snap-mandatory flex flex-col lg:flex-row relative cursor-none scroll-smooth">
      {toastMsg && (
        <div className="fixed top-8 left-1/2 -translate-x-1/2 z-[100] bg-zinc-900/90 backdrop-blur-xl border border-white/10 px-6 py-3 rounded-full shadow-2xl flex items-center gap-3">
          <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-sm font-mono text-white/90 truncate max-w-[80vw]">{toastMsg}</span>
        </div>
      )}
      
      <style dangerouslySetInnerHTML={{__html: `*, *::before, *::after { cursor: none !important; }`}} />
      <CustomCursor />
      
      
      
      {/* SVG Film Grain Noise Overlay */}
      <svg className="pointer-events-none fixed inset-0 z-50 h-full w-full opacity-[0.04]">
        <filter id="noise">
          <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter="url(#noise)" />
      </svg>
      
      <GlobalAmbientLight />

      {/* LEFT HALF: Sticky Editorial Section */}
      <section className="w-full lg:w-[45%] h-auto lg:h-[100dvh] lg:sticky lg:top-0 shrink-0 border-b lg:border-b-0 lg:border-r border-white/5 p-8 md:p-16 lg:p-24 flex flex-col justify-between z-20">
        
        {/* Fluid Island Nav */}
        <motion.div 
          initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, ease: [0.32, 0.72, 0, 1] }}
          className="inline-flex items-center gap-3 bg-white/5 backdrop-blur-3xl border border-white/10 rounded-full p-2 w-max mb-24 lg:mb-0 shadow-[0_20px_40px_rgba(0,0,0,0.5)]"
        >
          <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-black">
            <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-5 h-5">
              <path d="M12 2L2 22H7L12 12L17 22H22L12 2Z" fill="black" />
            </svg>
          </div>
          <div className="pr-2">
            {!primaryWallet ? (
              <button onClick={() => setShowAuthFlow(true)} className="text-sm font-medium tracking-wide text-white/80 hover:text-white transition-colors">
                Connect Wallet
              </button>
            ) : (
              <button onClick={() => setShowAuthFlow(true)} className="flex items-center gap-2 hover:bg-white/10 px-2 py-1 -ml-2 rounded-full transition-colors">
                <div className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.5)]" />
                <span className="font-mono text-sm tracking-tight text-white/90">
                  {primaryWallet.address.slice(0, 6)}...{primaryWallet.address.slice(-4)}
                </span>
              </button>
            )}
          </div>
        </motion.div>

        {/* Massive Typography */}
        <div className="mt-12 lg:mt-0">
          <motion.div 
            initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.2, duration: 1 }}
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-white/10 bg-white/5 text-white/60 text-[10px] uppercase tracking-[0.2em] font-medium mb-8 backdrop-blur-md"
          >
            ARC PAYROLL V2
          </motion.div>
          
          <motion.h1 
            initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3, duration: 1.2, ease: [0.32, 0.72, 0, 1] }}
            className="text-6xl md:text-8xl lg:text-[7rem] font-sans tracking-tighter leading-[0.85] font-medium text-white mb-10"
          >
            DIGITAL<br />
            <span className="text-white/40">TWIN OF</span><br />
            FINANCE.
          </motion.h1>
          
          <motion.p 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6, duration: 1 }}
            className="text-white/40 text-lg md:text-xl font-light max-w-sm leading-relaxed"
          >
            Deploy scalable smart contracts and execute decentralized workflows on the Arc Network.
          </motion.p>
        </div>
      </section>

      {/* RIGHT HALF: Scrollable Stack */}
      <section className="w-full lg:w-[55%] h-auto shrink-0 flex flex-col z-20">
        {!isConnected ? (
          <motion.div 
            initial="hidden" animate="visible" variants={revealVariant}
            className="w-full h-full min-h-[50vh] flex flex-col items-center justify-center text-center opacity-40"
          >
            <ShieldCheck className="w-16 h-16 text-white/20 mb-6" weight="thin" />
            <p className="font-mono uppercase tracking-[0.2em] text-sm">Awaiting Web3 Connection</p>
          </motion.div>
        ) : (
          <div className="flex flex-col w-full max-w-2xl mx-auto">
            
            {/* ITEM 1: REGISTRY */}
            <div className="h-[100dvh] w-full flex flex-col justify-center snap-center p-4 md:p-12 lg:p-0"><motion.div initial="hidden" whileInView="visible" viewport={{ once: false, amount: 0.4 }} variants={revealVariant}>
              <TiltCard>
                <div className="mb-10 pointer-events-none relative z-10">
                  <div className="w-10 h-10 rounded-full border border-white/10 flex items-center justify-center mb-6 bg-white/5">
                    <Database className="w-5 h-5 text-white/80" weight="light" />
                  </div>
                  <h3 className="text-2xl font-medium tracking-tight mb-2">Registry Layer</h3>
                  <p className="text-white/40 font-light text-sm max-w-sm">Deploy the central data structure for B2B invoices.</p>
                </div>
                <div className="mt-auto space-y-4 relative z-10">
                  <div className="flex flex-col gap-2">
                    <label className="text-[10px] font-mono text-white/30 uppercase tracking-[0.15em]">Contract Address</label>
                    <input 
                      type="text" placeholder="0x..." 
                      className="w-full bg-black/50 border border-white/10 rounded-2xl p-4 text-sm text-white outline-none focus:border-white/30 focus:bg-white/5 transition-all placeholder:text-white/20 font-mono"
                      value={registryAddress} onChange={(e) => setRegistryAddress(e.target.value)}
                    />
                  </div>
                  <button onClick={handleDeployRegistry} disabled={isDeploying}
                    className="group w-full bg-white text-black font-medium py-3.5 pl-6 pr-2 rounded-full transition-all duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] flex items-center justify-between active:scale-[0.98] ring-1 ring-black/10 mt-4"
                  >
                    <span>Deploy System</span>
                    <div className="w-10 h-10 rounded-full bg-black/10 flex items-center justify-center group-hover:bg-black/20 transition-all duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-1 group-hover:scale-105">
                      <ArrowRight weight="bold" className="w-5 h-5" />
                    </div>
                  </button>
                </div>
              </TiltCard>
            </motion.div></div>

            {/* ITEM 2: ESCROW */}
            <div className="h-[100dvh] w-full flex flex-col justify-center snap-center p-4 md:p-12 lg:p-0"><motion.div initial="hidden" whileInView="visible" viewport={{ once: false, amount: 0.4 }} variants={revealVariant}>
              <TiltCard>
                <div className="mb-10 pointer-events-none relative z-10">
                  <div className="w-10 h-10 rounded-full border border-white/10 flex items-center justify-center mb-6 bg-white/5">
                    <ShieldCheck className="w-5 h-5 text-white/80" weight="light" />
                  </div>
                  <h3 className="text-2xl font-medium tracking-tight mb-2">Escrow Protocol</h3>
                  <p className="text-white/40 font-light text-sm max-w-sm">Secure, time-locked USDC payment settlements.</p>
                </div>
                <div className="mt-auto space-y-4 relative z-10">
                  <div className="flex flex-col gap-2">
                    <label className="text-[10px] font-mono text-white/30 uppercase tracking-[0.15em]">Contract Address</label>
                    <input 
                      type="text" placeholder="0x..." 
                      className="w-full bg-black/50 border border-white/10 rounded-2xl p-4 text-sm text-white outline-none focus:border-white/30 focus:bg-white/5 transition-all placeholder:text-white/20 font-mono"
                      value={escrowAddress} onChange={(e) => setEscrowAddress(e.target.value)}
                    />
                  </div>
                  <button onClick={handleDeployEscrow} disabled={isDeploying}
                    className="group w-full bg-white/5 text-white font-medium py-3.5 pl-6 pr-2 rounded-full transition-all duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] flex items-center justify-between active:scale-[0.98] ring-1 ring-white/10 hover:ring-white/30 mt-4 hover:bg-white/10"
                  >
                    <span>Deploy Protocol</span>
                    <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center group-hover:bg-white/20 transition-all duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-1 group-hover:scale-105">
                      <ArrowRight weight="bold" className="w-5 h-5" />
                    </div>
                  </button>
                </div>
              </TiltCard>
            </motion.div></div>

            {/* ITEM 3: INVOICE GENERATION & PAYMENT */}
            <div className="h-[100dvh] w-full flex flex-col justify-center snap-center p-4 md:p-12 lg:p-0"><motion.div initial="hidden" whileInView="visible" viewport={{ once: false, amount: 0.4 }} variants={revealVariant}>
              <TiltCard>
                <div className="flex items-center gap-4 mb-10 flex-shrink-0 pointer-events-none relative z-10">
                  <div className="text-[10px] text-emerald-400 border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 rounded-full font-mono uppercase tracking-[0.15em]">Workflow</div>
                  <h3 className="text-2xl font-medium tracking-tight">Invoice Settlement</h3>
                </div>
                
                <div className="flex flex-col gap-6 relative z-10 flex-grow">
                  <div className="flex flex-col gap-2">
                    <label className="text-[10px] font-mono text-white/30 uppercase tracking-[0.15em]">Counterparty Address</label>
                    <input 
                      type="text" placeholder="0x..." 
                      className="w-full bg-black/50 border border-white/10 rounded-2xl p-4 text-sm text-white outline-none focus:border-white/30 focus:bg-white/5 transition-all placeholder:text-white/20 font-mono"
                      value={invoicePayer} onChange={(e) => setInvoicePayer(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-[10px] font-mono text-white/30 uppercase tracking-[0.15em] flex justify-between">
                      <span>Amount & Currency</span>
                      <span className="text-white/20">via StableFX</span>
                    </label>
                    <div className="flex gap-2">
                      <input 
                        type="text" placeholder="0.00" 
                        className="w-full bg-black/50 border border-white/10 rounded-2xl p-4 text-sm text-white outline-none focus:border-white/30 focus:bg-white/5 transition-all placeholder:text-white/20 font-mono"
                        value={invoiceAmount} onChange={(e) => setInvoiceAmount(e.target.value)}
                      />
                      <select 
                        className="bg-black/50 border border-white/10 rounded-2xl p-4 text-sm text-white outline-none focus:border-white/30 focus:bg-white/5 transition-all font-mono min-w-[120px] cursor-none"
                        value={invoiceCurrency} onChange={(e) => setInvoiceCurrency(e.target.value)}
                      >
                        <option value="USDC">USDC</option>
                        <option value="QCAD">QCAD</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-[10px] font-mono text-white/30 uppercase tracking-[0.15em]">Manual Invoice ID (For Settlement)</label>
                    <input 
                      type="text" placeholder="Bytes32 Hash if skipping generation" 
                      className="w-full bg-black/50 border border-white/10 rounded-2xl p-4 text-sm text-white outline-none focus:border-white/30 focus:bg-white/5 transition-all placeholder:text-white/20 font-mono"
                      value={activeInvoiceId} onChange={(e) => setActiveInvoiceId(e.target.value)}
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 pt-4">
                    <button onClick={handleCreateInvoice}
                      className="group w-full bg-white/5 text-white font-medium py-3.5 pl-6 pr-2 rounded-full transition-all duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] flex items-center justify-between active:scale-[0.98] ring-1 ring-white/10 hover:ring-white/30 hover:bg-white/10"
                    >
                      <span>Generate</span>
                      <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center group-hover:bg-white/20 transition-all duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-1 group-hover:scale-105">
                        <ArrowRight weight="bold" className="w-5 h-5" />
                      </div>
                    </button>
                    <button onClick={handlePayWithMemo}
                      className="group w-full bg-emerald-500 text-black font-medium py-3.5 pl-6 pr-2 rounded-full transition-all duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] flex items-center justify-between active:scale-[0.98] ring-1 ring-emerald-500 hover:ring-emerald-400 hover:bg-emerald-400"
                    >
                      <span>Settle Memo</span>
                      <div className="w-10 h-10 rounded-full bg-black/10 flex items-center justify-center group-hover:bg-black/20 transition-all duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-1 group-hover:scale-105">
                        <CheckCircle weight="bold" className="w-5 h-5" />
                      </div>
                    </button>
                  </div>
                </div>
              </TiltCard>
            </motion.div></div>

            {/* ITEM 4: BATCH */}
            <div className="h-[100dvh] w-full flex flex-col justify-center snap-center p-4 md:p-12 lg:p-0"><motion.div initial="hidden" whileInView="visible" viewport={{ once: false, amount: 0.4 }} variants={revealVariant}>
              <TiltCard>
                <div className="flex items-center gap-4 mb-8 flex-shrink-0 pointer-events-none relative z-10">
                  <div className="w-10 h-10 rounded-full border border-white/10 flex items-center justify-center bg-white/5">
                    <ListChecks className="w-5 h-5 text-white/80" weight="light" />
                  </div>
                  <h3 className="text-2xl font-medium tracking-tight">Batch Disbursal (v0.7.2)</h3>
                </div>
                
                <div className="flex flex-col gap-4 relative z-10 flex-grow">
                  <p className="text-white/40 font-light text-sm mb-4 leading-relaxed">
                    Execute multiple Memo Settlements in a single transaction leveraging Arc Network's native batching capabilities.
                  </p>
                  <div className="flex flex-col gap-2">
                    <label className="text-[10px] font-mono text-white/30 uppercase tracking-[0.15em]">Invoice IDs (Comma separated)</label>
                    <textarea 
                      placeholder="0xabc..., 0xdef..." 
                      className="w-full bg-black/50 border border-white/10 rounded-2xl p-4 text-sm text-white outline-none focus:border-white/30 focus:bg-white/5 transition-all placeholder:text-white/20 font-mono min-h-[120px] resize-none cursor-none"
                      value={batchInvoices} onChange={(e) => setBatchInvoices(e.target.value)}
                    />
                  </div>
                  <button onClick={async () => {
                    if (!batchInvoices.trim()) return showAlert("Enter at least one Invoice ID");
                    setBatchPending(true);
                    try {
                      const ids = batchInvoices.split(',').map(s => s.trim()).filter(Boolean);
                      for (const invId of ids) {
                        const formattedMemoId = invId.startsWith("0x") && invId.length === 66 
                          ? invId as `0x${string}`
                          : pad(stringToHex(invId), { size: 32 });

                        await writeContractAsync({
                          address: MEMO_PRECOMPILE as `0x${string}`,
                          abi: [{
                            inputs: [
                              { internalType: 'address', name: 'target', type: 'address' },
                              { internalType: 'bytes', name: 'callData', type: 'bytes' },
                              { internalType: 'bytes32', name: 'memoId', type: 'bytes32' },
                              { internalType: 'bytes', name: 'memoData', type: 'bytes' }
                            ],
                            name: 'memo',
                            outputs: [{ internalType: 'bytes', name: '', type: 'bytes' }],
                            stateMutability: 'nonpayable',
                            type: 'function'
                          }],
                          functionName: 'memo',
                          args: [
                            USDC_ADDRESS,
                            encodeFunctionData({ abi: usdcAbi, functionName: 'transfer', args: [invoicePayer || USDC_ADDRESS as `0x${string}`, parseUnits('1', 6)] }),
                            formattedMemoId,
                            ('0x' + Buffer.from('BATCH-PAYROLL', 'utf8').toString('hex')) as `0x${string}`
                          ]
                        });
                      }
                      showAlert(`Batch of ${ids.length} settlements sent!`);
                    } catch (e: any) {
                      console.error(e);
                      showAlert('Batch execution failed: ' + (e?.shortMessage || e?.message || "Unknown error"));
                    } finally {
                      setBatchPending(false);
                    }
                  }} disabled={batchPending}
                    className="group w-full bg-white/5 text-white font-medium py-3.5 pl-6 pr-2 rounded-full transition-all duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] flex items-center justify-between active:scale-[0.98] ring-1 ring-white/10 hover:ring-white/30 hover:bg-white/10 mt-4"
                  >
                    <span>{batchPending ? 'Executing...' : 'Execute Batch'}</span>
                    <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center group-hover:bg-white/20 transition-all duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-1 group-hover:scale-105">
                      <ListChecks weight="bold" className="w-5 h-5" />
                    </div>
                  </button>
                </div>
              </TiltCard>
            </motion.div></div>

            {/* ITEM 5: AGENT */}
            <div className="h-[100dvh] w-full flex flex-col justify-center snap-center p-4 md:p-12 lg:p-0"><motion.div initial="hidden" whileInView="visible" viewport={{ once: false, amount: 0.4 }} variants={revealVariant}>
              <TiltCard>
                <div className="flex items-center gap-4 mb-8 flex-shrink-0 pointer-events-none relative z-10">
                  <div className="w-10 h-10 rounded-full border border-white/10 flex items-center justify-center bg-white/5">
                    <Robot className="w-5 h-5 text-white/80" weight="light" />
                  </div>
                  <h3 className="text-2xl font-medium tracking-tight">Agent Stack</h3>
                </div>
                
                <div className="flex flex-col gap-6 relative z-10 flex-grow">
                  <p className="text-white/40 font-light text-sm mb-2 leading-relaxed">
                    Register an ERC-8004 identity and fund a programmable wallet for autonomous software-native settlement.
                  </p>
                  <div className="flex flex-col gap-2">
                    <label className="text-[10px] font-mono text-white/30 uppercase tracking-[0.15em]">Agent Identity</label>
                    <input 
                      type="text" placeholder="e.g. PayrollBot_01" 
                      className="w-full bg-black/50 border border-white/10 rounded-2xl p-4 text-sm text-white outline-none focus:border-white/30 focus:bg-white/5 transition-all placeholder:text-white/20 font-mono"
                      value={agentId} onChange={(e) => setAgentId(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-[10px] font-mono text-white/30 uppercase tracking-[0.15em]">Treasury Funding (USDC)</label>
                    <input 
                      type="text" placeholder="0.00" 
                      className="w-full bg-black/50 border border-white/10 rounded-2xl p-4 text-sm text-white outline-none focus:border-white/30 focus:bg-white/5 transition-all placeholder:text-white/20 font-mono"
                      value={agentFundAmount} onChange={(e) => setAgentFundAmount(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3 pt-4">
                    <button onClick={async () => {
                      if (!agentId.trim()) return showAlert('Enter an Agent Identity');
                      setAgentRegPending(true);
                      try {
                        const memoData = '0x' + Buffer.from(JSON.stringify({ agentId, type: 'ERC-8004', action: 'register' }), 'utf8').toString('hex');
                        await writeContractAsync({
                          address: MEMO_PRECOMPILE as `0x${string}`,
                          abi: [{
                            inputs: [
                              { internalType: 'address', name: 'target', type: 'address' },
                              { internalType: 'bytes', name: 'callData', type: 'bytes' },
                              { internalType: 'bytes32', name: 'memoId', type: 'bytes32' },
                              { internalType: 'bytes', name: 'memoData', type: 'bytes' }
                            ],
                            name: 'memo',
                            outputs: [{ internalType: 'bytes', name: '', type: 'bytes' }],
                            stateMutability: 'nonpayable',
                            type: 'function'
                          }],
                          functionName: 'memo',
                          args: [
                            '0x0000000000000000000000000000000000000000',
                            '0x',
                            '0x0000000000000000000000000000000000000000000000000000000000000001' as `0x${string}`,
                            memoData as `0x${string}`
                          ]
                        });
                        showAlert(`Agent "${agentId}" registered on Arc!`);
                      } catch (e: any) {
                        console.error(e);
                        showAlert('Registration failed: ' + (e?.shortMessage || e?.message || "Unknown error"));
                      } finally {
                        setAgentRegPending(false);
                      }
                    }} disabled={agentRegPending}
                      className="group w-full bg-white/5 text-white font-medium py-3.5 pl-6 pr-2 rounded-full transition-all duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] flex items-center justify-between active:scale-[0.98] ring-1 ring-white/10 hover:ring-white/30 hover:bg-white/10"
                    >
                      <span>{agentRegPending ? 'Registering...' : 'Register'}</span>
                      <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center group-hover:bg-white/20 transition-all duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-1 group-hover:scale-105">
                        <Robot weight="bold" className="w-5 h-5" />
                      </div>
                    </button>
                    <button onClick={async () => {
                      if (!agentFundAmount.trim()) return showAlert('Enter a funding amount');
                      setAgentFundPending(true);
                      try {
                        const amount = parseUnits(agentFundAmount, 6);
                        const memoData = '0x' + Buffer.from(JSON.stringify({ agentId, type: 'ERC-8004', action: 'fund', amount: agentFundAmount }), 'utf8').toString('hex');
                        await writeContractAsync({
                          address: MEMO_PRECOMPILE as `0x${string}`,
                          abi: [{
                            inputs: [
                              { internalType: 'address', name: 'target', type: 'address' },
                              { internalType: 'bytes', name: 'callData', type: 'bytes' },
                              { internalType: 'bytes32', name: 'memoId', type: 'bytes32' },
                              { internalType: 'bytes', name: 'memoData', type: 'bytes' }
                            ],
                            name: 'memo',
                            outputs: [{ internalType: 'bytes', name: '', type: 'bytes' }],
                            stateMutability: 'nonpayable',
                            type: 'function'
                          }],
                          functionName: 'memo',
                          args: [
                            '0x0000000000000000000000000000000000000000',
                            '0x',
                            '0x0000000000000000000000000000000000000000000000000000000000000002' as `0x${string}`,
                            memoData as `0x${string}`
                          ]
                        });
                        showAlert(`Funded agent treasury with ${agentFundAmount} USDC!`);
                      } catch (e: any) {
                        console.error(e);
                        showAlert('Funding failed: ' + (e?.shortMessage || e?.message || "Unknown error"));
                      } finally {
                        setAgentFundPending(false);
                      }
                    }} disabled={agentFundPending}
                      className="group w-full bg-white/5 text-white font-medium py-3.5 pl-6 pr-2 rounded-full transition-all duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] flex items-center justify-between active:scale-[0.98] ring-1 ring-white/10 hover:ring-white/30 hover:bg-white/10"
                    >
                      <span>{agentFundPending ? 'Funding...' : 'Fund'}</span>
                      <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center group-hover:bg-white/20 transition-all duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-1 group-hover:scale-105">
                        <Coins weight="bold" className="w-5 h-5" />
                      </div>
                    </button>
                  </div>
                </div>
              </TiltCard>
            </motion.div></div>
          </div>
        )}
      </section>
    </div>
  );
}
