
import { describe, expect, it } from "vitest";

import {
  collectBusinessEvidence,
  type BusinessEvidenceSource,
} from "@/lib/research/business-evidence-collector";

const makeEvidence = (
  overrides: Partial<BusinessEvidenceSource> = {}
): BusinessEvidenceSource => ({
  businessName: "Example Merchant",
  evidenceType: "official_merchant_announcement",
  sourceName: "Base",
  sourceUrl: "https://base.org/merchant-announcement",
  publishedAt: "2026-12-01T10:00:00.000Z",
  description: "Official announcement describing the integration.",
  ...overrides,
});

describe("collectBusinessEvidence", () => {
  it("accepts valid evidence from configured source hosts", () => {
    const result = collectBusinessEvidence([
      makeEvidence(),
    ]);

    expect(result.success).toBe(true);
    expect(result.candidateEvidenceCount).toBe(1);
    expect(result.rejectedEvidenceCount).toBe(0);
    expect(result.candidateEvidence[0].reviewStatus).toBe(
      "candidate"
    );
  });

  it("retains multiple distinct sources for the same business", () => {
    const result = collectBusinessEvidence([
      makeEvidence({
        sourceUrl: "https://base.org/merchant-announcement",
      }),
      makeEvidence({
        sourceName: "Coinbase",
        sourceUrl: "https://coinbase.com/business-integration",
        evidenceType: "documented_integration",
      }),
    ]);

    expect(result.candidateEvidenceCount).toBe(2);
    expect(
      result.candidateEvidence.map((item) => item.sourceUrl)
    ).toHaveLength(2);
  });

  it("removes duplicate records with the same business, type, and URL", () => {
    const result = collectBusinessEvidence([
      makeEvidence(),
      makeEvidence({
        sourceName: "Base Official",
        description: "Duplicate record.",
      }),
    ]);

    expect(result.candidateEvidenceCount).toBe(1);
  });

  it("rejects URLs from unconfigured hosts", () => {
    const result = collectBusinessEvidence([
      makeEvidence({
        sourceUrl: "https://example.com/merchant",
      }),
    ]);

    expect(result.candidateEvidenceCount).toBe(0);
    expect(result.rejectedEvidenceCount).toBe(1);
  });

  it("rejects non-HTTPS URLs", () => {
    const result = collectBusinessEvidence([
      makeEvidence({
        sourceUrl: "http://base.org/merchant",
      }),
    ]);

    expect(result.candidateEvidenceCount).toBe(0);
    expect(result.rejectedEvidenceCount).toBe(1);
  });

  it("rejects invalid publication dates", () => {
    const result = collectBusinessEvidence([
      makeEvidence({
        publishedAt: "not-a-date",
      }),
    ]);

    expect(result.candidateEvidenceCount).toBe(0);
    expect(result.rejectedEvidenceCount).toBe(1);
  });

  it("does not mark candidate evidence as independently reviewed", () => {
    const result = collectBusinessEvidence([
      makeEvidence(),
    ]);

    expect(
      result.candidateEvidence.every(
        (item) => item.reviewStatus === "candidate"
      )
    ).toBe(true);
  });

  it("returns an empty collection when no evidence is supplied", () => {
    const result = collectBusinessEvidence([]);

    expect(result.success).toBe(true);
    expect(result.candidateEvidenceCount).toBe(0);
    expect(result.rejectedEvidenceCount).toBe(0);
  });
});
