
export type BusinessEvidenceType =
  | "official_merchant_announcement"
  | "verifiable_business_directory"
  | "documented_integration";

export type BusinessEvidenceReviewStatus =
  | "candidate"
  | "independently_reviewed";

export type BusinessAdoptionEvidence = {
  businessName: string;
  evidenceType: BusinessEvidenceType;
  reviewStatus: BusinessEvidenceReviewStatus;
  sourceName: string;
  sourceUrl: string;
  publishedAt: string | null;
  description: string;
};

export type BusinessAdoptionResult = {
  status: "unverified";
  claimType: "business_adoption";
  claimedCount: number | null;
  candidateEvidenceCount: number;
  independentlyReviewedCount: number;
  evidenceCount: number;
  distinctBusinessCount: number;
  candidateEvidence: BusinessAdoptionEvidence[];
  evidence: BusinessAdoptionEvidence[];
  reason: string;
  limitations: string[];
};

const BUSINESS_ADOPTION_PATTERNS = [
  /trusted by .*business/i,
  /trusted by .*merchant/i,
  /trusted by .*company/i,
  /trusted by .*companies/i,
  /trusted by .*millions?/i,
  /\b\d[\d,.]*\+?\s+business(?:es)?\b/i,
  /\b\d[\d,.]*\+?\s+merchants?\b/i,
  /businesses onboarded/i,
  /onboarded businesses/i,
  /merchant adoption/i,
  /merchant integrations/i,
  /business adoption/i,
  /business integrations/i,
  /businesses using/i,
  /companies onboarded/i,
  /companies using/i,
];

const COUNT_PATTERN =
  /\b(\d[\d,.]*)\s*\+?\s*(business(?:es)?|merchants?|companies)\b/i;

const VALID_EVIDENCE_TYPES: BusinessEvidenceType[] = [
  "official_merchant_announcement",
  "verifiable_business_directory",
  "documented_integration",
];

function matchesBusinessAdoptionClaim(
  claim: string
): boolean {
  return BUSINESS_ADOPTION_PATTERNS.some((pattern) =>
    pattern.test(claim)
  );
}

function extractClaimedBusinessCount(
  claim: string
): number | null {
  const match = claim.match(COUNT_PATTERN);

  if (!match) {
    return null;
  }

  const count = Number(match[1].replace(/,/g, ""));

  if (!Number.isSafeInteger(count) || count < 0) {
    return null;
  }

  return count;
}

function isValidEvidenceUrl(value: string): boolean {
  try {
    const url = new URL(value);

    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

function normalizeBusinessName(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^a-z0-9]/g, "");
}

function normalizeSourceUrl(value: string): string {
  const url = new URL(value);

  url.hash = "";

  return `${url.hostname.toLowerCase()}${url.pathname.replace(/\/+$/, "")}${url.search}`;
}

function isValidEvidence(
  item: unknown
): item is BusinessAdoptionEvidence {
  if (!item || typeof item !== "object") {
    return false;
  }

  const evidence = item as Record<string, unknown>;

  return (
    typeof evidence.businessName === "string" &&
    evidence.businessName.trim().length > 0 &&
    typeof evidence.sourceName === "string" &&
    evidence.sourceName.trim().length > 0 &&
    typeof evidence.description === "string" &&
    evidence.description.trim().length > 0 &&
    typeof evidence.sourceUrl === "string" &&
    isValidEvidenceUrl(evidence.sourceUrl) &&
    typeof evidence.evidenceType === "string" &&
    VALID_EVIDENCE_TYPES.includes(
      evidence.evidenceType as BusinessEvidenceType
    )
  );
}

function deduplicateEvidence(
  evidence: BusinessAdoptionEvidence[]
): BusinessAdoptionEvidence[] {
  const seen = new Set<string>();

  return evidence.filter((item) => {
    const businessKey = normalizeBusinessName(
      item.businessName
    );

    if (!businessKey) {
      return false;
    }

    let sourceKey: string;

    try {
      sourceKey = normalizeSourceUrl(item.sourceUrl);
    } catch {
      return false;
    }

    const key = [
      businessKey,
      item.evidenceType,
      sourceKey,
    ].join("|");

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function countDistinctBusinesses(
  evidence: BusinessAdoptionEvidence[]
): number {
  const businessNames = new Set(
    evidence
      .map((item) =>
        normalizeBusinessName(item.businessName)
      )
      .filter(Boolean)
  );

  return businessNames.size;
}

export function verifyBusinessAdoptionClaim(
  claim: string,
  suppliedEvidence: BusinessAdoptionEvidence[] = []
): BusinessAdoptionResult | null {
  if (
    typeof claim !== "string" ||
    !matchesBusinessAdoptionClaim(claim)
  ) {
    return null;
  }

  const validEvidence = Array.isArray(suppliedEvidence)
    ? suppliedEvidence.filter(isValidEvidence)
    : [];

  const candidateEvidence = deduplicateEvidence(
    validEvidence.map((item) => ({
      ...item,
      reviewStatus: "candidate" as const,
    }))
  );

  const candidateEvidenceCount =
    candidateEvidence.length;

  const distinctBusinessCount =
    countDistinctBusinesses(candidateEvidence);

  const independentlyReviewedCount = 0;

  const limitations = [
    "Promotional business counts are not independent evidence.",
    "All supplied evidence remains candidate evidence until reviewed through a trusted server-side process.",
    "A documented integration does not automatically prove active usage.",
    "An announcement does not establish current transaction activity.",
    "Multiple sources for one business are retained as separate evidence records.",
    "Distinct business counts are calculated using normalized business names.",
    "A complete adoption count requires a defined population, time period, and reproducible methodology.",
    "Client-supplied review status is never accepted as independent verification.",
    "No independently reviewed business adoption evidence is currently available.",
  ];

  if (candidateEvidenceCount === 0) {
    limitations.push(
      "No candidate business adoption evidence is currently available."
    );
  }

  return {
    status: "unverified",
    claimType: "business_adoption",
    claimedCount: extractClaimedBusinessCount(claim),
    candidateEvidenceCount,
    independentlyReviewedCount,
    evidenceCount: 0,
    distinctBusinessCount,
    candidateEvidence,
    evidence: [],
    reason:
      "Business adoption cannot be confirmed from promotional claims alone. Independent business identity validation, source review, and a reproducible counting methodology are required.",
    limitations,
  };
}
