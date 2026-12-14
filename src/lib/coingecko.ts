import { Connection, PublicKey, LAMPORTS_PER_SOL } from "@solana/web3.js";
import type { DataReceipt, TrendingPool, PoolAudit } from "./types";

export const SOL_MINT = "So11111111111111111111111111111111111111112";

export function getApiTier(): "pro" | "demo" | "public" {
  const key = process.env.COINGECKO_API_KEY?.trim();
  const tier = process.env.COINGECKO_API_TIER?.trim().toLowerCase();
  if (!key) return "public";
  if (tier === "pro") return "pro";
  if (tier === "demo") return "demo";
  return "pro";
}

function getCoinGeckoConfig(): {
  baseUrl: string;
  headers: Record<string, string>;
  tier: "pro" | "demo" | "public";
} {
  const tier = getApiTier();
  const key = process.env.COINGECKO_API_KEY?.trim() || "";

  if (tier === "pro" && key) {
    return {
      baseUrl: "https://pro-api.coingecko.com/api/v3",
      headers: { "x-cg-pro-api-key": key, Accept: "application/json" },
      tier: "pro",
    };
  }
  if (tier === "demo" && key) {
    return {
      baseUrl: "https://api.coingecko.com/api/v3",
      headers: { "x-cg-demo-api-key": key, Accept: "application/json" },
      tier: "demo",
    };
  }
  return {
    baseUrl: "https://api.geckoterminal.com/api/v2",
    headers: { Accept: "application/json;version=20230302" },
    tier: "public",
  };
}

async function trackedFetch<T>(
  path: string,
  receipts: DataReceipt[],
  keyFieldsExtractor: (data: T) => Record<string, string | number | boolean | null>,
  forcePublicGeckoTerminal = false
): Promise<{ ok: boolean; status: number; data: T | null }> {
  const cfg = getCoinGeckoConfig();
  const usePublicGt = forcePublicGeckoTerminal || cfg.tier === "public";

  // Map /onchain/... paths to GeckoTerminal v2 paths when using public tier
  const resolvedPath = usePublicGt
    ? path.replace(/^\/onchain/, "")
    : path;
  const baseUrl = usePublicGt
    ? "https://api.geckoterminal.com/api/v2"
    : cfg.baseUrl;
  const headers: Record<string, string> = usePublicGt
    ? { Accept: "application/json;version=20230302" }
    : cfg.headers;
  const tierLabel = usePublicGt ? "public" : cfg.tier;

  const url = `${baseUrl}${resolvedPath}`;
  const start = Date.now();
  try {
    const res = await fetch(url, {
      headers,
      next: { revalidate: 30 },
    });
    const latencyMs = Date.now() - start;
    const json = (await res.json().catch(() => null)) as T | null;

    receipts.push({
      id: `cg-${receipts.length + 1}-${Date.now()}`,
      source: "coingecko",
      tier: tierLabel,
      endpoint: usePublicGt ? `/api/v2${resolvedPath}` : `/api/v3${resolvedPath}`,
      status: res.status,
      latencyMs,
      timestamp: new Date().toISOString(),
      keyFields: json ? keyFieldsExtractor(json) : { error: `HTTP ${res.status}` },
      rawPreview: json,
    });

    return { ok: res.ok, status: res.status, data: json };
  } catch (err) {
    const latencyMs = Date.now() - start;
    receipts.push({
      id: `cg-${receipts.length + 1}-${Date.now()}`,
      source: "coingecko",
      tier: tierLabel,
      endpoint: resolvedPath,
      status: 0,
      latencyMs,
      timestamp: new Date().toISOString(),
      keyFields: { error: err instanceof Error ? err.message : "Network error" },
    });
    return { ok: false, status: 0, data: null };
  }
}

interface GtPoolItem {
  id: string;
  attributes?: {
    address?: string;
    name?: string;
    base_token_price_usd?: string;
    price_change_percentage?: { h24?: string };
    volume_usd?: { h24?: string };
    reserve_in_usd?: string;
    transactions?: {
      h24?: { buys?: number; sells?: number };
    };
  };
  relationships?: {
    base_token?: { data?: { id?: string } };
    quote_token?: { data?: { id?: string } };
    dex?: { data?: { id?: string } };
  };
}

interface GtPoolsResponse {
  data?: GtPoolItem[];
}

function parsePoolItem(item: GtPoolItem): TrendingPool {
  const attr = item.attributes || {};
  const name = attr.name || "UNKNOWN / SOL";
  const parts = name.split("/").map((s) => s.trim());
  const baseSymbol = parts[0] || "TOKEN";
  const quoteSymbol = parts[1] || "SOL";

  const baseTokenId = item.relationships?.base_token?.data?.id || "";
  const baseTokenAddress = baseTokenId.replace(/^solana_/, "");
  const dexId = item.relationships?.dex?.data?.id || "raydium";

  const buys = attr.transactions?.h24?.buys ?? 0;
  const sells = attr.transactions?.h24?.sells ?? 0;

  return {
    id: item.id,
    address: attr.address || item.id.replace(/^solana_/, ""),
    name,
    baseTokenAddress,
    baseTokenSymbol: baseSymbol,
    quoteTokenSymbol: quoteSymbol,
    dexName: dexId,
    priceUsd: Number(attr.base_token_price_usd || 0),
    priceChange24h: Number(attr.price_change_percentage?.h24 || 0),
    volume24hUsd: Number(attr.volume_usd?.h24 || 0),
    reserveUsd: Number(attr.reserve_in_usd || 0),
    txCount24h: buys + sells,
    buys24h: buys,
    sells24h: sells,
  };
}

function dedupePoolsByPair(pools: TrendingPool[]): TrendingPool[] {
  // Megafilter can return the same pair from several pools/DEXes; keep the
  // highest-volume pool per pair so the feed never shows duplicate cards.
  const bestByPair = new Map<string, TrendingPool>();
  for (const pool of pools) {
    const key = pool.name.toUpperCase();
    const existing = bestByPair.get(key);
    if (!existing || pool.volume24hUsd > existing.volume24hUsd) {
      bestByPair.set(key, pool);
    }
  }
  return [...bestByPair.values()].sort(
    (a, b) => b.volume24hUsd - a.volume24hUsd
  );
}

export async function fetchSolanaMegafilterPools(
  receipts: DataReceipt[]
): Promise<TrendingPool[]> {
  const tier = getApiTier();
  if (tier === "pro" || tier === "demo") {
    const res = await trackedFetch<GtPoolsResponse>(
      "/onchain/pools/megafilter?networks=solana&sort=h24_volume_usd_desc&page=1",
      receipts,
      (d) => ({
        poolsReturned: Array.isArray(d?.data) ? d.data.length : 0,
        topPool: d?.data?.[0]?.attributes?.name ?? null,
      })
    );
    if (res.ok && res.data?.data?.length) {
      return dedupePoolsByPair(res.data.data.map(parsePoolItem)).slice(0, 12);
    }
  }

  // Public fallback or if megafilter unavailable
  const fallback = await trackedFetch<GtPoolsResponse>(
    "/onchain/networks/solana/trending_pools?page=1",
    receipts,
    (d) => ({
      poolsReturned: Array.isArray(d?.data) ? d.data.length : 0,
      topPool: d?.data?.[0]?.attributes?.name ?? null,
    }),
    true
  );

  if (fallback.ok && fallback.data?.data?.length) {
    return dedupePoolsByPair(fallback.data.data.map(parsePoolItem)).slice(
      0,
      12
    );
  }
  return [];
}

interface TokenPriceResponse {
  data?: {
    attributes?: {
      token_prices?: Record<string, string>;
    };
  };
}

export async function fetchSolanaTokenPrices(
  addresses: string[],
  receipts: DataReceipt[]
): Promise<Record<string, number>> {
  const unique = Array.from(new Set(addresses)).filter(Boolean).slice(0, 30);
  if (unique.length === 0) return {};

  const joined = unique.join(",");
  const res = await trackedFetch<TokenPriceResponse>(
    `/onchain/simple/networks/solana/token_price/${joined}`,
    receipts,
    (d) => {
      const prices = d?.data?.attributes?.token_prices || {};
      return {
        tokensRequested: unique.length,
        tokensPriced: Object.keys(prices).length,
      };
    }
  );

  const rawPrices = res.data?.data?.attributes?.token_prices || {};
  const result: Record<string, number> = {};
  for (const [mint, priceStr] of Object.entries(rawPrices)) {
    const val = Number(priceStr);
    if (!Number.isNaN(val) && val > 0) {
      result[mint] = val;
    }
  }
  return result;
}

export async function fetchPoolAndTokenAudit(
  tokenAddress: string,
  receipts: DataReceipt[]
): Promise<PoolAudit | null> {
  const res = await trackedFetch<GtPoolsResponse>(
    `/onchain/networks/solana/tokens/${tokenAddress}/pools?page=1`,
    receipts,
    (d) => ({
      tokenAddress,
      poolsFound: Array.isArray(d?.data) ? d.data.length : 0,
      topPoolReserveUsd: Number(d?.data?.[0]?.attributes?.reserve_in_usd || 0),
    })
  );

  const top = res.data?.data?.[0];
  if (!top) return null;

  const parsed = parsePoolItem(top);
  const totalTx = parsed.buys24h + parsed.sells24h;
  const buyPressurePct =
    totalTx > 0 ? Math.round((parsed.buys24h / totalTx) * 100) : 50;
  const liquidityToVolumeRatio =
    parsed.reserveUsd > 0
      ? Number((parsed.volume24hUsd / parsed.reserveUsd).toFixed(2))
      : 0;

  const auditReasons: string[] = [];
  let auditVerdict: "PASS" | "WARN" | "FAIL" = "PASS";

  if (parsed.reserveUsd < 10_000) {
    auditVerdict = "FAIL";
    auditReasons.push(
      `Critical low liquidity ($${parsed.reserveUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })})`
    );
  } else if (parsed.reserveUsd < 50_000) {
    auditVerdict = "WARN";
    auditReasons.push(
      `Moderate liquidity ($${parsed.reserveUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })})`
    );
  } else {
    auditReasons.push(
      `Healthy pool depth ($${parsed.reserveUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })})`
    );
  }

  if (totalTx === 0) {
    if (auditVerdict === "PASS") auditVerdict = "WARN";
    auditReasons.push("No 24h pool trades recorded");
  } else if (buyPressurePct < 35) {
    if (auditVerdict === "PASS") auditVerdict = "WARN";
    auditReasons.push(
      totalTx > 20
        ? `Heavy sell pressure (${100 - buyPressurePct}% sells in 24h)`
        : `Sell-skewed flow on thin volume (${buyPressurePct}% buys, ${totalTx} trades in 24h)`
    );
  } else if (buyPressurePct >= 65) {
    auditReasons.push(`Bullish flow (${buyPressurePct}% buys in 24h)`);
  } else {
    auditReasons.push(`Balanced flow (${buyPressurePct}% buys in 24h)`);
  }

  return {
    tokenAddress,
    tokenSymbol: parsed.baseTokenSymbol,
    poolAddress: parsed.address,
    dexName: parsed.dexName,
    priceUsd: parsed.priceUsd,
    reserveUsd: parsed.reserveUsd,
    volume24hUsd: parsed.volume24hUsd,
    priceChange24h: parsed.priceChange24h,
    buys24h: parsed.buys24h,
    sells24h: parsed.sells24h,
    buyPressurePct,
    liquidityToVolumeRatio,
    auditVerdict,
    auditReasons,
  };
}

export interface RpcWalletSnapshot {
  solBalance: number;
  tokenAccounts: Array<{
    mint: string;
    balance: number;
    decimals: number;
  }>;
  recentTxCount: number;
  latestTxSignature: string | null;
  latestTxTime: string | null;
}

export async function fetchWalletHoldingsViaRpc(
  walletAddress: string,
  receipts: DataReceipt[]
): Promise<RpcWalletSnapshot> {
  const rpcUrl =
    process.env.SOLANA_RPC_URL?.trim() || "https://api.mainnet-beta.solana.com";
  const connection = new Connection(rpcUrl, "confirmed");
  const pubkey = new PublicKey(walletAddress);

  const start = Date.now();
  const [lamports, parsedTokens, signatures] = await Promise.all([
    connection.getBalance(pubkey),
    connection.getParsedTokenAccountsByOwner(pubkey, {
      programId: new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"),
    }),
    connection.getSignaturesForAddress(pubkey, { limit: 15 }),
  ]);
  const latencyMs = Date.now() - start;

  const solBalance = lamports / LAMPORTS_PER_SOL;
  const tokenAccounts = parsedTokens.value
    .map((acc) => {
      const info = acc.account.data.parsed?.info;
      const amount = Number(info?.tokenAmount?.uiAmount || 0);
      const decimals = Number(info?.tokenAmount?.decimals || 0);
      const mint = String(info?.mint || "");
      return { mint, balance: amount, decimals };
    })
    .filter((t) => t.balance > 0 && t.mint.length > 0);

  const latest = signatures[0];
  const latestTxTime = latest?.blockTime
    ? new Date(latest.blockTime * 1000).toISOString()
    : null;

  receipts.push({
    id: `rpc-${receipts.length + 1}-${Date.now()}`,
    source: "solana-rpc",
    tier: "rpc",
    endpoint: "getBalance + getParsedTokenAccountsByOwner + getSignaturesForAddress",
    status: 200,
    latencyMs,
    timestamp: new Date().toISOString(),
    keyFields: {
      solBalance: Number(solBalance.toFixed(4)),
      nonZeroTokenAccounts: tokenAccounts.length,
      recentSignatures: signatures.length,
    },
  });

  return {
    solBalance,
    tokenAccounts,
    recentTxCount: signatures.length,
    latestTxSignature: latest?.signature || null,
    latestTxTime,
  };
}
