
"use client";

import { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileSearch,
  Loader2,
  ShieldCheck,
  XCircle,
  Database,
  Clock3,
  Info,
  ChartNoAxesCombined,
  Landmark,
} from "lucide-react";

type VerificationStatus =
  | "confirmed"
  | "unverified"
  | "misleading";

type Evidence = {
  provider: string;
  metric: string;
  value: number;
  unit: string;
  source: string;
  fetchedAt: string;
};

type Claim = {
  claim: string;
  status: VerificationStatus;
  explanation: string;
  sourceUrls: string[];
  verification: {
    status: VerificationStatus;
    reason: string;
    evidence: Evidence[];
  };
};

type Analysis = {
  summary: string;
  claims: Claim[];
  risks: string[];
  confidence: "low" | "medium" | "high";
  limitations: string[];
};

type ResearchSource = {
  url: string;
  title: string;
  contentType: string;
  fetchedAt: string;
  sourceType: string;
};

type FailedSource = {
  url: string;
  error: string;
};

type IndependentMetrics = {
  network: string;
  metric: string;
  tvlUsd: number;
  provider: string;
  source: string;
  fetchedAt: string;
} | null;

type IndependentDexVolume = {
  network: string;
  provider: string;
  volume24hUsd: number;
  volume7dUsd: number;
  volume30dUsd: number;
  volume1yUsd: number;
  volumeAllTimeUsd: number;
  protocolCount: number;
  source: string;
  fetchedAt: string;
} | null;

type IndependentLendingMetric = {
  network: string;
  provider: string;
  protocolCount: number;
  aggregateProtocolTvlUsd: number;
  source: string;
  fetchedAt: string;
  methodologyNote: string;
} | null;

type ResearchResponse = {
  success: boolean;
  analysis: Analysis;
  sources: ResearchSource[];
  failedSources: FailedSource[];
  independentMetrics: IndependentMetrics;
  independentDexVolume: IndependentDexVolume;
  independentLendingMetric: IndependentLendingMetric;
  metadata: {
    model: string;
    sourceCount: number;
    fetchedSourceCount: number;
    sourceContentFetched: boolean;
    independentMetricAvailable: boolean;
    independentDexVolumeAvailable: boolean;
    independentLendingMetricAvailable: boolean;
    independentlyVerified: boolean;
    generatedAt: string;
  };
};

function formatUsd(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatCompactUsd(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(value);
}

function formatEvidenceValue(evidence: Evidence) {
  if (evidence.unit.toUpperCase() === "USD") {
    return formatUsd(evidence.value);
  }

  return `${new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 4,
  }).format(evidence.value)} ${evidence.unit}`;
}

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function StatusBadge({
  status,
}: {
  status: VerificationStatus;
}) {
  const styles = {
    confirmed:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
    unverified:
      "border-amber-500/30 bg-amber-500/10 text-amber-400",
    misleading:
      "border-red-500/30 bg-red-500/10 text-red-400",
  };

  const labels = {
    confirmed: "Confirmed",
    unverified: "Unverified",
    misleading: "Misleading",
  };

  const icons = {
    confirmed: CheckCircle2,
    unverified: AlertCircle,
    misleading: XCircle,
  };

  const Icon = icons[status];

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${styles[status]}`}
    >
      <Icon className="h-3.5 w-3.5" />
      {labels[status]}
    </span>
  );
}

function EvidenceCard({
  evidence,
}: {
  evidence: Evidence;
}) {
  return (
    <div className="rounded-xl border border-blue-500/15 bg-blue-500/[0.04] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-blue-300">
          <Database className="h-3.5 w-3.5" />
          {evidence.provider}
        </div>

        <span className="text-xs text-zinc-500">
          Independent observation
        </span>
      </div>

      <p className="mt-3 text-sm font-medium text-white">
        {evidence.metric}
      </p>

      <p className="mt-1 text-2xl font-semibold text-white">
        {formatEvidenceValue(evidence)}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
        <Clock3 className="h-3.5 w-3.5" />
        Retrieved {formatDate(evidence.fetchedAt)}
      </div>

      <a
        href={evidence.source}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300"
      >
        Open independent evidence
        <ExternalLink className="h-3 w-3" />
      </a>
    </div>
  );
}

function DexMetricCard({
  label,
  value,
}: {
  label: string;
  value: number;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/20 p-3">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-2 break-all text-lg font-semibold text-white">
        {formatCompactUsd(value)}
      </p>
      <p className="mt-1 text-xs text-zinc-500">
        {formatUsd(value)}
      </p>
    </div>
  );
}

function DexVolumePanel({
  data,
}: {
  data: NonNullable<IndependentDexVolume>;
}) {
  return (
    <div className="rounded-xl border border-blue-500/20 bg-blue-500/[0.04] p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ChartNoAxesCombined className="h-5 w-5 text-blue-400" />
            <h4 className="text-sm font-semibold text-white">
              Independent DEX Volume
            </h4>
          </div>

          <p className="mt-2 text-xs text-zinc-400">
            {data.network} Mainnet · {data.provider}
          </p>
        </div>

        <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1 text-xs text-amber-300">
          Analytics observation
        </span>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <DexMetricCard
          label="24-hour volume"
          value={data.volume24hUsd}
        />

        <DexMetricCard
          label="7-day volume"
          value={data.volume7dUsd}
        />

        <DexMetricCard
          label="30-day volume"
          value={data.volume30dUsd}
        />

        <DexMetricCard
          label="1-year volume"
          value={data.volume1yUsd}
        />

        <DexMetricCard
          label="All-time volume"
          value={data.volumeAllTimeUsd}
        />

        <div className="rounded-xl border border-white/10 bg-black/20 p-3">
          <p className="text-xs text-zinc-500">
            Indexed protocols
          </p>
          <p className="mt-2 text-2xl font-semibold text-white">
            {data.protocolCount.toLocaleString("en-US")}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Protocols reported by the API
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-lg border border-amber-500/15 bg-amber-500/[0.04] p-3">
        <div className="flex items-start gap-2">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />

          <p className="text-xs leading-6 text-zinc-400">
            Volume periods are separate measurements. All-time volume
            must not be treated as equivalent to one-year volume.
            Differences in protocol coverage, dates and methodology
            prevent automatic confirmation of promotional claims.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <Clock3 className="h-3.5 w-3.5" />
          Retrieved {formatDate(data.fetchedAt)}
        </div>

        <a
          href={data.source}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300"
        >
          Open DeFiLlama DEX data
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}

function LendingPanel({
  data,
}: {
  data: NonNullable<IndependentLendingMetric>;
}) {
  return (
    <div className="rounded-xl border border-blue-500/20 bg-blue-500/[0.04] p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Landmark className="h-5 w-5 text-blue-400" />
            <h4 className="text-sm font-semibold text-white">
              Independent Lending Intelligence
            </h4>
          </div>

          <p className="mt-2 text-xs text-zinc-400">
            {data.network} Mainnet · {data.provider}
          </p>
        </div>

        <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1 text-xs text-amber-300">
          Aggregate protocol observation
        </span>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-black/20 p-4">
          <p className="text-xs text-zinc-500">
            Aggregate Lending Protocol TVL
          </p>

          <p className="mt-2 break-all text-2xl font-semibold text-white">
            {formatCompactUsd(data.aggregateProtocolTvlUsd)}
          </p>

          <p className="mt-1 text-xs text-zinc-500">
            {formatUsd(data.aggregateProtocolTvlUsd)}
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-black/20 p-4">
          <p className="text-xs text-zinc-500">
            Lending protocols indexed
          </p>

          <p className="mt-2 text-2xl font-semibold text-white">
            {data.protocolCount.toLocaleString("en-US")}
          </p>

          <p className="mt-1 text-xs text-zinc-500">
            Protocols categorized as lending
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-lg border border-amber-500/20 bg-amber-500/[0.05] p-3">
        <div className="flex items-start gap-2">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />

          <div>
            <p className="text-xs font-semibold text-amber-300">
              Important methodology limitation
            </p>

            <p className="mt-1 text-xs leading-6 text-zinc-400">
              {data.methodologyNote}
            </p>

            <p className="mt-2 text-xs leading-6 text-zinc-400">
              This observation cannot independently establish unique
              supplied deposits or verify a supplied-capital claim.
              Matching lending-market deposit data is required.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <Clock3 className="h-3.5 w-3.5" />
          Retrieved {formatDate(data.fetchedAt)}
        </div>

        <a
          href={data.source}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300"
        >
          Open DeFiLlama lending data
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}

function ClaimCard({
  claim,
  index,
}: {
  claim: Claim;
  index: number;
}) {
  const evidence = claim.verification.evidence ?? [];

  return (
    <article className="rounded-xl border border-white/10 bg-black/20 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-xs font-semibold text-zinc-400">
            {index + 1}
          </span>

          <div className="min-w-0">
            <h5 className="text-sm font-semibold leading-6 text-white">
              {claim.claim}
            </h5>

            <p className="mt-2 text-xs leading-6 text-zinc-400">
              {claim.explanation}
            </p>
          </div>
        </div>

        <StatusBadge status={claim.verification.status} />
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
          <div className="mb-3 flex items-center gap-2 text-xs font-medium text-zinc-300">
            <FileSearch className="h-4 w-4 text-zinc-400" />
            Original claim source
          </div>

          {claim.sourceUrls.length > 0 ? (
            <div className="space-y-2">
              {claim.sourceUrls.map((url) => (
                <a
                  key={url}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 break-all text-xs leading-5 text-blue-400 hover:text-blue-300"
                >
                  {url}
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              ))}
            </div>
          ) : (
            <p className="text-xs leading-5 text-amber-400">
              No original source URL was attributed to this claim.
            </p>
          )}
        </div>

        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
          <div className="mb-3 flex items-center gap-2 text-xs font-medium text-zinc-300">
            <ShieldCheck className="h-4 w-4 text-zinc-400" />
            Verification assessment
          </div>

          <p className="text-xs leading-6 text-zinc-400">
            {claim.verification.reason}
          </p>
        </div>
      </div>

      <div className="mt-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h6 className="text-xs font-semibold text-zinc-300">
            Independent evidence
          </h6>

          <span className="text-xs text-zinc-500">
            {evidence.length} observation{evidence.length === 1 ? "" : "s"}
          </span>
        </div>

        {evidence.length > 0 ? (
          <div className="space-y-3">
            {evidence.map((item, evidenceIndex) => (
              <EvidenceCard
                key={`${item.source}-${evidenceIndex}`}
                evidence={item}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-amber-500/15 bg-amber-500/[0.04] p-3">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />

              <div>
                <p className="text-xs font-medium text-amber-300">
                  No matching independent dataset available
                </p>

                <p className="mt-1 text-xs leading-5 text-zinc-400">
                  The available analytics data does not currently
                  provide a matching independent measurement for
                  this claim.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

export function ResearchAgent() {
  const [topic, setTopic] = useState(
    "Analyze Base ecosystem metrics. Compare promotional claims with independent data and identify unsupported statements."
  );

  const [sourceUrls, setSourceUrls] = useState(
    "https://www.base.org/"
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] =
    useState<ResearchResponse | null>(null);

  async function handleAnalyze() {
    if (!topic.trim()) {
      setError("Enter a research topic.");
      return;
    }

    const urls = sourceUrls
      .split(/\r?\n/)
      .map((url) => url.trim())
      .filter(Boolean);

    if (urls.length > 5) {
      setError("You can submit a maximum of five source URLs.");
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);

    try {
      const response = await fetch(
        "/api/research/analyze",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            topic: topic.trim(),
            sourceUrls: urls,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Research analysis failed."
        );
      }

      setResult(data as ResearchResponse);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to complete research analysis."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      id="research"
      className="rounded-2xl border border-blue-500/20 bg-gradient-to-b from-[#111b38] to-[#101116] p-5 md:p-6"
    >
      <div className="mb-6 flex items-center gap-3">
        <div className="rounded-xl bg-blue-500/15 p-3">
          <FileSearch className="h-5 w-5 text-blue-400" />
        </div>

        <div>
          <h2 className="text-lg font-semibold">
            AI Research Agent
          </h2>

          <p className="text-xs text-zinc-500">
            Evidence-first financial intelligence
          </p>
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <label
            htmlFor="research-topic"
            className="mb-2 block text-sm font-medium text-zinc-300"
          >
            Research topic
          </label>

          <textarea
            id="research-topic"
            value={topic}
            onChange={(event) =>
              setTopic(event.target.value)
            }
            rows={3}
            maxLength={2000}
            className="w-full rounded-xl border border-white/10 bg-[#0b0d14] p-3 text-sm text-white outline-none transition focus:border-blue-500"
            placeholder="What should the agent investigate?"
          />
        </div>

        <div>
          <label
            htmlFor="research-sources"
            className="mb-2 block text-sm font-medium text-zinc-300"
          >
            Original source URLs
          </label>

          <textarea
            id="research-sources"
            value={sourceUrls}
            onChange={(event) =>
              setSourceUrls(event.target.value)
            }
            rows={3}
            className="w-full rounded-xl border border-white/10 bg-[#0b0d14] p-3 text-sm text-white outline-none transition focus:border-blue-500"
            placeholder="Enter one HTTPS URL per line"
          />

          <p className="mt-2 text-xs text-zinc-500">
            Maximum five URLs. Only supported source hosts can be fetched.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAnalyze}
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1652f0] px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Analyzing sources...
            </>
          ) : (
            <>
              <ShieldCheck className="h-4 w-4" />
              Analyze Research
            </>
          )}
        </button>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </div>
        )}
      </div>

      {result && (
        <div className="mt-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-white">
              Research Results
            </h3>

            <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs text-amber-400">
              Independent verification incomplete
            </span>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/20 p-4">
            <div className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-500">
              AI Summary
            </div>

            <p className="text-sm leading-7 text-zinc-300">
              {result.analysis.summary}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-white/5 bg-white/[0.02] p-3">
                <p className="text-xs text-zinc-500">AI Model</p>
                <p className="mt-1 break-all text-xs font-medium text-white">
                  {result.metadata.model}
                </p>
              </div>

              <div className="rounded-lg border border-white/5 bg-white/[0.02] p-3">
                <p className="text-xs text-zinc-500">Confidence</p>
                <p className="mt-1 text-sm font-semibold capitalize text-white">
                  {result.analysis.confidence}
                </p>
              </div>

              <div className="rounded-lg border border-white/5 bg-white/[0.02] p-3">
                <p className="text-xs text-zinc-500">Sources fetched</p>
                <p className="mt-1 text-sm font-semibold text-white">
                  {result.metadata.fetchedSourceCount} / {result.metadata.sourceCount}
                </p>
              </div>

              <div className="rounded-lg border border-white/5 bg-white/[0.02] p-3">
                <p className="text-xs text-zinc-500">Claims analyzed</p>
                <p className="mt-1 text-sm font-semibold text-white">
                  {result.analysis.claims.length}
                </p>
              </div>
            </div>
          </div>

          {result.independentMetrics && (
            <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-blue-300">
                  Independent TVL Observation
                </h4>

                <span className="text-xs text-zinc-500">
                  {result.independentMetrics.provider}
                </span>
              </div>

              <div className="text-xs text-zinc-400">
                {result.independentMetrics.network}{" "}
                {result.independentMetrics.metric}
              </div>

              <div className="mt-1 text-2xl font-semibold text-white">
                {formatUsd(result.independentMetrics.tvlUsd)}
              </div>

              <p className="mt-2 text-xs text-zinc-500">
                Retrieved {formatDate(result.independentMetrics.fetchedAt)}
              </p>

              <a
                href={result.independentMetrics.source}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300"
              >
                Open independent TVL data
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}

          {!result.independentMetrics && (
            <div className="rounded-xl border border-amber-500/15 bg-amber-500/[0.04] p-4">
              <p className="text-sm font-medium text-amber-300">
                TVL data unavailable
              </p>
            </div>
          )}

          {result.independentDexVolume ? (
            <DexVolumePanel data={result.independentDexVolume} />
          ) : (
            <div className="rounded-xl border border-amber-500/15 bg-amber-500/[0.04] p-4">
              <p className="text-sm font-medium text-amber-300">
                DEX volume data unavailable
              </p>
              <p className="mt-1 text-xs leading-6 text-zinc-400">
                The independent DeFiLlama Base DEX volume API did not
                return usable data for this request.
              </p>
            </div>
          )}

          {result.independentLendingMetric ? (
            <LendingPanel data={result.independentLendingMetric} />
          ) : (
            <div className="rounded-xl border border-amber-500/15 bg-amber-500/[0.04] p-4">
              <p className="text-sm font-medium text-amber-300">
                Lending data unavailable
              </p>
              <p className="mt-1 text-xs leading-6 text-zinc-400">
                Independent Base lending protocol data could not
                be retrieved for this request.
              </p>
            </div>
          )}

          <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-semibold text-white">
                  Claim Verification & Evidence
                </h4>

                <p className="mt-1 text-xs text-zinc-500">
                  Original claims, independent observations and verification limitations.
                </p>
              </div>

              <span className="text-xs text-zinc-500">
                {result.analysis.claims.length} claims
              </span>
            </div>

            {result.analysis.claims.length > 0 ? (
              <div className="space-y-3">
                {result.analysis.claims.map((claim, index) => (
                  <ClaimCard
                    key={`${claim.claim}-${index}`}
                    claim={claim}
                    index={index}
                  />
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-white/10 bg-black/20 p-4 text-sm text-zinc-400">
                No claims were extracted from the supplied evidence.
              </div>
            )}
          </div>

          <div className="rounded-xl border border-red-500/15 bg-red-500/5 p-4">
            <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-red-300">
              <AlertTriangle className="h-4 w-4" />
              Risk Analysis
            </h4>

            {result.analysis.risks.length > 0 ? (
              <ul className="space-y-2">
                {result.analysis.risks.map((risk, index) => (
                  <li
                    key={index}
                    className="text-sm leading-6 text-zinc-400"
                  >
                    • {risk}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs leading-6 text-zinc-400">
                No specific financial risk was established with directly
                cited evidence in this analysis. This does not mean the
                assets or ecosystem are risk-free.
              </p>
            )}
          </div>

          <div className="rounded-xl border border-white/10 bg-black/20 p-4">
            <h4 className="mb-3 text-sm font-semibold text-zinc-300">
              Retrieved Sources
            </h4>

            <div className="space-y-3">
              {result.sources.map((source) => (
                <div
                  key={source.url}
                  className="flex flex-col gap-1"
                >
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 break-all text-sm text-blue-400 hover:text-blue-300"
                  >
                    {source.title}
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>

                  <span className="text-xs text-zinc-500">
                    {source.sourceType} · {formatDate(source.fetchedAt)}
                  </span>
                </div>
              ))}
            </div>

            {result.failedSources.length > 0 && (
              <div className="mt-4 border-t border-white/10 pt-4">
                <h5 className="mb-2 text-xs font-medium text-red-300">
                  Sources that could not be retrieved
                </h5>

                {result.failedSources.map((source) => (
                  <p
                    key={source.url}
                    className="mb-2 break-all text-xs text-zinc-500"
                  >
                    {source.url}: {source.error}
                  </p>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-amber-500/15 bg-amber-500/5 p-4">
            <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-amber-300">
              <Info className="h-4 w-4" />
              Research Limitations
            </h4>

            <ul className="space-y-2">
              {result.analysis.limitations.map(
                (limitation, index) => (
                  <li
                    key={index}
                    className="text-xs leading-6 text-zinc-400"
                  >
                    • {limitation}
                  </li>
                )
              )}
            </ul>
          </div>

          <p className="text-xs text-zinc-600">
            Analysis generated {formatDate(result.metadata.generatedAt)}.
            AI analysis and independent data observations do not
            automatically establish that a claim is true or false.
          </p>
        </div>
      )}
    </section>
  );
}
