
import {
  type BusinessAdoptionEvidence,
  type BusinessEvidenceType,
} from "@/lib/research/business-adoption";

export type BusinessEvidenceSource = {
  businessName: string;
  evidenceType: BusinessEvidenceType;
  sourceName: string;
  sourceUrl: string;
  publishedAt: string | null;
  description: string;
};

export type BusinessEvidenceCollectionResult = {
  success: boolean;
  candidateEvidence: BusinessAdoptionEvidence[];
  candidateEvidenceCount: number;
  rejectedEvidenceCount: number;
  errors: string[];
  limitations: string[];
};

const ALLOWED_SOURCE_HOSTS = new Set([
  "base.org",
  "www.base.org",
  "coinbase.com",
  "www.coinbase.com",
]);

const VALID_EVIDENCE_TYPES: BusinessEvidenceType[] = [
  "official_merchant_announcement",
  "verifiable_business_directory",
  "documented_integration",
];

function isAllowedSourceUrl(value: string): boolean {
  try {
    const url = new URL(value);

    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      ALLOWED_SOURCE_HOSTS.has(url.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

function isValidPublishedAt(
  value: unknown
): value is string | null {
  if (value === null) {
    return true;
  }

  if (typeof value !== "string" || value.trim().length === 0) {
    return false;
  }

  return Number.isFinite(Date.parse(value));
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

function isValidSource(
  item: unknown
): item is BusinessEvidenceSource {
  if (!item || typeof item !== "object") {
    return false;
  }

  const source = item as Record<string, unknown>;

  return (
    typeof source.businessName === "string" &&
    source.businessName.trim().length > 0 &&
    typeof source.sourceName === "string" &&
    source.sourceName.trim().length > 0 &&
    typeof source.description === "string" &&
    source.description.trim().length > 0 &&
    typeof source.sourceUrl === "string" &&
    isAllowedSourceUrl(source.sourceUrl) &&
    typeof source.evidenceType === "string" &&
    VALID_EVIDENCE_TYPES.includes(
      source.evidenceType as BusinessEvidenceType
    ) &&
    isValidPublishedAt(source.publishedAt)
  );
}

function deduplicateSources(
  sources: BusinessEvidenceSource[]
): BusinessEvidenceSource[] {
  const seen = new Set<string>();

  return sources.filter((item) => {
    const businessKey = normalizeBusinessName(item.businessName);

    if (!businessKey) {
      return false;
    }

    let sourceUrlKey: string;

    try {
      sourceUrlKey = normalizeSourceUrl(item.sourceUrl);
    } catch {
      return false;
    }

    const key = [
      businessKey,
      item.evidenceType,
      sourceUrlKey,
    ].join("|");

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

export function collectBusinessEvidence(
  suppliedSources: BusinessEvidenceSource[],
  preRejectedCount = 0
): BusinessEvidenceCollectionResult {
  const errors: string[] = [];

  const safePreRejectedCount =
    Number.isInteger(preRejectedCount) && preRejectedCount > 0
      ? preRejectedCount
      : 0;

  if (!Array.isArray(suppliedSources)) {
    return {
      success: false,
      candidateEvidence: [],
      candidateEvidenceCount: 0,
      rejectedEvidenceCount: safePreRejectedCount,
      errors: ["Invalid business evidence source collection."],
      limitations: ["No business evidence was collected."],
    };
  }

  const validSources = suppliedSources.filter(isValidSource);

  const invalidSourceCount =
    suppliedSources.length - validSources.length;

  const rejectedEvidenceCount =
    safePreRejectedCount + invalidSourceCount;

  if (rejectedEvidenceCount > 0) {
    errors.push(
      `${rejectedEvidenceCount} evidence records were rejected during extraction or validation.`
    );
  }

  const distinctSources = deduplicateSources(validSources);

  const candidateEvidence: BusinessAdoptionEvidence[] =
    distinctSources.map((item) => ({
      businessName: item.businessName.trim(),
      evidenceType: item.evidenceType,
      reviewStatus: "candidate",
      sourceName: item.sourceName.trim(),
      sourceUrl: item.sourceUrl,
      publishedAt: item.publishedAt,
      description: item.description.trim(),
    }));

  return {
    success: true,
    candidateEvidence,
    candidateEvidenceCount: candidateEvidence.length,
    rejectedEvidenceCount,
    errors,
    limitations: [
      "This collector validates supplied evidence records; it does not crawl external websites.",
      "Only configured official source hosts are accepted.",
      "Multiple distinct sources for one business are retained.",
      "Duplicate records with the same business, evidence type, and source URL are removed.",
      "Candidate evidence has not been independently reviewed.",
      "A business announcement does not prove current active usage.",
      "A documented integration does not prove transaction volume.",
      "No business adoption claim is automatically confirmed.",
    ],
  };
}
