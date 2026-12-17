
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAccount } from "wagmi";
import {
  Wallet,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  TrendingUp,
  ArrowDownRight,
  Layers,
  Activity,
  ShieldAlert,
  Database,
  Gauge,
  Clock,
  Timer,
  Server,
} from "lucide-react";

type JsonRecord = Record<string, unknown>;

type ProtocolStatus = "Complete" | "Partial" | "Unavailable";

type ProtocolPosition = {
  name: string;
  supplyUsd: number | null;
  borrowUsd: number | null;
  collateralUsd: number | null;
  positionCount: number | null;
  complete: boolean;
  status: ProtocolStatus;
  detail: string;
  latencyMs: number | null;
  checkedAt: string | null;
  lastSuccessfulAt: string | null;
  retryInfo: string;
  stale: boolean;
};

type PortfolioApiResult = {
  success?: boolean;
  dataComplete?: boolean;
  status?: string;
  error?: string;
  [key: string]: unknown;
};

const BASE_CHAIN_ID = 8453;
const STALE_AFTER_MS = 15 * 60 * 1000;

const API_ENDPOINTS = [
  { name: "Aave V3", endpoint: "/api/defi/aave" },
  { name: "Compound V3", endpoint: "/api/defi/compound" },
  { name: "Moonwell", endpoint: "/api/defi/moonwell" },
  { name: "Morpho", endpoint: "/api/defi/positions" },
] as const;

function asRecord(value: unknown): JsonRecord {
  if (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  ) {
    return value as JsonRecord;
  }

  return {};
}

function asArray(value: unknown): JsonRecord[] {
  if (!Array.isArray(value)) return [];
  return value.map(asRecord);
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);

    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function readNumber(
  record: JsonRecord,
  keys: string[]
): number | null {
  for (const key of keys) {
    const value = asNumber(record[key]);

    if (value !== null) return value;
  }

  return null;
}

function sumPositionValues(
  positions: JsonRecord[],
  keys: string[]
): number | null {
  if (positions.length === 0) return 0;

  const values = positions.map((position) =>
    readNumber(position, keys)
  );

  if (values.some((value) => value === null)) {
    return null;
  }

  return values.reduce<number>(
    (total, value) => total + (value ?? 0),
    0
  );
}

function formatUsd(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "Unavailable";
  }

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
}

function formatCount(value: number | null): string {
  return value === null ? "Unavailable" : String(value);
}

function formatLatency(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "Unavailable";
  }

  return `${Math.round(value)} ms`;
}

function formatDate(value: string | null): string {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString();
}

function isStale(lastSuccessfulAt: string | null): boolean {
  if (!lastSuccessfulAt) return false;

  const timestamp = new Date(lastSuccessfulAt).getTime();

  if (!Number.isFinite(timestamp)) return false;

  return Date.now() - timestamp > STALE_AFTER_MS;
}

function getComplete(data: JsonRecord): boolean {
  if (typeof data.dataComplete === "boolean") {
    return data.dataComplete;
  }

  const valuation = asRecord(data.valuation);

  return valuation.complete === true;
}

function getPositionCount(data: JsonRecord): number | null {
  const direct = asNumber(data.positionCount);

  if (direct !== null) return direct;

  if (
    Array.isArray(data.supplies) &&
    Array.isArray(data.borrows)
  ) {
    return (
      asArray(data.supplies).length +
      asArray(data.borrows).length
    );
  }

  if (Array.isArray(data.positions)) {
    return asArray(data.positions).length;
  }

  const supplyCount = asNumber(data.supplyCount);
  const borrowCount = asNumber(data.borrowCount);

  if (supplyCount !== null && borrowCount !== null) {
    return supplyCount + borrowCount;
  }

  return null;
}

function getRetryInfo(data: JsonRecord): string {
  const scan = asRecord(data.scan);
  const rpc = asRecord(data.rpc);
  const request = asRecord(data.request);

  const totalAttempts =
    readNumber(request, ["attempts"]) ??
    readNumber(data, ["attempts"]) ??
    readNumber(scan, ["attempts"]) ??
    readNumber(rpc, ["attempts"]);

  if (totalAttempts !== null && totalAttempts >= 1) {
    return `${Math.max(0, totalAttempts - 1)} retry attempts`;
  }

  const actualRetries =
    readNumber(data, ["retryAttempts", "retryCount"]) ??
    readNumber(scan, ["retryAttempts", "retryCount"]) ??
    readNumber(rpc, ["retryAttempts", "retryCount"]);

  if (actualRetries !== null) {
    return `${actualRetries} retry attempts`;
  }

  const retryEnabled =
    data.retryEnabled === true ||
    scan.retryEnabled === true ||
    rpc.retryEnabled === true ||
    request.retryEnabled === true;

  const maxRetries =
    readNumber(data, ["maxRetries"]) ??
    readNumber(scan, ["maxRetries"]) ??
    readNumber(rpc, ["maxRetries"]) ??
    readNumber(request, ["maxRetries"]);

  if (retryEnabled && maxRetries !== null) {
    return `Enabled · Up to ${maxRetries} retries`;
  }

  return "Not exposed by API";
}

function getMorphoResult(
  data: JsonRecord
): ProtocolPosition {
  const valuation = asRecord(data.valuation);

  const supplyUsd = asNumber(valuation.supplyUsd);
  const borrowUsd = asNumber(valuation.borrowUsd);
  const collateralUsd = asNumber(valuation.collateralUsd);

  const unavailableCount = asNumber(
    valuation.unavailablePositionCount
  );

  const hasMore = data.hasMore === true;

  const complete =
    valuation.complete === true &&
    supplyUsd !== null &&
    borrowUsd !== null &&
    collateralUsd !== null &&
    (unavailableCount === null || unavailableCount === 0) &&
    !hasMore;

  return {
    name: "Morpho",
    supplyUsd,
    borrowUsd,
    collateralUsd,
    positionCount: getPositionCount(data),
    complete,
    status: complete ? "Complete" : "Partial",
    detail: hasMore
      ? "Pagination limit reached. More positions may exist."
      : unavailableCount !== null && unavailableCount > 0
        ? `${unavailableCount} position valuations unavailable.`
        : complete
          ? "Morpho wallet positions successfully checked."
          : "Some valuation data is incomplete.",
    latencyMs: null,
    checkedAt: null,
    lastSuccessfulAt: null,
    retryInfo: getRetryInfo(data),
    stale: false,
  };
}

function getCompoundResult(
  data: JsonRecord,
  complete: boolean
): ProtocolPosition {
  const baseAsset = asRecord(data.baseAsset);
  const collaterals = asArray(data.collaterals);

  let collateralUsd = asNumber(data.collateralUsdTotal);

  if (collateralUsd === null && collaterals.length > 0) {
    collateralUsd = sumPositionValues(collaterals, [
      "collateralUsd",
      "valueUsd",
      "usdValue",
    ]);
  }

  if (
    collateralUsd === null &&
    collaterals.length === 0 &&
    complete &&
    asNumber(data.collateralCount) === 0
  ) {
    collateralUsd = 0;
  }

  const supplyUsd = asNumber(baseAsset.supplyUsd);
  const borrowUsd = asNumber(baseAsset.borrowUsd);

  const positionCount =
    asNumber(data.positionCount) ??
    (asNumber(data.supplyCount) ?? 0) +
      (asNumber(data.borrowCount) ?? 0) +
      (asNumber(data.collateralCount) ?? collaterals.length);

  const valid =
    complete &&
    supplyUsd !== null &&
    borrowUsd !== null &&
    collateralUsd !== null;

  return {
    name: "Compound V3",
    supplyUsd,
    borrowUsd,
    collateralUsd,
    positionCount,
    complete: valid,
    status: valid ? "Complete" : "Partial",
    detail: valid
      ? "Compound Comet on-chain reads completed."
      : "Some Compound balances or valuations are unavailable.",
    latencyMs: null,
    checkedAt: null,
    lastSuccessfulAt: null,
    retryInfo: getRetryInfo(data),
    stale: false,
  };
}

function getMoonwellResult(
  data: JsonRecord,
  complete: boolean
): ProtocolPosition {
  const valuation = asRecord(data.valuation);

  const supplyUsd = asNumber(valuation.supplyUsd);
  const borrowUsd = asNumber(valuation.borrowUsd);
  const positionCount = getPositionCount(data);

  const collateralUsd =
    complete && positionCount === 0 ? 0 : null;

  const valid =
    complete &&
    supplyUsd !== null &&
    borrowUsd !== null &&
    collateralUsd !== null;

  return {
    name: "Moonwell",
    supplyUsd,
    borrowUsd,
    collateralUsd,
    positionCount,
    complete: valid,
    status: valid ? "Complete" : "Partial",
    detail: valid
      ? `${String(
          data.successfulMarketCount ??
          data.checkedMarketCount ??
          0
        )} markets checked successfully.`
      : "Moonwell market data is incomplete.",
    latencyMs: null,
    checkedAt: null,
    lastSuccessfulAt: null,
    retryInfo: getRetryInfo(data),
    stale: false,
  };
}

function getAaveResult(
  data: JsonRecord,
  complete: boolean
): ProtocolPosition {
  const supplies = asArray(data.supplies);
  const borrows = asArray(data.borrows);

  const supplyKeys = [
    "balanceUsd",
    "amountUsd",
    "usdValue",
    "valueUsd",
    "supplyUsd",
  ];

  const borrowKeys = [
    "debtUsd",
    "amountUsd",
    "usdValue",
    "valueUsd",
    "borrowUsd",
  ];

  const supplyUsd = Array.isArray(data.supplies)
    ? sumPositionValues(supplies, supplyKeys)
    : null;

  const borrowUsd = Array.isArray(data.borrows)
    ? sumPositionValues(borrows, borrowKeys)
    : null;

  const positionCount = getPositionCount(data);

  const collateralUsd =
    complete && positionCount === 0 ? 0 : null;

  const valid =
    complete &&
    supplyUsd !== null &&
    borrowUsd !== null &&
    collateralUsd !== null;

  return {
    name: "Aave V3",
    supplyUsd,
    borrowUsd,
    collateralUsd,
    positionCount,
    complete: valid,
    status: valid ? "Complete" : "Partial",
    detail: valid
      ? "Aave V3 wallet data retrieved successfully."
      : "Aave balance fields are unavailable or incomplete.",
    latencyMs: null,
    checkedAt: null,
    lastSuccessfulAt: null,
    retryInfo: getRetryInfo(data),
    stale: false,
  };
}

function parseProtocolResult(
  name: string,
  data: PortfolioApiResult
): ProtocolPosition {
  const record = asRecord(data);

  if (data.success !== true) {
    throw new Error(
      data.error || `${name} API request failed.`
    );
  }

  const complete = getComplete(record);

  if (name === "Morpho") {
    return getMorphoResult(record);
  }

  if (name === "Compound V3") {
    return getCompoundResult(record, complete);
  }

  if (name === "Moonwell") {
    return getMoonwellResult(record, complete);
  }

  return getAaveResult(record, complete);
}

function Metric({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: string;
  detail: string;
  icon: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-black/20 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-zinc-500">{label}</p>
        <span className="text-blue-400">{icon}</span>
      </div>

      <p className="mt-3 break-words text-xl font-semibold text-white">
        {value}
      </p>

      <p className="mt-1 text-xs text-zinc-500">{detail}</p>
    </div>
  );
}

function StatusBadge({
  status,
}: {
  status: ProtocolStatus;
}) {
  const classes =
    status === "Complete"
      ? "border-emerald-500/20 bg-emerald-500/5 text-emerald-300"
      : status === "Partial"
        ? "border-amber-500/20 bg-amber-500/5 text-amber-300"
        : "border-red-500/20 bg-red-500/5 text-red-300";

  return (
    <span className={`rounded-md border px-2 py-1 text-[10px] ${classes}`}>
      {status}
    </span>
  );
}

function ProtocolMonitor({
  results,
}: {
  results: ProtocolPosition[];
}) {
  const completeCount = results.filter(
    (item) => item.status === "Complete"
  ).length;

  const partialCount = results.filter(
    (item) => item.status === "Partial"
  ).length;

  const unavailableCount = results.filter(
    (item) => item.status === "Unavailable"
  ).length;

  const staleCount = results.filter(
    (item) => item.stale
  ).length;

  const averageLatency = useMemo(() => {
    const values = results
      .map((item) => item.latencyMs)
      .filter((value): value is number => value !== null);

    if (values.length === 0) return null;

    return (
      values.reduce((total, value) => total + value, 0) /
      values.length
    );
  }, [results]);

  return (
    <div className="mt-7">
      <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2">
          <Server className="h-5 w-5 text-blue-400" />

          <div>
            <h3 className="font-semibold text-white">
              Protocol Data Quality & Monitoring
            </h3>

            <p className="mt-1 text-xs text-zinc-500">
              Live monitoring of the four existing wallet API requests.
            </p>
          </div>
        </div>

        <span className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-300">
          {results.length} monitored endpoints
        </span>
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Complete APIs"
          value={`${completeCount} / 4`}
          detail="Fully validated responses"
          icon={<ShieldCheck className="h-4 w-4" />}
        />

        <Metric
          label="Partial APIs"
          value={String(partialCount)}
          detail="Responses need review"
          icon={<AlertTriangle className="h-4 w-4" />}
        />

        <Metric
          label="Unavailable APIs"
          value={String(unavailableCount)}
          detail="Failed or unreachable"
          icon={<Database className="h-4 w-4" />}
        />

        <Metric
          label="Average Response"
          value={formatLatency(averageLatency)}
          detail="Across measured API requests"
          icon={<Timer className="h-4 w-4" />}
        />
      </div>

      {staleCount > 0 && (
        <div className="mb-4 rounded-xl border border-amber-500/20 bg-amber-500/[0.04] p-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-400" />

            <p className="text-xs font-medium text-amber-200">
              Stale data detected
            </p>
          </div>

          <p className="mt-1 text-xs leading-5 text-zinc-400">
            {staleCount} protocol(s) have a last successful response older
            than the 15-minute UI freshness threshold.
          </p>
        </div>
      )}

      <div className="space-y-3">
        {results.map((result) => (
          <div
            key={result.name}
            className="rounded-xl border border-white/[0.07] bg-black/20 p-4"
          >
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-semibold text-white">
                    {result.name}
                  </h4>

                  <StatusBadge status={result.status} />

                  {result.stale && (
                    <span className="rounded-md border border-amber-500/20 bg-amber-500/5 px-2 py-1 text-[10px] text-amber-300">
                      STALE
                    </span>
                  )}
                </div>

                <p className="mt-1 text-xs text-zinc-500">
                  {result.detail}
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Activity className="h-3.5 w-3.5 text-blue-400" />
                {formatLatency(result.latencyMs)}
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div>
                <p className="flex items-center gap-1 text-xs text-zinc-500">
                  <Clock className="h-3 w-3" />
                  Latest Check
                </p>

                <p className="mt-1 text-xs text-zinc-300">
                  {formatDate(result.checkedAt)}
                </p>
              </div>

              <div>
                <p className="flex items-center gap-1 text-xs text-zinc-500">
                  <ShieldCheck className="h-3 w-3" />
                  Last Successful Response
                </p>

                <p className="mt-1 text-xs text-zinc-300">
                  {formatDate(result.lastSuccessfulAt)}
                </p>
              </div>

              <div>
                <p className="text-xs text-zinc-500">
                  Retry Information
                </p>

                <p className="mt-1 text-xs text-zinc-300">
                  {result.retryInfo}
                </p>
              </div>

              <div>
                <p className="text-xs text-zinc-500">
                  Data Validation
                </p>

                <p
                  className={`mt-1 text-xs ${
                    result.status === "Complete"
                      ? "text-emerald-300"
                      : result.status === "Partial"
                        ? "text-amber-300"
                        : "text-red-300"
                  }`}
                >
                  {result.status === "Complete"
                    ? "All required fields available"
                    : result.status === "Partial"
                      ? "Some fields need review"
                      : "Latest API request failed"}
                </p>
              </div>
            </div>

            {result.status === "Unavailable" && result.lastSuccessfulAt && (
              <div className="mt-3 rounded-lg border border-amber-500/15 bg-amber-500/[0.03] p-3">
                <p className="text-xs leading-5 text-amber-200">
                  Last known successful values are retained for reference.
                  They are not included in current portfolio totals.
                </p>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="mt-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
        <p className="text-xs leading-5 text-zinc-500">
          Response latency is measured by the browser until API response
          headers arrive. JSON parsing time is not included. Last successful
          response records the latest successful API response, including
          partial responses. Retry attempts are displayed only when
          explicitly returned by the API. Retry configuration does not
          represent actual retry usage. Stale detection uses a 15-minute
          UI threshold and is not a provider SLA.
        </p>
      </div>
    </div>
  );
}

export function WalletPortfolio() {
  const { address, isConnected, chainId } = useAccount();

  const [results, setResults] = useState<ProtocolPosition[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const resultsRef = useRef<ProtocolPosition[]>([]);
  const walletAddressRef = useRef<string | null>(null);
  const requestIdRef = useRef(0);

  const loadPortfolio = useCallback(
    async (signal?: AbortSignal) => {
      const requestId = ++requestIdRef.current;

      if (!isConnected || !address || chainId !== BASE_CHAIN_ID) {
        walletAddressRef.current = null;
        resultsRef.current = [];

        setResults([]);
        setError(null);
        setLastUpdated(null);
        setLoading(false);

        return;
      }

      const normalizedAddress = address.toLowerCase();

      if (walletAddressRef.current !== normalizedAddress) {
        walletAddressRef.current = normalizedAddress;
        resultsRef.current = [];

        setResults([]);
        setError(null);
        setLastUpdated(null);
      }

      setLoading(true);
      setError(null);

      const previousResults = resultsRef.current;

      try {
        const responses = await Promise.all(
          API_ENDPOINTS.map(async (protocol) => {
            const previous = previousResults.find(
              (item) => item.name === protocol.name
            );

            const checkedAt = new Date().toISOString();
            const startedAt = performance.now();

            let latencyMs: number | null = null;

            try {
              const url =
                `${protocol.endpoint}?address=` +
                encodeURIComponent(address);

              const response = await fetch(url, {
                method: "GET",
                cache: "no-store",
                signal,
              });

              latencyMs = performance.now() - startedAt;

              const result =
                (await response.json()) as PortfolioApiResult;

              if (!response.ok || result.success !== true) {
                throw new Error(
                  result.error ||
                    `${protocol.name} API returned ${response.status}.`
                );
              }

              const parsed = parseProtocolResult(
                protocol.name,
                result
              );

              return {
                ...parsed,
                latencyMs,
                checkedAt,
                lastSuccessfulAt: checkedAt,
                stale: false,
              };
            } catch (err) {
              if (signal?.aborted) throw err;

              const errorMessage =
                err instanceof Error
                  ? err.message
                  : "Unable to retrieve protocol data.";

              const lastSuccessfulAt =
                previous?.lastSuccessfulAt ?? null;

              return {
                name: protocol.name,
                supplyUsd: previous?.supplyUsd ?? null,
                borrowUsd: previous?.borrowUsd ?? null,
                collateralUsd: previous?.collateralUsd ?? null,
                positionCount: previous?.positionCount ?? null,
                complete: false,
                status: "Unavailable" as const,
                detail: errorMessage,
                latencyMs:
                  latencyMs ?? performance.now() - startedAt,
                checkedAt,
                lastSuccessfulAt,
                retryInfo:
                  previous?.retryInfo ?? "Not exposed by API",
                stale: isStale(lastSuccessfulAt),
              };
            }
          })
        );

        if (
          signal?.aborted ||
          requestId !== requestIdRef.current ||
          walletAddressRef.current !== normalizedAddress
        ) {
          return;
        }

        resultsRef.current = responses;
        setResults(responses);
        setLastUpdated(new Date().toISOString());

        const failedCount = responses.filter(
          (item) => item.status === "Unavailable"
        ).length;

        const partialCount = responses.filter(
          (item) => item.status === "Partial"
        ).length;

        if (failedCount > 0) {
          setError(
            `${failedCount} protocol request(s) failed. Last known successful values are retained where available and excluded from current portfolio totals.`
          );
        } else if (partialCount > 0) {
          setError(
            `${partialCount} protocol response(s) are partial. Review data completeness before relying on aggregate values.`
          );
        }
      } catch (err) {
        if (
          !signal?.aborted &&
          requestId === requestIdRef.current
        ) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load wallet portfolio."
          );
        }
      } finally {
        if (
          !signal?.aborted &&
          requestId === requestIdRef.current
        ) {
          setLoading(false);
        }
      }
    },
    [address, chainId, isConnected]
  );

  useEffect(() => {
    const controller = new AbortController();

    void loadPortfolio(controller.signal);

    return () => {
      controller.abort();
    };
  }, [loadPortfolio]);

  const allComplete =
    results.length === API_ENDPOINTS.length &&
    results.every((result) => result.status === "Complete");

  const hasUnavailable = results.some(
    (result) => result.status === "Unavailable"
  );

  const hasPartial = results.some(
    (result) => result.status === "Partial"
  );

  const supplyAvailable =
    results.length === API_ENDPOINTS.length &&
    !hasUnavailable &&
    results.every((result) => result.supplyUsd !== null);

  const borrowAvailable =
    results.length === API_ENDPOINTS.length &&
    !hasUnavailable &&
    results.every((result) => result.borrowUsd !== null);

  const collateralAvailable =
    results.length === API_ENDPOINTS.length &&
    !hasUnavailable &&
    results.every((result) => result.collateralUsd !== null);

  const totalSupply = useMemo(
    () =>
      results.reduce(
        (total, result) => total + (result.supplyUsd ?? 0),
        0
      ),
    [results]
  );

  const totalBorrow = useMemo(
    () =>
      results.reduce(
        (total, result) => total + (result.borrowUsd ?? 0),
        0
      ),
    [results]
  );

  const totalCollateral = useMemo(
    () =>
      results.reduce(
        (total, result) => total + (result.collateralUsd ?? 0),
        0
      ),
    [results]
  );

  const displayedSupply = !supplyAvailable
    ? "Unavailable"
    : hasPartial
      ? `Partial: ${formatUsd(totalSupply)}`
      : formatUsd(totalSupply);

  const displayedBorrow = !borrowAvailable
    ? "Unavailable"
    : hasPartial
      ? `Partial: ${formatUsd(totalBorrow)}`
      : formatUsd(totalBorrow);

  const displayedCollateral = !collateralAvailable
    ? "Unavailable"
    : hasPartial
      ? `Partial: ${formatUsd(totalCollateral)}`
      : formatUsd(totalCollateral);

  const completeCount = results.filter(
    (item) => item.status === "Complete"
  ).length;

  const partialCount = results.filter(
    (item) => item.status === "Partial"
  ).length;

  const unavailableCount = results.filter(
    (item) => item.status === "Unavailable"
  ).length;

  const totalPositions =
    results.length === API_ENDPOINTS.length &&
    !hasUnavailable &&
    results.every((item) => item.positionCount !== null)
      ? results.reduce(
          (total, item) => total + (item.positionCount ?? 0),
          0
        )
      : null;

  const noActiveBorrowPositions =
    allComplete &&
    borrowAvailable &&
    totalBorrow === 0;

  const liquidationRiskLabel =
    noActiveBorrowPositions
      ? "Not Applicable"
      : "Unknown";

  const liquidationRiskDetail =
    noActiveBorrowPositions
      ? "No active borrow positions found across all four supported protocols."
      : "Verified health factors and liquidation thresholds are required to determine liquidation risk.";

  if (!isConnected) {
    return (
      <section className="rounded-2xl border border-white/[0.07] bg-[#101116] p-6">
        <div className="flex items-center gap-3">
          <Wallet className="h-5 w-5 text-blue-400" />

          <h2 className="text-lg font-semibold">
            Wallet Portfolio
          </h2>
        </div>

        <p className="mt-3 text-sm text-zinc-400">
          Connect your wallet to inspect your lending positions
          across Aave V3, Compound V3, Moonwell and Morpho.
        </p>
      </section>
    );
  }

  if (chainId !== BASE_CHAIN_ID) {
    return (
      <section className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.04] p-6">
        <div className="flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-400" />

          <h2 className="text-lg font-semibold">
            Base Mainnet Required
          </h2>
        </div>

        <p className="mt-3 text-sm text-zinc-400">
          Switch your connected wallet to Base Mainnet
          (Chain ID 8453) to inspect your positions.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-blue-500/15 bg-[#101116] p-5 sm:p-6">
      <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <Wallet className="h-5 w-5 text-blue-400" />

            <h2 className="text-lg font-semibold">
              Unified Wallet Portfolio
            </h2>
          </div>

          <p className="mt-2 break-all font-mono text-xs text-zinc-500">
            {address}
          </p>

          <p className="mt-1 text-xs text-zinc-500">
            Base Mainnet · Chain ID 8453
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadPortfolio()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm text-zinc-200 transition hover:bg-white/[0.08] disabled:opacity-50"
        >
          <RefreshCw
            className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
          />

          {loading ? "Refreshing..." : "Refresh portfolio"}
        </button>
      </div>

      {error && (
        <div className="mb-5 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />

            <span>{error}</span>
          </div>
        </div>
      )}

      {loading && results.length === 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {API_ENDPOINTS.map((protocol) => (
            <div
              key={protocol.name}
              className="h-28 animate-pulse rounded-xl bg-white/[0.04]"
            />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric
              label="Total Supply"
              value={displayedSupply}
              detail="Across supported protocols"
              icon={<TrendingUp className="h-4 w-4" />}
            />

            <Metric
              label="Total Borrow"
              value={displayedBorrow}
              detail="Across supported protocols"
              icon={<ArrowDownRight className="h-4 w-4" />}
            />

            <Metric
              label="Protocols Checked"
              value={`${completeCount} / 4`}
              detail="Complete protocol scans"
              icon={<ShieldCheck className="h-4 w-4" />}
            />

            <Metric
              label="Total Positions"
              value={formatCount(totalPositions)}
              detail="Reported by protocol APIs"
              icon={<Layers className="h-4 w-4" />}
            />
          </div>

          <ProtocolMonitor results={results} />

          <div className="mt-7">
            <div className="mb-4 flex items-center gap-2">
              <Activity className="h-5 w-5 text-blue-400" />

              <h3 className="font-semibold">
                Wallet Risk & Health Monitor
              </h3>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <div className="rounded-xl border border-white/[0.07] bg-black/20 p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-zinc-500">
                    Collateral Coverage
                  </p>

                  <ShieldCheck className="h-4 w-4 text-blue-400" />
                </div>

                <p className="mt-3 text-lg font-semibold text-white">
                  {displayedCollateral}
                </p>

                <p className="mt-1 text-xs text-zinc-500">
                  {collateralAvailable
                    ? hasPartial
                      ? "Partial collateral valuation across supported protocols."
                      : "Reported collateral values across all four protocols."
                    : "Complete collateral valuation is not available across all protocols."}
                </p>
              </div>

              <div
                className={`rounded-xl border p-4 ${
                  noActiveBorrowPositions
                    ? "border-emerald-500/15 bg-emerald-500/[0.03]"
                    : "border-amber-500/15 bg-amber-500/[0.03]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs text-zinc-500">
                    Liquidation Risk
                  </p>

                  <ShieldAlert
                    className={`h-4 w-4 ${
                      noActiveBorrowPositions
                        ? "text-emerald-400"
                        : "text-amber-400"
                    }`}
                  />
                </div>

                <p
                  className={`mt-3 text-lg font-semibold ${
                    noActiveBorrowPositions
                      ? "text-emerald-300"
                      : "text-amber-300"
                  }`}
                >
                  {liquidationRiskLabel}
                </p>

                <p className="mt-1 text-xs text-zinc-500">
                  {liquidationRiskDetail}
                </p>
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-black/20 p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-zinc-500">
                    Data Reliability
                  </p>

                  <Database className="h-4 w-4 text-blue-400" />
                </div>

                <p className="mt-3 text-lg font-semibold text-white">
                  {allComplete
                    ? "Complete"
                    : hasUnavailable
                      ? "Unavailable / Needs Review"
                      : "Needs Review"}
                </p>

                <p className="mt-1 text-xs text-zinc-500">
                  {completeCount} complete · {partialCount} partial ·{" "}
                  {unavailableCount} unavailable
                </p>
              </div>
            </div>

            <div className="mt-3 rounded-xl border border-amber-500/15 bg-amber-500/[0.03] p-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-400" />

                <p className="text-xs font-medium text-amber-200">
                  Risk calculation limitation
                </p>
              </div>

              <p className="mt-2 text-xs leading-5 text-zinc-400">
                Liquidation risk cannot be established from aggregate
                supply and borrow values alone. Protocol-specific
                health factors, collateral eligibility, liquidation
                thresholds and debt details must be verified before
                assigning a risk level. This monitor does not infer
                safety from incomplete data.
              </p>
            </div>
          </div>

          <div className="mt-7">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Gauge className="h-5 w-5 text-blue-400" />

                <h3 className="font-semibold">
                  Protocol Position Details
                </h3>
              </div>

              <span
                className={`rounded-lg border px-3 py-1.5 text-xs ${
                  allComplete
                    ? "border-emerald-500/20 bg-emerald-500/5 text-emerald-300"
                    : "border-amber-500/20 bg-amber-500/5 text-amber-300"
                }`}
              >
                {allComplete ? "All scans complete" : "Data needs review"}
              </span>
            </div>

            <div className="space-y-3">
              {results.map((result) => (
                <div
                  key={result.name}
                  className="rounded-xl border border-white/[0.07] bg-black/20 p-4"
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-semibold text-white">
                          {result.name}
                        </h4>

                        <StatusBadge status={result.status} />

                        {result.stale && (
                          <span className="rounded-md border border-amber-500/20 bg-amber-500/5 px-2 py-1 text-[10px] text-amber-300">
                            STALE
                          </span>
                        )}
                      </div>

                      <p className="mt-1 text-xs text-zinc-500">
                        {result.detail}
                      </p>
                    </div>

                    <p className="text-xs text-zinc-500">
                      Positions: {formatCount(result.positionCount)}
                    </p>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    <div>
                      <p className="text-xs text-zinc-500">
                        Supply
                      </p>

                      <p className="mt-1 text-sm font-semibold text-emerald-400">
                        {formatUsd(result.supplyUsd)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-zinc-500">
                        Borrow
                      </p>

                      <p className="mt-1 text-sm font-semibold text-amber-400">
                        {formatUsd(result.borrowUsd)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-zinc-500">
                        Collateral
                      </p>

                      <p className="mt-1 text-sm font-semibold text-zinc-200">
                        {formatUsd(result.collateralUsd)}
                      </p>
                    </div>
                  </div>

                  {result.status === "Unavailable" &&
                    result.lastSuccessfulAt && (
                      <p className="mt-3 text-xs text-amber-300">
                        Last successful response:{" "}
                        {formatDate(result.lastSuccessfulAt)}.
                        Displayed values are retained for reference only
                        and are excluded from current totals.
                      </p>
                    )}
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <div className="mt-5 rounded-xl border border-white/[0.07] bg-black/20 p-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-blue-400" />

          <p className="text-xs font-medium text-zinc-300">
            Data & Valuation Transparency
          </p>
        </div>

        <p className="mt-2 text-xs leading-5 text-zinc-500">
          Portfolio totals are unavailable when any protocol request
          fails. Partial totals are explicitly labelled when protocol
          scans return incomplete data. Last known successful values
          may remain visible in protocol details, but are never
          included in current totals. Collateral is displayed
          separately and is not added to supply totals. These figures
          do not represent a unified lending position or a verified
          cross-protocol net asset value.
        </p>

        <p className="mt-2 text-xs leading-5 text-zinc-500">
          Liquidation risk remains unknown whenever active borrowing
          exists without verified protocol-specific health factors
          and liquidation parameters. No active borrow positions
          across complete scans are reported as Not Applicable.
        </p>

        <p className="mt-2 text-xs leading-5 text-zinc-500">
          Stale data is identified using a 15-minute UI freshness
          threshold. This is a dashboard warning, not a provider SLA.
        </p>

        <p className="mt-2 text-xs leading-5 text-zinc-500">
          Response latency measures the time until API response
          headers arrive. JSON parsing time is excluded.
        </p>

        <p className="mt-2 text-xs leading-5 text-zinc-500">
          This dashboard performs read-only data retrieval. It does
          not request token approvals, wallet signatures, deposits,
          withdrawals or transactions.
        </p>

        {lastUpdated && (
          <p className="mt-3 text-xs text-zinc-600">
            Last updated: {new Date(lastUpdated).toLocaleString()}
          </p>
        )}
      </div>
    </section>
  );
}
