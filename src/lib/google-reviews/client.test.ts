import { describe, expect, it } from "vitest";
import {
  starRatingToInt,
  toReviewsLocationParent,
  toReviewsReviewName,
} from "@/lib/google-reviews/client";

describe("toReviewsLocationParent", () => {
  it("keeps locations/{id}", () => {
    expect(toReviewsLocationParent("locations/123")).toBe("locations/123");
  });
  it("strips accounts prefix", () => {
    expect(toReviewsLocationParent("accounts/999/locations/123")).toBe(
      "locations/123"
    );
  });
});

describe("toReviewsReviewName", () => {
  it("strips accounts prefix from review name", () => {
    expect(
      toReviewsReviewName("accounts/1/locations/2/reviews/abc")
    ).toBe("locations/2/reviews/abc");
  });
});

describe("starRatingToInt", () => {
  it("accepts integer ratings from Reviews API v1alpha", () => {
    expect(starRatingToInt(5)).toBe(5);
    expect(starRatingToInt(1)).toBe(1);
  });
  it("still accepts legacy enum strings", () => {
    expect(starRatingToInt("FIVE")).toBe(5);
    expect(starRatingToInt("TWO")).toBe(2);
  });
});
