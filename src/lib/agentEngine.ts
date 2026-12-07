import {
  SOL_MINT,
  fetchPoolAndTokenAudit,
  fetchSolanaTokenPrices,
  fetchWalletHoldingsViaRpc,
  getApiTier,
} from "./coingecko";
import type {
  AgentStepLog,
  DataReceipt,
  InvestigationResult,
  MirrorCandidate,
  PoolAudit,
  RejectedCandidate,
  TokenHolding,
} from "./types";

export interface InvestigationParams {
  walletAddress: string;
  maxPositionUsd?: number;
  maxSlippageBps?: number;
  minPoolLiquidityUsd?: number;
}

const KNOWN_SYMBOLS: Record<string, { symbol: string; name: string }> = {
  [SOL_MINT]: { symbol: "SOL", name: "Solana" },
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: { symbol: "USDC", name: "USD Coin" },
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: { symbol: "USDT", name: "Tether USD" },
  JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN: { symbol: "JUP", name: "Jupiter" },
  DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263: { symbol: "BONK", name: "Bonk" },
  EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm: { symbol: "WIF", name: "dogwifhat" },
  "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs": { symbol: "ETH", name: "Wrapped ETH" },
  mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So: { symbol: "mSOL", name: "Marinade SOL" },
  J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn: { symbol: "JitoSOL", name: "Jito Staked SOL" },
};

async function synthesizeOptionalLlmBrief(
  facts: Record<string, unknown>
): Promise<string | null> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `You are WhaleMirror, an autonomous Solana forensic AI agent. Write a concise 2-sentence executive brief strictly using ONLY the numbers in this JSON. Do not invent any metrics.\n\n${JSON.stringify(facts)}`,
                  },
                ],
              },
            ],
          }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (typeof text === "string" && text.trim().length > 10) {
          return text.trim();
        }
      }
    } catch {
      // Fall back to deterministic brief
    }
  }
  return null;
}

export async function runForensicInvestigation(
  params: InvestigationParams
): Promise<InvestigationResult> {
  const walletAddress = params.walletAddress.trim();
  const maxPositionUsd = params.maxPositionUsd ?? 250;
  const maxSlippageBps = params.maxSlippageBps ?? 100;
  const minPoolLiquidityUsd = params.minPoolLiquidityUsd ?? 25_000;

  const receipts: DataReceipt[] = [];
  const agentSteps: AgentStepLog[] = [];

  // STEP 1: Wallet & Holdings Discovery
  const s1Start = Date.now();
  const rpcSnapshot = await fetchWalletHoldingsViaRpc(walletAddress, receipts);
  const mintsToPrice = [
    SOL_MINT,
    ...rpcSnapshot.tokenAccounts.slice(0, 20).map((t) => t.mint),
  ];
  const prices = await fetchSolanaTokenPrices(mintsToPrice, receipts);
  const solPriceUsd = prices[SOL_MINT] || 0;
  const solValueUsd = rpcSnapshot.solBalance * solPriceUsd;

  const rawHoldings: TokenHolding[] = rpcSnapshot.tokenAccounts
    .map((acc) => {
      const priceUsd = prices[acc.mint] ?? null;
      const valueUsd = priceUsd !== null ? acc.balance * priceUsd : null;
      const known = KNOWN_SYMBOLS[acc.mint];
      return {
        mint: acc.mint,
        symbol: known?.symbol || `${acc.mint.slice(0, 4)}...${acc.mint.slice(-4)}`,
        name: known?.name || "SPL Token",
        balance: acc.balance,
        decimals: acc.decimals,
        priceUsd,
        valueUsd,
        priceChange24h: null,
        poolReserveUsd: null,
        volume24hUsd: null,
        buySellRatio: null,
        riskFlag: priceUsd === null ? ("UNPRICED" as const) : ("SAFE" as const),
        riskReason:
          priceUsd === null
            ? "No active CoinGecko pool price found"
            : "Priced via CoinGecko Onchain API",
      };
    })
    .sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1));

  const tokenPortfolioUsd = rawHoldings.reduce(
    (sum, h) => sum + (h.valueUsd ?? 0),
    0
  );
  const totalPortfolioUsd = solValueUsd + tokenPortfolioUsd;

  agentSteps.push({
    step: 1,
    title: "Wallet & Holdings Discovery",
    status: "completed",
    durationMs: Date.now() - s1Start,
    summary: `Discovered ${rpcSnapshot.solBalance.toFixed(3)} SOL ($${solValueUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })}) and ${rawHoldings.length} SPL token accounts via Solana RPC + CoinGecko pricing.`,
    toolsUsed: ["Solana JSON-RPC", "CoinGecko Onchain Token Price"],
  });

  // STEP 2: Long-Tail Pool & Rug-Shield Audit
  const s2Start = Date.now();
  const STABLES = new Set([
    "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
  ]);
  const auditTargets = rawHoldings
    .filter((h) => h.priceUsd !== null && !STABLES.has(h.mint))
    .slice(0, 4);

  const poolAudits: PoolAudit[] = [];
  for (const target of auditTargets) {
    const audit = await fetchPoolAndTokenAudit(target.mint, receipts);
    if (audit) {
      poolAudits.push(audit);
      target.symbol = audit.tokenSymbol || target.symbol;
      target.priceChange24h = audit.priceChange24h;
      target.poolReserveUsd = audit.reserveUsd;
      target.volume24hUsd = audit.volume24hUsd;
      target.buySellRatio = audit.buyPressurePct;
      if (audit.auditVerdict === "FAIL") {
        target.riskFlag = "ILLIQUID";
        target.riskReason = audit.auditReasons.join("; ");
      } else if (audit.auditVerdict === "WARN") {
        target.riskFlag = "CAUTION";
        target.riskReason = audit.auditReasons.join("; ");
      } else {
        target.riskFlag = "SAFE";
        target.riskReason = audit.auditReasons.join("; ");
      }
    }
  }

  agentSteps.push({
    step: 2,
    title: "Long-Tail Pool & Rug-Shield Audit",
    status: poolAudits.some((a) => a.auditVerdict === "FAIL")
      ? "warning"
      : "completed",
    durationMs: Date.now() - s2Start,
    summary: `Audited ${poolAudits.length} top non-stablecoin pools for liquidity depth, 24h volume, and buy/sell pressure.`,
    toolsUsed: ["CoinGecko Token Pools", "Rug-Shield Liquidity Filter"],
  });

  // STEP 3: Smart-Money vs. Exit-Liquidity Scoring (Deterministic 0-100)
  const s3Start = Date.now();
  let score = 50;
  const findings: string[] = [];

  if (totalPortfolioUsd >= 100_000) {
    score += 20;
    findings.push(
      `High-capital wallet: $${totalPortfolioUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })} total tracked value.`
    );
  } else if (totalPortfolioUsd >= 10_000) {
    score += 10;
    findings.push(
      `Mid-tier active wallet: $${totalPortfolioUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })} total tracked value.`
    );
  } else {
    score -= 10;
    findings.push(
      `Low tracked capital ($${totalPortfolioUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })}); higher noise risk.`
    );
  }

  if (rpcSnapshot.recentTxCount >= 10) {
    score += 10;
    findings.push(
      `Active on-chain cadence: ${rpcSnapshot.recentTxCount} recent Solana transactions.`
    );
  } else if (rpcSnapshot.recentTxCount === 0) {
    score -= 15;
    findings.push("No recent Solana transactions detected.");
  }

  const failedAudits = poolAudits.filter((a) => a.auditVerdict === "FAIL").length;
  const passedAudits = poolAudits.filter((a) => a.auditVerdict === "PASS").length;
  const unpricedCount = rawHoldings.filter((h) => h.riskFlag === "UNPRICED").length;

  if (passedAudits > 0) {
    score += Math.min(20, passedAudits * 8);
    findings.push(
      `${passedAudits} held token(s) passed CoinGecko pool liquidity & flow checks.`
    );
  }
  if (failedAudits > 0) {
    score -= failedAudits * 15;
    findings.push(
      `${failedAudits} held token(s) failed liquidity depth checks (<$10k reserve).`
    );
  }
  if (unpricedCount > 5) {
    score -= 10;
    findings.push(
      `${unpricedCount} unpriced/dust SPL tokens detected in wallet.`
    );
  }

  const trustScore = Math.max(0, Math.min(100, score));
  const verdict: InvestigationResult["verdict"] =
    trustScore >= 70
      ? "VERIFIED SMART MONEY"
      : trustScore >= 45
        ? "SPECULATIVE"
        : "EXIT-LIQUIDITY RISK";

  agentSteps.push({
    step: 3,
    title: "Smart-Money vs. Exit-Liquidity Scoring",
    status: verdict === "EXIT-LIQUIDITY RISK" ? "warning" : "completed",
    durationMs: Date.now() - s3Start,
    summary: `Computed deterministic Trust Score ${trustScore}/100 (${verdict}) from live RPC & CoinGecko metrics.`,
    toolsUsed: ["Deterministic Scoring Engine"],
  });

  // STEP 4: Policy-Guarded Mirror Plan
  const s4Start = Date.now();
  const safeCandidates: MirrorCandidate[] = [];
  const rejectedCandidates: RejectedCandidate[] = [];

  for (const audit of poolAudits) {
    if (audit.reserveUsd < minPoolLiquidityUsd) {
      rejectedCandidates.push({
        mint: audit.tokenAddress,
        symbol: audit.tokenSymbol,
        reason: `Pool liquidity $${audit.reserveUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })} is below your $${minPoolLiquidityUsd.toLocaleString("en-US")} guardrail.`,
      });
      continue;
    }

    const suggestedUsd = Math.min(
      maxPositionUsd,
      Math.max(25, Math.round(audit.reserveUsd * 0.002))
    );

    safeCandidates.push({
      mint: audit.tokenAddress,
      symbol: audit.tokenSymbol,
      priceUsd: audit.priceUsd,
      suggestedUsd,
      maxSlippageBps,
      poolReserveUsd: audit.reserveUsd,
      volume24hUsd: audit.volume24hUsd,
      buyPressurePct: audit.buyPressurePct,
      jupiterSwapUrl: `https://jup.ag/swap/SOL-${audit.tokenAddress}`,
      reason: `Passed liquidity guardrail ($${audit.reserveUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })} reserve, ${audit.buyPressurePct}% 24h buy flow).`,
    });
  }

  agentSteps.push({
    step: 4,
    title: "Policy-Guarded Mirror Plan",
    status: "completed",
    durationMs: Date.now() - s4Start,
    summary: `Approved ${safeCandidates.length} safe mirror candidate(s) and blocked ${rejectedCandidates.length} illiquid token(s) under $${minPoolLiquidityUsd.toLocaleString("en-US")} guardrail.`,
    toolsUsed: ["Policy Guardrail Engine", "Jupiter Swap Router"],
  });

  const deterministicBrief = `WhaleMirror scored ${walletAddress.slice(0, 6)}...${walletAddress.slice(-4)} at ${trustScore}/100 (${verdict}) with $${totalPortfolioUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })} in tracked Solana assets. ${safeCandidates.length} token(s) passed the $${minPoolLiquidityUsd.toLocaleString("en-US")} pool liquidity guardrail for guarded copy-execution.`;

  const llmBrief = await synthesizeOptionalLlmBrief({
    walletAddress,
    trustScore,
    verdict,
    totalPortfolioUsd: Math.round(totalPortfolioUsd),
    solBalance: Number(rpcSnapshot.solBalance.toFixed(3)),
    safeCandidatesCount: safeCandidates.length,
    rejectedCandidatesCount: rejectedCandidates.length,
  });

  return {
    walletAddress,
    solBalance: rpcSnapshot.solBalance,
    solPriceUsd,
    totalPortfolioUsd,
    recentTxCount: rpcSnapshot.recentTxCount,
    latestTxSignature: rpcSnapshot.latestTxSignature,
    latestTxTime: rpcSnapshot.latestTxTime,
    verdict,
    trustScore,
    executiveBrief: llmBrief || deterministicBrief,
    findings,
    holdings: rawHoldings.slice(0, 15),
    poolAudits,
    mirrorPlan: {
      maxPositionUsd,
      maxSlippageBps,
      minPoolLiquidityUsd,
      safeCandidates,
      rejectedCandidates,
    },
    agentSteps,
    dataReceipts: receipts,
    apiTier: getApiTier(),
    generatedAt: new Date().toISOString(),
  };
}
