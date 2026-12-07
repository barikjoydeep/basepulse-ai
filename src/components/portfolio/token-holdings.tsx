
"use client";

import { useEffect, useMemo, useState } from "react";
import { useAccount } from "wagmi";
import { base } from "wagmi/chains";
import {
  RefreshCw,
  Coins,
  ExternalLink,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  ShieldX,
  Wallet,
  TrendingUp,
  CircleHelp,
} from "lucide-react";

import { getTokenVerification } from "@/lib/blockchain/tokens/token-verification";

type TokenBalance = {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  rawBalance: string;
  formattedBalance: string;
  logo: string | null;
  priceUsd: number | null;
  valueUsd: number | null;
  liquidityUsd: number | null;
  dexId: string | null;
  pairUrl: string | null;
};

type VerificationStatus =
  | "verified"
  | "unverified"
  | "suspicious-metadata"
  | "contract-mismatch";

type TokenHoldingsProps = {
  onValuationChange: (value: number | null) => void;
};

function formatUsd(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "—";
  }

  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: value < 1 ? 6 : 2,
  });
}

function formatBalance(value: string | null | undefined) {
  const numericValue = Number(value);

  if (!Number.isFinite(numericValue)) {
    return "0";
  }

  return numericValue.toLocaleString("en-US", {
    maximumFractionDigits: 6,
  });
}

async function fetchTokenBalances(
  walletAddress: string
): Promise<TokenBalance[]> {
  const response = await fetch(`/api/tokens/${walletAddress}`, {
    method: "GET",
    cache: "no-store",
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Unable to load token balances");
  }

  if (!Array.isArray(data.tokens)) {
    throw new Error("Invalid token balance response");
  }

  return data.tokens as TokenBalance[];
}

function VerificationBadge({
  status,
}: {
  status: VerificationStatus;
}) {
  if (status === "verified") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-400">
        <ShieldCheck className="h-3 w-3" />
        Verified
      </span>
    );
  }

  if (status === "contract-mismatch") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-red-500/10 px-2 py-0.5 text-[10px] font-medium text-red-400">
        <ShieldX className="h-3 w-3" />
        Contract Mismatch
      </span>
    );
  }

  if (status === "suspicious-metadata") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-400">
        <ShieldAlert className="h-3 w-3" />
        Suspicious Metadata
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-zinc-500/10 px-2 py-0.5 text-[10px] font-medium text-zinc-400">
      <ShieldQuestion className="h-3 w-3" />
      Unverified
    </span>
  );
}

export default function TokenHoldings({
  onValuationChange,
}: TokenHoldingsProps) {
  const { address, isConnected, chainId } = useAccount();

  const [tokens, setTokens] = useState<TokenBalance[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [showFlagged, setShowFlagged] = useState(false);

  async function refreshTokens(walletAddress: string) {
    setIsLoading(true);
    setError("");

    try {
      const balances = await fetchTokenBalances(walletAddress);
      setTokens(balances);
    } catch {
      setError("Unable to load token balances. Please try again.");
      setTokens([]);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    if (!isConnected || !address || chainId !== base.id) {
      setTokens([]);
      setError("");
      setIsLoading(false);
      return;
    }

    const walletAddress = address;
    let cancelled = false;

    async function loadTokens() {
      setIsLoading(true);
      setError("");

      try {
        const balances = await fetchTokenBalances(walletAddress);

        if (!cancelled) {
          setTokens(balances);
        }
      } catch {
        if (!cancelled) {
          setError("Unable to load token balances. Please try again.");
          setTokens([]);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadTokens();

    return () => {
      cancelled = true;
    };
  }, [address, isConnected, chainId]);

  const verificationResults = useMemo(
    () =>
      tokens.map((token) => ({
        token,
        verification: getTokenVerification(token),
      })),
    [tokens]
  );

  const verifiedCount = verificationResults.filter(
    (item) => item.verification.status === "verified"
  ).length;

  const unverifiedCount = verificationResults.filter(
    (item) => item.verification.status === "unverified"
  ).length;

  const suspiciousMetadataCount = verificationResults.filter(
    (item) => item.verification.status === "suspicious-metadata"
  ).length;

  const mismatchCount = verificationResults.filter(
    (item) => item.verification.status === "contract-mismatch"
  ).length;

  const flaggedCount = suspiciousMetadataCount + mismatchCount;

  const visibleTokens = useMemo(
    () =>
      showFlagged
        ? verificationResults
        : verificationResults.filter(
            (item) =>
              item.verification.status !== "suspicious-metadata" &&
              item.verification.status !== "contract-mismatch"
          ),
    [verificationResults, showFlagged]
  );

  const valuation = useMemo(() => {
    const pricedTokens = visibleTokens.filter(
      ({ token }) =>
        typeof token.priceUsd === "number" &&
        Number.isFinite(token.priceUsd) &&
        token.priceUsd >= 0 &&
        typeof token.valueUsd === "number" &&
        Number.isFinite(token.valueUsd) &&
        token.valueUsd >= 0
    );

    const totalValue = pricedTokens.reduce(
      (total, { token }) => total + (token.valueUsd as number),
      0
    );

    const unpricedCount = visibleTokens.length - pricedTokens.length;

    const coverage =
      visibleTokens.length > 0
        ? (pricedTokens.length / visibleTokens.length) * 100
        : 0;

    return {
      totalValue,
      pricedCount: pricedTokens.length,
      unpricedCount,
      coverage,
    };
  }, [visibleTokens]);

  useEffect(() => {
    if (
      !isConnected ||
      chainId !== base.id ||
      isLoading ||
      Boolean(error)
    ) {
      onValuationChange(null);
      return;
    }

    onValuationChange(valuation.totalValue);
  }, [
    isConnected,
    chainId,
    isLoading,
    error,
    valuation.totalValue,
    onValuationChange,
  ]);

  return (
    <section className="rounded-2xl border border-white/[0.07] bg-[#101116] p-6">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">
            Token Holdings
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            Your Base Mainnet ERC-20 assets
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (address) {
              void refreshTokens(address);
            }
          }}
          disabled={!address || chainId !== base.id || isLoading}
          className="rounded-lg border border-white/10 p-2 text-zinc-400 transition hover:bg-white/5 hover:text-white disabled:opacity-40"
          aria-label="Refresh token balances"
        >
          <RefreshCw
            className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
          />
        </button>
      </div>

      {!isConnected && (
        <div className="py-8 text-center text-sm text-zinc-500">
          Connect your wallet to view token holdings.
        </div>
      )}

      {isConnected && chainId !== base.id && (
        <div className="py-8 text-center text-sm text-amber-400">
          Switch to Base Mainnet to view token holdings.
        </div>
      )}

      {isConnected && chainId === base.id && isLoading && (
        <div className="py-8 text-center text-sm text-zinc-500">
          Loading token balances...
        </div>
      )}

      {isConnected && chainId === base.id && !isLoading && error && (
        <div className="py-8 text-center text-sm text-red-400">
          {error}
        </div>
      )}

      {isConnected &&
        chainId === base.id &&
        !isLoading &&
        !error && (
          <>
            <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-emerald-500/10 bg-emerald-500/[0.04] p-3">
                <p className="text-xs text-zinc-500">Verified</p>
                <p className="mt-1 text-xl font-semibold text-emerald-400">
                  {verifiedCount}
                </p>
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                <p className="text-xs text-zinc-500">Unverified</p>
                <p className="mt-1 text-xl font-semibold text-zinc-300">
                  {unverifiedCount}
                </p>
              </div>

              <div className="rounded-xl border border-amber-500/10 bg-amber-500/[0.04] p-3">
                <p className="text-xs text-zinc-500">
                  Suspicious Metadata
                </p>
                <p className="mt-1 text-xl font-semibold text-amber-400">
                  {suspiciousMetadataCount}
                </p>
              </div>

              <div className="rounded-xl border border-red-500/10 bg-red-500/[0.04] p-3">
                <p className="text-xs text-zinc-500">
                  Contract Mismatch
                </p>
                <p className="mt-1 text-xl font-semibold text-red-400">
                  {mismatchCount}
                </p>
              </div>
            </div>

            <div className="mb-5 rounded-xl border border-blue-500/20 bg-blue-500/[0.04] p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs font-medium text-blue-300">
                    <Wallet className="h-4 w-4" />
                    Estimated Token Value
                  </div>

                  <p className="mt-2 text-3xl font-semibold tracking-tight text-white tabular-nums">
                    {formatUsd(valuation.totalValue)}
                  </p>

                  <p className="mt-2 text-xs text-zinc-500">
                    Based only on available token price data
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <TrendingUp className="h-5 w-5 text-blue-400" />
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-lg bg-black/20 p-3">
                  <p className="text-xs text-zinc-500">Priced Tokens</p>
                  <p className="mt-1 text-lg font-semibold text-emerald-400">
                    {valuation.pricedCount}
                  </p>
                </div>

                <div className="rounded-lg bg-black/20 p-3">
                  <p className="text-xs text-zinc-500">Unpriced Tokens</p>
                  <p className="mt-1 text-lg font-semibold text-amber-400">
                    {valuation.unpricedCount}
                  </p>
                </div>

                <div className="col-span-2 rounded-lg bg-black/20 p-3 sm:col-span-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-zinc-500">
                      Price Coverage
                    </p>
                    <span className="text-xs font-medium text-zinc-300">
                      {valuation.coverage.toFixed(1)}%
                    </span>
                  </div>

                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-blue-500 transition-all"
                      style={{ width: `${valuation.coverage}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-start gap-2 text-[11px] leading-5 text-zinc-500">
                <CircleHelp className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <p>
                  This is a market estimate, not a verified portfolio
                  valuation. Tokens without reliable price data are
                  excluded. Flagged tokens are excluded unless shown.
                </p>
              </div>
            </div>

            <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
              <div>
                <p className="text-sm font-medium text-white">
                  Total token holdings
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  {tokens.length} tokens detected on Base Mainnet
                </p>
              </div>

              <span className="text-lg font-semibold tabular-nums text-white">
                {tokens.length}
              </span>
            </div>

            {flaggedCount > 0 && (
              <div className="mb-5 flex flex-col gap-3 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />

                  <div>
                    <p className="text-sm font-medium text-amber-300">
                      {flaggedCount} flagged tokens hidden
                    </p>
                    <p className="mt-1 text-xs leading-5 text-zinc-500">
                      Hidden tokens have suspicious metadata or a
                      contract mismatch. These labels are warnings,
                      not proof that a token is malicious.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowFlagged((current) => !current)}
                  className="shrink-0 text-left text-xs font-medium text-amber-300 hover:text-amber-200"
                >
                  {showFlagged ? "Hide flagged tokens" : "Show all tokens"}
                </button>
              </div>
            )}

            {visibleTokens.length === 0 && (
              <div className="flex flex-col items-center py-8 text-center">
                <Coins className="mb-3 h-8 w-8 text-zinc-600" />

                <p className="text-sm font-medium text-zinc-300">
                  No visible token holdings
                </p>

                <p className="mt-1 max-w-sm text-xs text-zinc-500">
                  No tokens passed the current display filter.
                </p>
              </div>
            )}

            {visibleTokens.length > 0 && (
              <div className="space-y-3">
                {visibleTokens.map(({ token, verification }) => (
                  <div
                    key={token.address}
                    className="flex flex-col gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {token.logo ? (
                        <img
                          src={token.logo}
                          alt=""
                          className="h-9 w-9 rounded-full bg-white/5"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-500/10">
                          <Coins className="h-4 w-4 text-blue-400" />
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-medium text-white">
                            {token.name}
                          </p>

                          <VerificationBadge status={verification.status} />
                        </div>

                        <p className="mt-1 truncate text-xs text-zinc-500">
                          {token.symbol}
                        </p>

                        {verification.reason && (
                          <p className="mt-1 max-w-md text-[11px] leading-5 text-amber-400/80">
                            {verification.reason}
                          </p>
                        )}

                        <a
                          href={`https://basescan.org/token/${token.address}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-[11px] text-blue-400 hover:text-blue-300"
                        >
                          View contract
                          <ExternalLink className="h-3 w-3" />
                        </a>

                        {verification.verifiedDetails && (
                          <p className="mt-1 text-[11px] text-emerald-400">
                            Official source matched
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 text-left sm:text-right">
                      <p className="text-sm font-semibold tabular-nums text-white">
                        {formatBalance(token.formattedBalance)}
                        <span className="ml-1 text-xs font-normal text-zinc-500">
                          {token.symbol}
                        </span>
                      </p>

                      {typeof token.priceUsd === "number" &&
                      Number.isFinite(token.priceUsd) &&
                      token.priceUsd >= 0 &&
                      typeof token.valueUsd === "number" &&
                      Number.isFinite(token.valueUsd) &&
                      token.valueUsd >= 0 ? (
                        <>
                          <p className="mt-1 text-sm font-medium tabular-nums text-emerald-400">
                            {formatUsd(token.valueUsd)}
                          </p>
                          <p className="mt-1 text-[11px] text-zinc-500">
                            {formatUsd(token.priceUsd)} per token
                          </p>
                        </>
                      ) : (
                        <p className="mt-1 text-xs text-zinc-500">
                          Price unavailable
                        </p>
                      )}

                      {typeof token.liquidityUsd === "number" &&
                        Number.isFinite(token.liquidityUsd) && (
                          <p className="mt-1 text-[10px] text-zinc-600">
                            Pool liquidity: {formatUsd(token.liquidityUsd)}
                          </p>
                        )}

                      {token.pairUrl && (
                        <a
                          href={token.pairUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-[11px] text-blue-400 hover:text-blue-300"
                        >
                          View market
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <p className="mt-4 text-[11px] leading-5 text-zinc-600">
              USD prices are market estimates from available Base DEX
              pairs. Market liquidity does not establish token
              authenticity. Verified status requires a manually
              reviewed contract address and official source.
              Suspicious metadata and contract mismatch are separate
              warning categories, not proof of malicious activity.
              Unverified tokens are not automatically treated as scams.
            </p>
          </>
        )}
    </section>
  );
}
