export type ReviewStatus =
  | "UNREPLIED"
  | "DRAFTING"
  | "REPLIED"
  | "SKIPPED"
  | "FAILED";

export type GoogleLocationDto = {
  id: string;
  locationName: string;
  title: string;
  address: string | null;
  placeId: string | null;
  isSelected: boolean;
};

export type ReviewDraftSet = {
  drafts: string[];
  generatedAt: string;
};

export type GoogleReviewDto = {
  id: string;
  reviewName: string;
  reviewerName: string | null;
  starRating: number;
  comment: string | null;
  reviewCreateTime: string | null;
  status: ReviewStatus;
  replyComment: string | null;
  replyUpdateTime: string | null;
  drafts: string[];
  selectedDraft: string | null;
  lastError: string | null;
  repliedVia: string | null;
  locationTitle: string;
};

export type ReviewsConnectionStatus = {
  configured: boolean;
  connected: boolean;
  mock: boolean;
  googleEmail: string | null;
  googleName: string | null;
  scopes: string | null;
  autoReplyEnabled: boolean;
  lastAutoReplyAt: string | null;
  selectedLocation: GoogleLocationDto | null;
  locations: GoogleLocationDto[];
  setupHints: string[];
  /** True when OAuth token exists but GBP returned 429/403 (often 0 QPM / no Basic API Access). */
  gbpAccessBlocked?: boolean;
  gbpAccessRequestUrl?: string;
  discoveryWarning?: string | null;
};

export type ReviewsListPayload = {
  locationName: string;
  locationTitle: string;
  mock: boolean;
  reviews: GoogleReviewDto[];
  unrepliedCount: number;
};
