
import {
  verifyBusinessAdoptionClaim,
  type BusinessAdoptionResult,
  type BusinessAdoptionEvidence,
} from "@/lib/research/business-adoption";

import {
  collectBusinessEvidence,
  type BusinessEvidenceSource,
} from "@/lib/research/business-evidence-collector";

export type VerificationStatus =
  | "confirmed"
  | "unverified"
  | "misleading";

export type VerificationEvidence = {
  provider: string;
  metric: string;
  value: number;
  unit: string;
  source: string;
  fetchedAt: string;
};

export type VerificationResult = {
  status: VerificationStatus;
  reason: string;
  evidence: VerificationEvidence[];
  businessAdoption?: BusinessAdoptionResult;
};

export type IndependentMetric = {
  network: string;
  metric: string;
  tvlUsd: number;
  provider: string;
  source: string;
  fetchedAt: string;
};

export type IndependentDexMetric = {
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
};

export type IndependentLendingMetric = {
  network: string;
  provider: string;
  protocolCount: number;
  aggregateProtocolTvlUsd: number;
  source: string;
  fetchedAt: string;
  methodologyNote: string;
};

type DexPeriod = "24h" | "7d" | "30d" | "1y" | "allTime";

const SUPPLIED_CAPITAL_PATTERNS = [
  /supplied across/i,
  /supplied capital/i,
  /capital supplied/i,
  /total supplied/i,
  /supplied deposits/i,
  /supply volume/i,
];

const ASSET_CLAIM_PATTERNS = [
  /assets on base/i,
  /total assets/i,
  /assets worth/i,
];

const PAYMENT_CLAIM_PATTERNS = [
  /\bpayments?\b/i,
  /\bx402\b/i,
  /payment volume/i,
  /payment count/i,
  /payments processed/i,
];

const TRANSFER_CLAIM_PATTERNS = [
  /stablecoin transfers/i,
  /stablecoin transfer volume/i,
  /stablecoin transfer/i,
];

const TRADING_VOLUME_PATTERNS = [
  /trading volume/i,
  /volume traded/i,
  /dex volume/i,
  /trading activity/i,
];

const TVL_CLAIM_PATTERNS = [
  /\bTVL\b/i,
  /total value locked/i,
];

const LEADERSHIP_CLAIM_PATTERNS = [
  /leading blockchain/i,
  /number one blockchain/i,
  /largest blockchain/i,
  /most popular blockchain/i,
];

const SECURITY_CLAIM_PATTERNS = [
  /secured in layers/i,
  /security model/i,
  /secure blockchain/i,
];

function matchesAny(
  claim: string,
  patterns: RegExp[]
): boolean {
  return patterns.some((pattern) => pattern.test(claim));
}

function createUnverifiedResult(
  reason: string,
  evidence: VerificationEvidence[] = []
): VerificationResult {
  return {
    status: "unverified",
    reason,
    evidence,
  };
}

function createTvlEvidence(
  metric: IndependentMetric
): VerificationEvidence {
  return {
    provider: metric.provider,
    metric: metric.metric,
    value: metric.tvlUsd,
    unit: "USD",
    source: metric.source,
    fetchedAt: metric.fetchedAt,
  };
}

function detectDexPeriod(claim: string): DexPeriod | null {
  const normalized = claim.toLowerCase();

  if (
    /\ball[\s-]?time\b/.test(normalized) ||
    /\btotal historical\b/.test(normalized)
  ) {
    return "allTime";
  }

  if (
    /\b24[\s-]?(hour|hours|h)\b/.test(normalized) ||
    /\b24h\b/.test(normalized) ||
    /\bone[\s-]?day\b/.test(normalized) ||
    /\bdaily\b/.test(normalized)
  ) {
    return "24h";
  }

  if (
    /\b7[\s-]?(day|days|d)\b/.test(normalized) ||
    /\b7d\b/.test(normalized) ||
    /\bone[\s-]?week\b/.test(normalized) ||
    /\bweekly\b/.test(normalized)
  ) {
    return "7d";
  }

  if (
    /\b30[\s-]?(day|days|d)\b/.test(normalized) ||
    /\b30d\b/.test(normalized) ||
    /\bone[\s-]?month\b/.test(normalized) ||
    /\bmonthly\b/.test(normalized)
  ) {
    return "30d";
  }

  if (
    /\b1[\s-]?(year|years|y)\b/.test(normalized) ||
    /\b1y\b/.test(normalized) ||
    /\bone[\s-]?year\b/.test(normalized) ||
    /\byearly\b/.test(normalized)
  ) {
    return "1y";
  }

  return null;
}

function createDexEvidence(
  metric: IndependentDexMetric,
  period: DexPeriod
): VerificationEvidence {
  const values: Record<DexPeriod, number> = {
    "24h": metric.volume24hUsd,
    "7d": metric.volume7dUsd,
    "30d": metric.volume30dUsd,
    "1y": metric.volume1yUsd,
    allTime: metric.volumeAllTimeUsd,
  };

  const labels: Record<DexPeriod, string> = {
    "24h": "Base DEX Trading Volume (24h)",
    "7d": "Base DEX Trading Volume (7d)",
    "30d": "Base DEX Trading Volume (30d)",
    "1y": "Base DEX Trading Volume (1y)",
    allTime: "Base DEX Trading Volume (All-time)",
  };

  return {
    provider: metric.provider,
    metric: labels[period],
    value: values[period],
    unit: "USD",
    source: metric.source,
    fetchedAt: metric.fetchedAt,
  };
}

function createBusinessAdoptionResult(
  claim: string,
  suppliedEvidence: BusinessAdoptionEvidence[]
): BusinessAdoptionResult | null {
  return verifyBusinessAdoptionClaim(
    claim,
    suppliedEvidence
  );
}

export function verifyResearchClaim(
  claim: string,
  independentMetric: IndependentMetric | null,
  independentDexMetric: IndependentDexMetric | null = null,
  independentLendingMetric: IndependentLendingMetric | null = null,
  businessEvidenceSources: BusinessEvidenceSource[] = []
): VerificationResult {
  const normalizedClaim =
    typeof claim === "string" ? claim.trim() : "";

  if (!normalizedClaim) {
    return createUnverifiedResult(
      "Claim text is empty and cannot be evaluated."
    );
  }

  if (matchesAny(normalizedClaim, SUPPLIED_CAPITAL_PATTERNS)) {
    if (!independentLendingMetric) {
      return createUnverifiedResult(
        "No independent Base lending protocol observation is available. Matching supplied-deposit data is required."
      );
    }

    return createUnverifiedResult(
      `DeFiLlama reports aggregate lending protocol TVL across ${independentLendingMetric.protocolCount} Base protocols. This is not equivalent to unique supplied capital and may overlap due to composability. Matching supplied-deposit data is required.`
    );
  }

  if (matchesAny(normalizedClaim, ASSET_CLAIM_PATTERNS)) {
    return createUnverifiedResult(
      "Total assets and TVL are different metrics. An independent total-assets dataset with matching methodology and measurement date is required."
    );
  }

  if (matchesAny(normalizedClaim, PAYMENT_CLAIM_PATTERNS)) {
    return createUnverifiedResult(
      "An independently sourced payment dataset, matching time period, and a clear definition of payment are required."
    );
  }

  if (matchesAny(normalizedClaim, TRANSFER_CLAIM_PATTERNS)) {
    return createUnverifiedResult(
      "Stablecoin transfer volume requires an independent dataset, matching time window, and a clear distinction between gross transfers and adjusted volume."
    );
  }

  if (matchesAny(normalizedClaim, TRADING_VOLUME_PATTERNS)) {
    if (!independentDexMetric) {
      return createUnverifiedResult(
        "No independent Base DEX trading-volume observation is available."
      );
    }

    const period = detectDexPeriod(normalizedClaim);

    if (!period) {
      return createUnverifiedResult(
        "The trading-volume claim does not specify a measurement period. Independent DEX volume cannot be attached as matching evidence until the claim's timeframe is identified."
      );
    }

    return createUnverifiedResult(
      `An independent ${period} Base DEX volume observation is available. The claim remains unverified because protocol coverage, trading venues, measurement dates, and volume methodology have not been matched.`,
      [createDexEvidence(independentDexMetric, period)]
    );
  }

  if (matchesAny(normalizedClaim, TVL_CLAIM_PATTERNS)) {
    if (!independentMetric) {
      return createUnverifiedResult(
        "No independent Base TVL observation is available."
      );
    }

    return createUnverifiedResult(
      "An independent Base TVL snapshot is available. The promotional claim remains unverified because its measurement date, exact scope, and methodology have not been matched to the independent observation.",
      [createTvlEvidence(independentMetric)]
    );
  }

  const collectedEvidence = collectBusinessEvidence(
    businessEvidenceSources
  );

  const businessResult = createBusinessAdoptionResult(
    normalizedClaim,
    collectedEvidence.candidateEvidence
  );

  if (businessResult) {
    const collectionLimitations = [
      ...collectedEvidence.limitations,
      ...collectedEvidence.errors,
    ];

    const updatedBusinessResult: BusinessAdoptionResult = {
      ...businessResult,
      limitations: [
        ...new Set([
          ...businessResult.limitations,
          ...collectionLimitations,
        ]),
      ],
    };

    return {
      ...createUnverifiedResult(
        updatedBusinessResult.reason
      ),
      businessAdoption: updatedBusinessResult,
    };
  }

  if (matchesAny(normalizedClaim, LEADERSHIP_CLAIM_PATTERNS)) {
    return createUnverifiedResult(
      "Leadership requires comparable multi-chain rankings, defined metrics, and a matching measurement period."
    );
  }

  if (matchesAny(normalizedClaim, SECURITY_CLAIM_PATTERNS)) {
    return createUnverifiedResult(
      "Security claims require relevant technical documentation, audit scope, and independent security evidence."
    );
  }

  return createUnverifiedResult(
    "No claim-specific independent verification rule is available yet."
  );
}
