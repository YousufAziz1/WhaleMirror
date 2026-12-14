# WhaleMirror

**Autonomous Solana Smart-Money Forensic & Policy-Guarded Copy-Execution AI Agent**

> Built from Dec 7, 2026 for the **Superteam x CoinGecko "Long Tail: AI Agents with CoinGecko Data"** hackathon.

WhaleMirror autonomously investigates any Solana whale or smart-money wallet using live Solana JSON-RPC and CoinGecko Onchain API data, audits underlying long-tail token pools for liquidity and rug risk, computes a deterministic 0–100 Trust Score, and generates a policy-guarded copy-execution plan (Jupiter Swap + Solana Actions/Blinks).

**Live app:** https://whale-mirror-rose.vercel.app · **Demo video:** https://youtu.be/btM2GjyTkEE

The agent runs a 4-step trace: (1) wallet & holdings discovery via Solana RPC + CoinGecko pricing, (2) long-tail pool & Rug-Shield audit, (3) deterministic smart-money vs. exit-liquidity scoring, and (4) a policy-guarded mirror plan. A token is only approved for mirroring if the target wallet holds a meaningful position (≥ $10, not dust), its pool reserve clears the user's minimum-liquidity guardrail, and it is not under heavy 24h sell pressure (< 35% buys across > 20 trades). Every number is traceable in the expandable **CoinGecko Data Receipts** drawer, which lists each endpoint, HTTP status, latency, timestamp, and the raw JSON response.

---

## Autonomous Watch Mode

WhaleMirror does not need a human clicking "run" for every check:

- **In the app:** click **Start autonomous watch** and the agent re-investigates the selected whale on its own every 30/60/120 seconds (your choice), re-applying the same guardrails to fresh CoinGecko data each cycle. A timestamped **decision log** records every cycle — Trust Score, verdict, approved/blocked tokens, and what changed since the previous cycle (score delta, verdict change, newly approved/blocked tokens) — and persists across reloads. A banner alerts you if the verdict changes. Failed cycles back off automatically and the watch stops after 3 consecutive failures, so it never hammers the API. Honest scope: the in-browser watch runs autonomously while it is on in the tab.
- **Headless / scheduler-driven:** one full agent cycle is exposed as a server endpoint, so any external scheduler (cron, GitHub Actions, a worker) can run the agent without a browser:

  ```bash
  curl "https://whale-mirror-rose.vercel.app/api/agent/run?wallet=9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM"
  ```

  It returns the decision (Trust Score, verdict, approved/blocked candidates with reasons), the executive brief, agent steps, and a receipts summary (endpoint, HTTP status, latency, timestamp for every CoinGecko/RPC call). Optional policy params: `maxPositionUsd`, `maxSlippageBps`, `minPoolLiquidityUsd`. Compare `trustScore`/`verdict` between scheduled cycles to detect changes.

**Judge test (30 seconds):** open the live app, click **Start autonomous watch** (30s interval), and watch two decision-log entries appear on their own; then open the Data Receipts drawer to audit the numbers behind them.

---

## How CoinGecko API is Used

All CoinGecko API calls run strictly server-side inside Next.js Route Handlers (`src/app/api/**`) via `src/lib/coingecko.ts`, with full **CoinGecko Data Receipts** exposed in the UI for zero-hallucination auditability:

- **Long-Tail Pool Discovery (`/api/discover`):** Queries `/onchain/pools/megafilter?networks=solana&sort=h24_volume_usd_desc&page=1` (with automatic fallback to `/onchain/networks/solana/trending_pools` on public tier).
- **Live Token Pricing (`/api/investigate`):** Queries `/onchain/simple/networks/solana/token_price/{addresses}` to value SPL token holdings in USD.
- **Pool & Rug-Shield Audit (`/api/investigate`):** Queries `/onchain/networks/solana/tokens/{address}/pools` to inspect pool reserve USD, 24h volume, and 24h buy/sell transaction pressure.

[Data powered by CoinGecko API](https://www.coingecko.com/en/api)

---

## How Solana is Used

- **Live Solana JSON-RPC (`@solana/web3.js`):** Fetches real-time SOL balance (`getBalance`), SPL token holdings (`getParsedTokenAccountsByOwner`), and recent transaction cadence (`getSignaturesForAddress`).
- **Solana Wallet Connect:** Connects directly to Phantom / Solflare (`window.solana`) with Mainnet-Beta / Devnet cluster selection.
- **Policy-Guarded Jupiter Swap:** Generates guarded swap links (`https://jup.ag/swap/SOL-{mint}`) only for tokens that pass the user's minimum pool liquidity, max position size, and max slippage guardrails.
- **Solana Actions / Blinks (`/api/actions/mirror` + `public/actions.json`):** Compliant `GET` + `POST` Solana Action endpoint that builds an unsigned Solana Memo transaction recording the verified CoinGecko-backed mirror decision on-chain.

---

## Setup & Local Development

1. Clone the repository and install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and optionally add your server-side keys:
   ```bash
   cp .env.example .env.local
   ```
   - `COINGECKO_API_KEY`: Optional CoinGecko Pro or Demo API key (falls back to live public endpoints if unset).
   - `COINGECKO_API_TIER`: `pro` | `demo` | `public`
   - `SOLANA_RPC_URL`: Solana JSON-RPC endpoint (defaults to `https://api.mainnet-beta.solana.com`).
   - `GEMINI_API_KEY` / `OPENAI_API_KEY`: Optional LLM key for executive brief synthesis.
3. Run the development server:
   ```bash
   npm run dev
   ```

---

## Screenshots

### Main forensic terminal & live CoinGecko long-tail pools
![WhaleMirror dashboard](docs/screenshots/dashboard.svg)

### Autonomous 4-step forensic trace & Trust Score verdict
![WhaleMirror agent trace and verdict](docs/screenshots/verdict-mirror.svg)

### CoinGecko Data Receipts audit trail
![CoinGecko Data Receipts drawer](docs/screenshots/data-receipts.svg)
