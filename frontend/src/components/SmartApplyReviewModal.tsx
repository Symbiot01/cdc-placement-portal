import React, { useEffect, useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AlertTriangle, Loader2, Sparkles, X } from "lucide-react";
import { CompanyRole, CvNumber, formatCtcDisplay } from "../lib/erpParsers";
import type { CvDiffSummary, RoleMatchRecommendation } from "../lib/matcherApi";

export interface SmartApplyDecision {
  role: CompanyRole;
  cv: CvNumber;
}

export interface SmartApplyReviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roles: CompanyRole[];
  recommendations: Record<string, RoleMatchRecommendation>;
  cvDiffs?: CvDiffSummary | null;
  submitting?: boolean;
  onConfirm: (decisions: SmartApplyDecision[]) => void;
}

interface RoleReviewState {
  included: boolean;
  selectedCv: CvNumber;
}

const badgeClass: Record<CompanyRole["urgency"], string> = {
  critical: "border border-red-200 bg-red-50 text-red-700",
  soon: "border border-amber-200 bg-amber-50 text-amber-800",
  open: "border border-emerald-200 bg-emerald-50 text-emerald-700",
  upcoming: "border border-blue-200 bg-blue-50 text-blue-700",
  closed: "bg-slate-100 text-slate-500",
  unknown: "bg-slate-100 text-slate-400",
};

const cvActiveClass: Record<CvNumber, string> = {
  1: "border-blue-700 bg-blue-700 text-white",
  2: "border-purple-700 bg-purple-700 text-white",
  3: "border-teal-700 bg-teal-700 text-white",
};

const cvIdleClass: Record<CvNumber, string> = {
  1: "border-blue-200 bg-blue-50/70 text-blue-800 hover:border-blue-500 hover:bg-blue-100",
  2: "border-purple-200 bg-purple-50/70 text-purple-800 hover:border-purple-500 hover:bg-purple-100",
  3: "border-teal-200 bg-teal-50/70 text-teal-800 hover:border-teal-500 hover:bg-teal-100",
};

function isValidCv(cv: unknown): cv is CvNumber {
  return cv === 1 || cv === 2 || cv === 3;
}

function buildInitialReviewState(
  roles: CompanyRole[],
  recommendations: Record<string, RoleMatchRecommendation>
): Record<string, RoleReviewState> {
  const next: Record<string, RoleReviewState> = {};
  for (const r of roles) {
    const rec = recommendations[r.key];
    const validCv = rec && isValidCv(rec.cv) ? rec.cv : null;
    next[r.key] = {
      included: true,
      selectedCv: validCv ?? 1,
    };
  }
  return next;
}

export const SmartApplyReviewModal: React.FC<SmartApplyReviewModalProps> = ({
  open,
  onOpenChange,
  roles,
  recommendations,
  cvDiffs,
  submitting = false,
  onConfirm,
}) => {
  const [reviewState, setReviewState] = useState<Record<string, RoleReviewState>>(() =>
    buildInitialReviewState(roles, recommendations)
  );
  const wasOpenRef = useRef(open);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!open || justOpened) {
      setReviewState(buildInitialReviewState(roles, recommendations));
    }
  }, [open, roles, recommendations]);

  const getCvFocus = (cv: CvNumber): string => {
    if (!cvDiffs) return "";
    return cv === 1 ? cvDiffs.cv1 : cv === 2 ? cvDiffs.cv2 : cvDiffs.cv3;
  };

  const getRoleState = (role: CompanyRole): RoleReviewState => {
    const existing = reviewState[role.key];
    if (existing) return existing;
    const rec = recommendations[role.key];
    return {
      included: true,
      selectedCv: rec && isValidCv(rec.cv) ? rec.cv : 1,
    };
  };

  const decisions = useMemo<SmartApplyDecision[]>(() => {
    const result: SmartApplyDecision[] = [];
    for (const role of roles) {
      const existing = reviewState[role.key];
      const rec = recommendations[role.key];
      const state: RoleReviewState = existing ?? {
        included: true,
        selectedCv: rec && isValidCv(rec.cv) ? rec.cv : 1,
      };
      if (state.included) {
        result.push({ role, cv: state.selectedCv });
      }
    }
    return result;
  }, [roles, reviewState, recommendations]);

  const handleToggleInclude = (role: CompanyRole, included: boolean) => {
    setReviewState((prev) => {
      const current = prev[role.key] ?? {
        included: true,
        selectedCv:
          recommendations[role.key] && isValidCv(recommendations[role.key].cv)
            ? recommendations[role.key].cv
            : 1,
      };
      return {
        ...prev,
        [role.key]: { ...current, included },
      };
    });
  };

  const handleSelectCv = (role: CompanyRole, cv: CvNumber) => {
    setReviewState((prev) => {
      const current = prev[role.key] ?? {
        included: true,
        selectedCv: cv,
      };
      return {
        ...prev,
        [role.key]: { ...current, selectedCv: cv },
      };
    });
  };

  const handleConfirmClick = () => {
    if (submitting || decisions.length === 0) return;
    onConfirm(decisions);
  };

  const includedCount = decisions.length;

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (submitting && !nextOpen) return;
        onOpenChange(nextOpen);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px]" />
        <Dialog.Content
          onEscapeKeyDown={(e) => {
            if (submitting) e.preventDefault();
          }}
          onPointerDownOutside={(e) => {
            if (submitting) e.preventDefault();
          }}
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[90vh] w-[min(780px,96vw)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-blue-950 to-violet-950 px-4 py-3 text-white">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 shrink-0 text-amber-300" />
                <Dialog.Title className="text-sm font-bold">
                  Review Smart Apply CV Picks
                </Dialog.Title>
              </div>
              <Dialog.Description className="mt-0.5 text-xs text-slate-200">
                Verify or override the AI-matched CV for each role before submitting to ERP.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                disabled={submitting}
                aria-label="Close"
                className="cursor-pointer rounded p-1 text-white/80 hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto bg-slate-50/70 p-3 sm:p-4">
            {roles.length === 0 ? (
              <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                No open unapplied roles selected for Smart Apply.
              </div>
            ) : (
              <div className="space-y-2.5">
                {roles.map((r) => {
                  const state = getRoleState(r);
                  const rec = recommendations[r.key];
                  const hasAiMatch = Boolean(rec && isValidCv(rec.cv));
                  const fmtCtc = formatCtcDisplay(r.ctc, r.currency);

                  return (
                    <div
                      key={r.key}
                      className={`rounded-lg border bg-white p-3 transition ${
                        state.included
                          ? "border-slate-200 shadow-2xs"
                          : "border-slate-200/70 bg-slate-50/60 opacity-65"
                      }`}
                    >
                      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
                        {/* Left: Checkbox + Role Metadata + AI Reason */}
                        <div className="flex min-w-0 flex-1 items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={state.included}
                            disabled={submitting}
                            onChange={(e) => handleToggleInclude(r, e.target.checked)}
                            aria-label={`Include ${r.company} — ${r.role}`}
                            className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-blue-700 disabled:cursor-not-allowed"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="text-xs font-extrabold text-slate-900">
                                {r.company}
                              </span>
                              <span className="text-xs font-semibold text-blue-700">
                                {r.role}
                              </span>
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                              <span
                                className="font-bold text-slate-800"
                                title={
                                  fmtCtc.secondary
                                    ? `Raw ERP CTC: ${fmtCtc.secondary}`
                                    : undefined
                                }
                              >
                                {fmtCtc.primary}
                              </span>
                              {fmtCtc.secondary && (
                                <span className="text-[10px] text-slate-400">
                                  ({fmtCtc.secondary})
                                </span>
                              )}
                              <span
                                className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeClass[r.urgency]}`}
                                title={r.deadline}
                              >
                                {r.deadline_badge}
                              </span>
                              {hasAiMatch && rec ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-extrabold text-violet-900">
                                  <Sparkles className="h-2.5 w-2.5" />
                                  {Math.round(rec.confidence * 100)}% fit
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                  <AlertTriangle className="h-2.5 w-2.5" />
                                  No AI match — pick CV
                                </span>
                              )}
                            </div>

                            <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-600">
                              {hasAiMatch && rec?.reason
                                ? rec.reason
                                : "No AI recommendation available — select CV manually"}
                            </p>
                          </div>
                        </div>

                        {/* Right: Interactive CV selector pills */}
                        <div className="flex shrink-0 items-center gap-1.5 pl-6 sm:flex-col sm:items-end sm:pl-0">
                          <div className="flex items-center gap-1.5">
                            {([1, 2, 3] as CvNumber[]).map((cv) => {
                              const isSelected = state.selectedCv === cv;
                              const isAiRec = hasAiMatch && rec?.cv === cv;
                              const cvFocus = getCvFocus(cv);
                              const tip = isAiRec
                                ? `AI Recommended CV${cv}${cvFocus ? ` (${cvFocus})` : ""}`
                                : cvFocus
                                  ? `Select CV${cv} (${cvFocus})`
                                  : `Select CV${cv}`;

                              return (
                                <button
                                  key={cv}
                                  type="button"
                                  disabled={submitting}
                                  aria-pressed={isSelected}
                                  onClick={() => handleSelectCv(r, cv)}
                                  title={tip}
                                  className={`cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-extrabold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                    isSelected ? cvActiveClass[cv] : cvIdleClass[cv]
                                  } ${isAiRec ? "ring-2 ring-amber-400 ring-offset-1" : ""}`}
                                >
                                  {isAiRec ? `★CV${cv}` : `CV${cv}`}
                                </button>
                              );
                            })}
                          </div>
                          {getCvFocus(state.selectedCv) && (
                            <span
                              className="max-w-[190px] truncate text-[10px] font-medium text-slate-500"
                              title={getCvFocus(state.selectedCv)}
                            >
                              CV{state.selectedCv}: {getCvFocus(state.selectedCv)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-3">
            <span className="text-xs font-semibold text-slate-600">
              {includedCount} of {roles.length} role{roles.length === 1 ? "" : "s"} included
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => onOpenChange(false)}
                className="cursor-pointer rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={includedCount === 0 || submitting}
                onClick={handleConfirmClick}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-gradient-to-r from-blue-700 to-violet-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {submitting
                  ? `Submitting (${includedCount})…`
                  : `Confirm & Submit (${includedCount})`}
              </button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
