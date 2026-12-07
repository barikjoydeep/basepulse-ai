
import { describe, expect, it } from "vitest";

import {
  verifyBusinessAdoptionClaim,
  type BusinessAdoptionEvidence,
} from "@/lib/research/business-adoption";

const makeEvidence = (
  overrides: Partial<BusinessAdoptionEvidence> = {}
): BusinessAdoptionEvidence => ({
  businessName: "Example Merchant",
  evidenceType: "official_merchant_announcement",
  reviewStatus: "candidate",
  sourceName: "Base",
  sourceUrl: "https://base.org/merchant-announcement",
  publishedAt: "2026-12-01T10:00:00.000Z",
  description: "Official announcement describing the integration.",
  ...overrides,
});

describe("verifyBusinessAdoptionClaim", () => {
  it("recognizes business adoption claims", () => {
    const result = verifyBusinessAdoptionClaim(
      "Base is trusted by 100 businesses."
    );

    expect(result).not.toBeNull();
    expect(result?.claimType).toBe("business_adoption");
    expect(result?.claimedCount).toBe(100);
  });

  it("returns null for unrelated claims", () => {
    const result = verifyBusinessAdoptionClaim(
      "Base processed significant transaction volume."
    );

    expect(result).toBeNull();
  });

  it("retains multiple sources for the same business", () => {
    const result = verifyBusinessAdoptionClaim(
      "Base supports multiple business integrations.",
      [
        makeEvidence(),
        makeEvidence({
          evidenceType: "documented_integration",
          sourceName: "Coinbase",
          sourceUrl: "https://coinbase.com/business-integration",
        }),
      ]
    );

    expect(result?.candidateEvidenceCount).toBe(2);
    expect(result?.distinctBusinessCount).toBe(1);
  });

  it("removes duplicate evidence records", () => {
    const result = verifyBusinessAdoptionClaim(
      "Base supports business adoption.",
      [
        makeEvidence(),
        makeEvidence({
          sourceName: "Base Official",
          description: "Duplicate record.",
        }),
      ]
    );

    expect(result?.candidateEvidenceCount).toBe(1);
    expect(result?.distinctBusinessCount).toBe(1);
  });

  it("counts different businesses separately", () => {
    const result = verifyBusinessAdoptionClaim(
      "Base supports business integrations.",
      [
        makeEvidence(),
        makeEvidence({
          businessName: "Another Merchant",
          sourceUrl: "https://coinbase.com/another-merchant",
        }),
      ]
    );

    expect(result?.candidateEvidenceCount).toBe(2);
    expect(result?.distinctBusinessCount).toBe(2);
  });

  it("does not accept client-supplied reviewed status", () => {
    const result = verifyBusinessAdoptionClaim(
      "Base supports business integrations.",
      [
        makeEvidence({
          reviewStatus: "independently_reviewed",
        }),
      ]
    );

    expect(result?.independentlyReviewedCount).toBe(0);
    expect(result?.evidenceCount).toBe(0);
    expect(result?.status).toBe("unverified");
    expect(result?.candidateEvidence[0].reviewStatus).toBe(
      "candidate"
    );
  });

  it("rejects invalid source URLs", () => {
    const result = verifyBusinessAdoptionClaim(
      "Base supports business integrations.",
      [
        makeEvidence({
          sourceUrl: "http://base.org/merchant",
        }),
      ]
    );

    expect(result?.candidateEvidenceCount).toBe(0);
  });

  it("keeps adoption claims unverified without independent review", () => {
    const result = verifyBusinessAdoptionClaim(
      "Base is trusted by 500 merchants.",
      [makeEvidence()]
    );

    expect(result?.status).toBe("unverified");
    expect(result?.independentlyReviewedCount).toBe(0);
    expect(result?.evidence).toEqual([]);
  });

  it("returns zero evidence counts when no evidence is supplied", () => {
    const result = verifyBusinessAdoptionClaim(
      "Base supports business adoption."
    );

    expect(result?.candidateEvidenceCount).toBe(0);
    expect(result?.distinctBusinessCount).toBe(0);
    expect(result?.evidenceCount).toBe(0);
  });
});
