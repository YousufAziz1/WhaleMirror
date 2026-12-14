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
  // Price the largest-balance accounts first so whale wallets with hundreds
  // of token accounts still get their meaningful holdings valued.
  const mintsToPrice = [
    SOL_MINT,
    ...[...rpcSnapshot.tokenAccounts]
      .sort((a, b) => b.balance - a.balance)
      .slice(0, 29)
      .map((t) => t.mint),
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
        // Priced is not the same as audited: only top holdings get a pool
        // audit, so unaudited rows must not claim a SAFE verdict.
        riskFlag:
          priceUsd === null ? ("UNPRICED" as const) : ("UNAUDITED" as const),
        riskReason:
          priceUsd === null
            ? "No active CoinGecko pool price found"
            : "Priced via CoinGecko Onchain API; pool outside the top-4 audit set",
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

  if (solPriceUsd === 0) {
    findings.push(
      "CoinGecko pricing was unavailable for this run, so USD values are understated; re-run to refresh."
    );
  }

  if (passedAudits > 0) {
    score += Math.min(20, passedAudits * 8);
    findings.push(
      `${passedAudits} of ${poolAudits.length} audited token pool(s) passed liquidity & flow checks (PASS verdict).`
    );
  }
  if (failedAudits > 0) {
    // Weight failures by exposure: a failed pool behind a dust position is
    // noise, while a failed pool behind a major holding is exit-liquidity.
    const holdingValueByMint = new Map(
      rawHoldings.map((h) => [h.mint, h.valueUsd ?? 0])
    );
    let penalty = 0;
    for (const audit of poolAudits) {
      if (audit.auditVerdict !== "FAIL") continue;
      const exposure = holdingValueByMint.get(audit.tokenAddress) ?? 0;
      penalty +=
        exposure >= 10_000 || exposure >= totalPortfolioUsd * 0.05 ? 15 : 5;
    }
    score -= penalty;
    findings.push(
      `${failedAudits} of ${poolAudits.length} audited token pool(s) failed liquidity depth checks (<$10k reserve), weighted by holding exposure (-${penalty} pts).`
    );
  }
  if (unpricedCount > 5) {
    // Large wallets accumulate spam/dust airdrops; only treat unpriced
    // tokens as a strong negative when the wallet itself is small.
    const penalty = totalPortfolioUsd < 10_000 ? 10 : 5;
    score -= penalty;
    findings.push(
      `${unpricedCount.toLocaleString("en-US")} unpriced/dust SPL tokens detected in wallet (-${penalty} pts).`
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

  const holdingByMint = new Map(rawHoldings.map((h) => [h.mint, h]));

  for (const audit of poolAudits) {
    const holding = holdingByMint.get(audit.tokenAddress);
    const holdingValueUsd = holding?.valueUsd ?? 0;
    const totalTx24h = audit.buys24h + audit.sells24h;

    // Never mirror a token the target wallet barely holds: a zero/dust
    // position is not a smart-money signal worth copying.
    if (!holding || holding.balance <= 0 || holdingValueUsd < 10) {
      rejectedCandidates.push({
        mint: audit.tokenAddress,
        symbol: audit.tokenSymbol,
        reason: `Target wallet holds only $${holdingValueUsd.toFixed(2)} of this token (dust position) — not a copyable smart-money signal.`,
      });
      continue;
    }

    if (audit.reserveUsd < minPoolLiquidityUsd) {
      rejectedCandidates.push({
        mint: audit.tokenAddress,
        symbol: audit.tokenSymbol,
        reason: `Pool liquidity $${audit.reserveUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })} is below your $${minPoolLiquidityUsd.toLocaleString("en-US")} guardrail.`,
      });
      continue;
    }

    // Block exit-liquidity setups: heavy sell pressure means mirroring
    // would buy into distribution, however deep the pool is.
    if (audit.buyPressurePct < 35 && totalTx24h > 20) {
      rejectedCandidates.push({
        mint: audit.tokenAddress,
        symbol: audit.tokenSymbol,
        reason: `Heavy sell pressure (${100 - audit.buyPressurePct}% sells across ${totalTx24h} trades in 24h) — blocked as exit-liquidity risk.`,
      });
      continue;
    }

    if (audit.auditVerdict === "FAIL") {
      rejectedCandidates.push({
        mint: audit.tokenAddress,
        symbol: audit.tokenSymbol,
        reason: `Failed Rug-Shield audit: ${audit.auditReasons.join("; ")}.`,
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
      reason: `Passed liquidity guardrail ($${audit.reserveUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })} reserve, ${audit.buyPressurePct}% 24h buy flow)${audit.auditVerdict === "WARN" ? "; audit caution: " + audit.auditReasons.join("; ") : ""}.`,
    });
  }

  agentSteps.push({
    step: 4,
    title: "Policy-Guarded Mirror Plan",
    status: "completed",
    durationMs: Date.now() - s4Start,
    summary: `Approved ${safeCandidates.length} mirror candidate(s) and blocked ${rejectedCandidates.length} token(s) under the $${minPoolLiquidityUsd.toLocaleString("en-US")} liquidity guardrail, dust-position and sell-pressure checks.`,
    toolsUsed: ["Policy Guardrail Engine", "Jupiter Swap Router"],
  });

  findings.push(
    `Mirror plan: ${safeCandidates.length} candidate(s) approved, ${rejectedCandidates.length} blocked by the $${minPoolLiquidityUsd.toLocaleString("en-US")} liquidity guardrail, dust-position (<$10 held) and heavy-sell-pressure checks.`
  );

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
