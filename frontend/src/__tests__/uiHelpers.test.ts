import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CompanyRole } from "../lib/erpParsers";
import type { RoleMatchRecommendation } from "../lib/matcherApi";
import {
  SWITCHED_FROM_STORAGE_KEY,
  loadSwitchedFromMap,
  saveSwitchedFromMap,
} from "../lib/storage";
import {
  buildSmartApplyPlan,
  extractSafeUrlSegments,
  formatLastSyncedLabel,
  isSafeHttpUrl,
  isUrgentRole,
} from "../lib/uiHelpers";

function makeRole(
  overrides: Partial<CompanyRole> & Pick<CompanyRole, "key">
): CompanyRole {
  return {
    n: 1,
    company: "Acme Corp",
    role: "Software Engineer",
    ctc: "2400000",
    currency: "INR",
    applied: false,
    status: "",
    applied_cv: null,
    deadline_start: "",
    deadline: "2026-12-05 23:59",
    is_open: true,
    seconds_remaining: 7200,
    deadline_iso: "2026-12-05T23:59:00.000Z",
    urgency: "open",
    deadline_badge: "2d 0h left",
    interview_status: "",
    contract: "",
    com_id: "100",
    jnf_id: "1",
    yop: "2026-2027",
    has_com_doc: false,
    has_ppt_doc: false,
    has_jnf_doc: false,
    ...overrides,
  };
}

describe("buildSmartApplyPlan", () => {
  it("filters to open unapplied roles and maps matched and unmatched recommendations", () => {
    const openMatched = makeRole({ key: "100_1", company: "Alpha" });
    const openUnmatched = makeRole({ key: "100_2", company: "Beta" });
    const alreadyApplied = makeRole({
      key: "100_3",
      company: "Gamma",
      applied: true,
    });
    const closedRole = makeRole({
      key: "100_4",
      company: "Delta",
      is_open: false,
      urgency: "closed",
    });
    const invalidRecCv = makeRole({ key: "100_5", company: "Epsilon" });

    const recommendations: Record<string, RoleMatchRecommendation> = {
      "100_1": {
        com_id: "100",
        jnf_id: "1",
        key: "100_1",
        cv: 2,
        confidence: 0.91,
        reason: "Strong ML + backend alignment",
        cached: true,
      },
      "100_5": {
        com_id: "100",
        jnf_id: "5",
        key: "100_5",
        cv: 99 as unknown as 1,
        confidence: 0.5,
        reason: "Corrupt CV number",
        cached: false,
      },
    };

    const plan = buildSmartApplyPlan(
      [openMatched, openUnmatched, alreadyApplied, closedRole, invalidRecCv],
      recommendations
    );

    expect(plan).toHaveLength(3);
    expect(plan[0]).toEqual({
      role: openMatched,
      recommendedCv: 2,
      selectedCv: 2,
      confidence: 0.91,
      reason: "Strong ML + backend alignment",
      included: true,
    });
    expect(plan[1]).toEqual({
      role: openUnmatched,
      recommendedCv: null,
      selectedCv: 1,
      confidence: 0,
      reason: "",
      included: true,
    });
    expect(plan[2]).toEqual({
      role: invalidRecCv,
      recommendedCv: null,
      selectedCv: 1,
      confidence: 0,
      reason: "",
      included: true,
    });
  });

  it("handles Prototype keys safely without crashing", () => {
    const protoRole = makeRole({ key: "toString" });
    const plan = buildSmartApplyPlan([protoRole], {});
    expect(plan).toHaveLength(1);
    expect(plan[0].recommendedCv).toBeNull();
    expect(plan[0].selectedCv).toBe(1);
  });
});

describe("isUrgentRole", () => {
  it("returns true for critical and soon urgencies and false for others", () => {
    expect(isUrgentRole(makeRole({ key: "1", urgency: "critical" }))).toBe(true);
    expect(isUrgentRole(makeRole({ key: "2", urgency: "soon" }))).toBe(true);
    expect(isUrgentRole(makeRole({ key: "3", urgency: "open" }))).toBe(false);
    expect(isUrgentRole(makeRole({ key: "4", urgency: "closed" }))).toBe(false);
    expect(isUrgentRole(makeRole({ key: "5", urgency: "upcoming" }))).toBe(false);
    expect(isUrgentRole(makeRole({ key: "6", urgency: "unknown" }))).toBe(false);
  });
});

describe("isSafeHttpUrl", () => {
  it("accepts valid http and https URLs", () => {
    expect(isSafeHttpUrl("https://forms.gle/AbCdEfGhIjKlMnOpQ")).toBe(true);
    expect(isSafeHttpUrl("http://localhost:8000/api/health")).toBe(true);
    expect(isSafeHttpUrl("  https://erp.iitkgp.ac.in/path?a=1&b=2  ")).toBe(true);
  });

  it("rejects dangerous schemes, relative paths, and empty or malformed URLs", () => {
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("JAVASCRIPT:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("java\tscript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(isSafeHttpUrl("vbscript:msgbox(1)")).toBe(false);
    expect(isSafeHttpUrl("file:///etc/passwd")).toBe(false);
    expect(isSafeHttpUrl("/relative/path")).toBe(false);
    expect(isSafeHttpUrl("")).toBe(false);
    expect(isSafeHttpUrl("   ")).toBe(false);
    expect(isSafeHttpUrl("not a url")).toBe(false);
  });
});

describe("extractSafeUrlSegments", () => {
  it("splits glued prose from Google Forms URLs and preserves surrounding text", () => {
    const segments = extractSafeUrlSegments(
      "Register at https://forms.gle/AbCdEfGhIjKlMnOpQAll interested students must fill it."
    );
    expect(segments).toEqual([
      { kind: "text", value: "Register at " },
      { kind: "url", value: "https://forms.gle/AbCdEfGhIjKlMnOpQ" },
      { kind: "text", value: "\nAll interested students must fill it." },
    ]);
  });

  it("strips trailing punctuation and unbalanced closing parens while keeping valid URLs", () => {
    const segments = extractSafeUrlSegments(
      "Check (https://example.com/apply?id=42), before deadline."
    );
    expect(segments).toEqual([
      { kind: "text", value: "Check (" },
      { kind: "url", value: "https://example.com/apply?id=42" },
      { kind: "text", value: "), before deadline." },
    ]);
  });

  it("never emits javascript: or data: links as url segments", () => {
    const segments = extractSafeUrlSegments(
      "Do not open javascript:alert(1) or data:text/html,hi"
    );
    expect(segments).toEqual([
      {
        kind: "text",
        value: "Do not open javascript:alert(1) or data:text/html,hi",
      },
    ]);
    expect(segments.some((s) => s.kind === "url")).toBe(false);
  });

  it("returns empty array for empty input", () => {
    expect(extractSafeUrlSegments("")).toEqual([]);
  });
});

describe("formatLastSyncedLabel", () => {
  it("returns empty string for null or non-finite timestamps", () => {
    expect(formatLastSyncedLabel(null, 1_000_000)).toBe("");
    expect(formatLastSyncedLabel(0, 1_000_000)).toBe("");
    expect(formatLastSyncedLabel(Number.NaN, 1_000_000)).toBe("");
    expect(formatLastSyncedLabel(Number.POSITIVE_INFINITY, 1_000_000)).toBe("");
  });

  it("returns Just now within 60 seconds", () => {
    const now = 1_700_000_000_000;
    expect(formatLastSyncedLabel(now - 5_000, now)).toBe("Just now");
    expect(formatLastSyncedLabel(now - 59_999, now)).toBe("Just now");
  });

  it("returns Xm ago under 1 hour", () => {
    const now = 1_700_000_000_000;
    expect(formatLastSyncedLabel(now - 60_000, now)).toBe("1m ago");
    expect(formatLastSyncedLabel(now - 15 * 60_000, now)).toBe("15m ago");
    expect(formatLastSyncedLabel(now - 59 * 60_000, now)).toBe("59m ago");
  });

  it("returns HH:MM local time for 1 hour or older", () => {
    const syncDate = new Date(2026, 11, 2, 9, 5, 0);
    const epochMs = syncDate.getTime();
    const now = epochMs + 2 * 3_600_000;
    expect(formatLastSyncedLabel(epochMs, now)).toBe("09:05");
  });
});

describe("loadSwitchedFromMap / saveSwitchedFromMap", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("persists and loads valid CV numbers 1, 2, and 3", () => {
    saveSwitchedFromMap({ "101_1": 1, "102_2": 2, "103_3": 3 });
    expect(loadSwitchedFromMap()).toEqual({
      "101_1": 1,
      "102_2": 2,
      "103_3": 3,
    });
  });

  it("sanitizes invalid CV values, oversized keys, empty keys, and prototype pollution keys on load", () => {
    const tooLongKey = "k".repeat(101);
    const payload = `{"101_1": 2, "bad_num": 99, "bad_float": 1.5, "bad_str": "1", "": 1, "   ": 2, "${tooLongKey}": 3, "__proto__": 1, "constructor": 2, "prototype": 3}`;
    localStorage.setItem(SWITCHED_FROM_STORAGE_KEY, payload);

    const loaded = loadSwitchedFromMap();
    expect(loaded).toEqual({ "101_1": 2 });
    expect(Object.prototype.hasOwnProperty.call(loaded, "__proto__")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(loaded, "constructor")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(loaded, "prototype")).toBe(false);
  });

  it("sanitizes invalid entries on save as well", () => {
    const dirty = JSON.parse(
      '{"200_1": 3, "200_bad": 99, "__proto__": 1, "constructor": 2}'
    ) as Record<string, 1 | 2 | 3>;
    saveSwitchedFromMap(dirty);
    const raw = localStorage.getItem(SWITCHED_FROM_STORAGE_KEY);
    expect(raw).toBe('{"200_1":3}');
  });

  it("returns {} for corrupt JSON, arrays, primitives, or unavailable localStorage", () => {
    localStorage.setItem(SWITCHED_FROM_STORAGE_KEY, "{not valid json");
    expect(loadSwitchedFromMap()).toEqual({});

    localStorage.setItem(SWITCHED_FROM_STORAGE_KEY, "[1, 2, 3]");
    expect(loadSwitchedFromMap()).toEqual({});

    localStorage.setItem(SWITCHED_FROM_STORAGE_KEY, '"hello"');
    expect(loadSwitchedFromMap()).toEqual({});

    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    expect(loadSwitchedFromMap()).toEqual({});

    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    expect(() => saveSwitchedFromMap({ "1_1": 1 })).not.toThrow();
  });
});
