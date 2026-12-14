export interface DataReceipt {
  id: string;
  source: "coingecko" | "solana-rpc";
  tier: "pro" | "demo" | "public" | "rpc";
  endpoint: string;
  status: number;
  latencyMs: number;
  timestamp: string;
  keyFields: Record<string, string | number | boolean | null>;
  rawPreview?: unknown;
}

export interface TrendingPool {
  id: string;
  address: string;
  name: string;
  baseTokenAddress: string;
  baseTokenSymbol: string;
  quoteTokenSymbol: string;
  dexName: string;
  priceUsd: number;
  priceChange24h: number;
  volume24hUsd: number;
  reserveUsd: number;
  txCount24h: number;
  buys24h: number;
  sells24h: number;
}

export interface TokenHolding {
  mint: string;
  symbol: string;
  name: string;
  balance: number;
  decimals: number;
  priceUsd: number | null;
  valueUsd: number | null;
  priceChange24h: number | null;
  poolReserveUsd: number | null;
  volume24hUsd: number | null;
  buySellRatio: number | null;
  riskFlag: "SAFE" | "CAUTION" | "ILLIQUID" | "UNPRICED" | "UNAUDITED";
  riskReason: string;
}

export interface PoolAudit {
  tokenAddress: string;
  tokenSymbol: string;
  poolAddress: string;
  dexName: string;
  priceUsd: number;
  reserveUsd: number;
  volume24hUsd: number;
  priceChange24h: number;
  buys24h: number;
  sells24h: number;
  buyPressurePct: number;
  liquidityToVolumeRatio: number;
  auditVerdict: "PASS" | "WARN" | "FAIL";
  auditReasons: string[];
}

export interface AgentStepLog {
  step: number;
  title: string;
  status: "completed" | "warning" | "failed";
  durationMs: number;
  summary: string;
  toolsUsed: string[];
}

export interface MirrorCandidate {
  mint: string;
  symbol: string;
  priceUsd: number;
  suggestedUsd: number;
  maxSlippageBps: number;
  poolReserveUsd: number;
  volume24hUsd: number;
  buyPressurePct: number;
  jupiterSwapUrl: string;
  reason: string;
}

export interface RejectedCandidate {
  mint: string;
  symbol: string;
  reason: string;
}

export interface MirrorPlan {
  maxPositionUsd: number;
  maxSlippageBps: number;
  minPoolLiquidityUsd: number;
  safeCandidates: MirrorCandidate[];
  rejectedCandidates: RejectedCandidate[];
}

export interface WatchLogEntry {
  id: string;
  timestamp: string;
  walletAddress: string;
  trustScore: number;
  verdict: InvestigationResult["verdict"];
  approvedCount: number;
  blockedCount: number;
  approvedSymbols: string[];
  blockedSymbols: string[];
  changes: string[];
  verdictChanged: boolean;
}

export interface InvestigationResult {
  walletAddress: string;
  solBalance: number;
  solPriceUsd: number;
  totalPortfolioUsd: number;
  recentTxCount: number;
  latestTxSignature: string | null;
  latestTxTime: string | null;
  verdict: "VERIFIED SMART MONEY" | "SPECULATIVE" | "EXIT-LIQUIDITY RISK";
  trustScore: number;
  executiveBrief: string;
  findings: string[];
  holdings: TokenHolding[];
  poolAudits: PoolAudit[];
  mirrorPlan: MirrorPlan;
  agentSteps: AgentStepLog[];
  dataReceipts: DataReceipt[];
  apiTier: "pro" | "demo" | "public";
  generatedAt: string;
}
