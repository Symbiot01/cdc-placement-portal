import {
  CompanyRole,
  CvNumber,
  formatCtcDisplay,
  splitGluedUrl,
} from "./erpParsers";
import type { RoleMatchRecommendation } from "./matcherApi";

/** Sort modes for the Applied roles section. */
export type AppliedSortMode =
  | "status"
  | "deadline"
  | "ctc_desc"
  | "company"
  | "cv"
  | "interview"
  | "notices";

export interface SmartApplyPlanItem {
  role: CompanyRole;
  recommendedCv: CvNumber | null;
  selectedCv: CvNumber;
  confidence: number;
  reason: string;
  included: boolean;
}

export interface TextUrlSegment {
  kind: "text" | "url";
  value: string;
}

function isValidCvNumber(cv: unknown): cv is CvNumber {
  return cv === 1 || cv === 2 || cv === 3;
}

/**
 * Builds the Smart Apply plan for selected roles, filtering strictly to open,
 * unapplied roles and attaching validated AI CV recommendations where present.
 */
export function buildSmartApplyPlan(
  selectedRoles: CompanyRole[],
  recommendations: Record<string, RoleMatchRecommendation>
): SmartApplyPlanItem[] {
  if (!Array.isArray(selectedRoles)) return [];
  const safeRecs =
    recommendations && typeof recommendations === "object" ? recommendations : {};

  return selectedRoles
    .filter((r) => Boolean(r && r.is_open && !r.applied))
    .map((role) => {
      const rec =
        role.key && Object.prototype.hasOwnProperty.call(safeRecs, role.key)
          ? safeRecs[role.key]
          : undefined;
      if (rec && isValidCvNumber(rec.cv)) {
        return {
          role,
          recommendedCv: rec.cv,
          selectedCv: rec.cv,
          confidence:
            typeof rec.confidence === "number" && Number.isFinite(rec.confidence)
              ? rec.confidence
              : 0,
          reason: typeof rec.reason === "string" ? rec.reason : "",
          included: true,
        };
      }
      return {
        role,
        recommendedCv: null,
        selectedCv: 1,
        confidence: 0,
        reason: "",
        included: true,
      };
    });
}

/**
 * Returns true if the role's deadline urgency is "critical" or "soon".
 */
export function isUrgentRole(role: CompanyRole): boolean {
  return role.urgency === "critical" || role.urgency === "soon";
}

/**
 * Validates that a URL parses cleanly and uses only http: or https: protocols.
 * Rejects javascript:, data:, vbscript:, file:, relative paths, and malformed URLs.
 */
export function isSafeHttpUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function pushTextSegment(segments: TextUrlSegment[], value: string): void {
  if (!value) return;
  const last = segments[segments.length - 1];
  if (last && last.kind === "text") {
    last.value += value;
  } else {
    segments.push({ kind: "text", value });
  }
}

/**
 * Splits plain text into alternating safe URL and text segments, peeling off
 * CDC prose or trailing punctuation glued onto URLs via `splitGluedUrl` and
 * verifying every emitted URL with `isSafeHttpUrl`.
 */
export function extractSafeUrlSegments(text: string): TextUrlSegment[] {
  if (typeof text !== "string" || !text) return [];
  const parts = text.split(/(https?:\/\/[^\s<>"')]+)/g);
  const segments: TextUrlSegment[] = [];

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;

    if (i % 2 === 1) {
      const { url, tail } = splitGluedUrl(part);
      if (url && isSafeHttpUrl(url)) {
        segments.push({ kind: "url", value: url });
        if (tail) {
          pushTextSegment(segments, tail);
        }
      } else {
        pushTextSegment(segments, part);
      }
    } else {
      pushTextSegment(segments, part);
    }
  }

  return segments;
}

/**
 * Formats a last-synced epoch timestamp into a compact human-readable label:
 * "" for null/invalid timestamps, "Just now" (< 1 min), "Xm ago" (< 1 hr),
 * or local "HH:MM" otherwise.
 */
export function formatLastSyncedLabel(
  epochMs: number | null,
  nowMs = Date.now()
): string {
  if (epochMs === null || !Number.isFinite(epochMs) || epochMs <= 0) {
    return "";
  }
  if (!Number.isFinite(nowMs)) {
    return "";
  }
  const diffMs = Math.max(0, nowMs - epochMs);
  if (diffMs < 60_000) {
    return "Just now";
  }
  if (diffMs < 3_600_000) {
    const mins = Math.floor(diffMs / 60_000);
    return `${mins}m ago`;
  }
  const dt = new Date(epochMs);
  const hh = String(dt.getHours()).padStart(2, "0");
  const mm = String(dt.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function compareCompanyThenN(a: CompanyRole, b: CompanyRole): number {
  const byCompany = a.company.localeCompare(b.company);
  if (byCompany !== 0) return byCompany;
  return a.n - b.n;
}

function compareOpenFirst(a: CompanyRole, b: CompanyRole): number {
  if (a.is_open !== b.is_open) return a.is_open ? -1 : 1;
  return 0;
}

function compareDeadlineSmart(a: CompanyRole, b: CompanyRole): number {
  const openFirst = compareOpenFirst(a, b);
  if (openFirst !== 0) return openFirst;

  if (a.is_open) {
    const sa = a.seconds_remaining ?? Number.POSITIVE_INFINITY;
    const sb = b.seconds_remaining ?? Number.POSITIVE_INFINITY;
    if (sa !== sb) return sa - sb;
  } else {
    const sa = a.seconds_remaining ?? Number.NEGATIVE_INFINITY;
    const sb = b.seconds_remaining ?? Number.NEGATIVE_INFINITY;
    // Most recently closed first (larger / less-negative remaining).
    if (sa !== sb) return sb - sa;
  }
  return a.n - b.n;
}

function compareDeadlineSoonest(a: CompanyRole, b: CompanyRole): number {
  const sa = a.seconds_remaining ?? Number.POSITIVE_INFINITY;
  const sb = b.seconds_remaining ?? Number.POSITIVE_INFINITY;
  if (sa !== sb) return sa - sb;
  return compareCompanyThenN(a, b);
}

function compareCtcDesc(a: CompanyRole, b: CompanyRole): number {
  const ca = formatCtcDisplay(a.ctc, a.currency).inrSortValue;
  const cb = formatCtcDisplay(b.ctc, b.currency).inrSortValue;
  if (cb !== ca) return cb - ca;
  return compareDeadlineSoonest(a, b);
}

function compareAppliedCv(a: CompanyRole, b: CompanyRole): number {
  const ca = a.applied_cv === 1 || a.applied_cv === 2 || a.applied_cv === 3 ? a.applied_cv : 99;
  const cb = b.applied_cv === 1 || b.applied_cv === 2 || b.applied_cv === 3 ? b.applied_cv : 99;
  if (ca !== cb) return ca - cb;
  return compareCompanyThenN(a, b);
}

function compareInterviewStatus(a: CompanyRole, b: CompanyRole): number {
  const hasA = Boolean(a.interview_status && a.interview_status.trim());
  const hasB = Boolean(b.interview_status && b.interview_status.trim());
  if (hasA !== hasB) return hasA ? -1 : 1;
  if (hasA && hasB) {
    const byStatus = a.interview_status.localeCompare(b.interview_status);
    if (byStatus !== 0) return byStatus;
  }
  return compareCompanyThenN(a, b);
}

function compareNoticeHits(
  a: CompanyRole,
  b: CompanyRole,
  noticeHitsByKey?: ReadonlyMap<string, number> | Record<string, number>
): number {
  const hitOf = (key: string): number => {
    if (!noticeHitsByKey) return 0;
    if (noticeHitsByKey instanceof Map) return noticeHitsByKey.get(key) || 0;
    return Object.prototype.hasOwnProperty.call(noticeHitsByKey, key)
      ? (noticeHitsByKey as Record<string, number>)[key] || 0
      : 0;
  };
  const ha = hitOf(a.key);
  const hb = hitOf(b.key);
  if (hb !== ha) return hb - ha;
  return compareCompanyThenN(a, b);
}

/**
 * Sorts applied roles by a chosen logical mode without mutating the input.
 * `status` preserves the portal default: still-open/changeable first, then
 * closing soonest / most recently closed.
 */
export function sortAppliedRoles(
  roles: CompanyRole[],
  mode: AppliedSortMode,
  noticeHitsByKey?: ReadonlyMap<string, number> | Record<string, number>
): CompanyRole[] {
  if (!Array.isArray(roles) || roles.length === 0) return [];
  const copy = [...roles];
  switch (mode) {
    case "deadline":
      copy.sort(compareDeadlineSoonest);
      break;
    case "ctc_desc":
      copy.sort(compareCtcDesc);
      break;
    case "company":
      copy.sort(compareCompanyThenN);
      break;
    case "cv":
      copy.sort(compareAppliedCv);
      break;
    case "interview":
      copy.sort(compareInterviewStatus);
      break;
    case "notices":
      copy.sort((a, b) => compareNoticeHits(a, b, noticeHitsByKey));
      break;
    case "status":
    default:
      copy.sort(compareDeadlineSmart);
      break;
  }
  return copy;
}
