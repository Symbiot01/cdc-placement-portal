import React, { useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  AlertTriangle,
  ArrowUpDown,
  Building2,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  Loader2,
  Presentation,
  Search,
  Sparkles,
  Undo2,
  X,
} from "lucide-react";
import {
  CompanyRole,
  CvNumber,
  PlacementNotice,
  categorizeCompanies,
  doesNoticeMatchCompany,
  formatCtcDisplay,
} from "../lib/erpParsers";
import type { ErpAttachmentRequest } from "../lib/erpBridge";
import type { CvDiffSummary, RoleMatchRecommendation } from "../lib/matcherApi";
import {
  type AppliedSortMode,
  sortAppliedRoles,
} from "../lib/uiHelpers";

type OpenSortMode = "deadline" | "ctc_desc" | "company";

export interface RolesSheetProps {
  companies: CompanyRole[];
  notices: PlacementNotice[];
  selectedKeys: Set<string>;
  smartBusy: boolean;
  aiWarmingUp?: boolean;
  cvDiffs?: CvDiffSummary | null;
  recommendations: Record<string, RoleMatchRecommendation>;
  pendingRoleKeys?: ReadonlySet<string>;
  onToggleKey: (key: string, checked: boolean) => void;
  onToggleAllOpen: (keys: string[], checked: boolean) => void;
  onApplyRole: (role: CompanyRole, cv: CvNumber) => void;
  onSwitchCv: (role: CompanyRole, newCv: CvNumber, prevCv: CvNumber | null) => void;
  onCancelRole: (role: CompanyRole) => void;
  onSmartApplySelected: () => void;
  onOpenJd: (role: CompanyRole) => void;
  onOpenAttachment: (req: ErpAttachmentRequest) => void;
  onFilterNoticesByCompany?: (company: string) => void;
}

const badgeClass: Record<CompanyRole["urgency"], string> = {
  critical: "border border-red-200 bg-red-50 text-red-700",
  soon: "border border-amber-200 bg-amber-50 text-amber-800",
  open: "border border-emerald-200 bg-emerald-50 text-emerald-700",
  upcoming: "border border-blue-200 bg-blue-50 text-blue-700",
  closed: "bg-slate-100 text-slate-500",
  unknown: "bg-slate-100 text-slate-400",
};

const cvPillClass: Record<CvNumber, string> = {
  1: "border-blue-600 bg-blue-50 text-blue-700 hover:bg-blue-700 hover:text-white",
  2: "border-purple-600 bg-purple-50 text-purple-700 hover:bg-purple-700 hover:text-white",
  3: "border-teal-600 bg-teal-50 text-teal-700 hover:bg-teal-700 hover:text-white",
};

const cvSolidBadge: Record<CvNumber, string> = {
  1: "bg-blue-700 text-white",
  2: "bg-purple-700 text-white",
  3: "bg-teal-700 text-white",
};

export const RolesSheet: React.FC<RolesSheetProps> = ({
  companies,
  notices,
  selectedKeys,
  smartBusy,
  aiWarmingUp,
  cvDiffs,
  recommendations,
  pendingRoleKeys,
  onToggleKey,
  onToggleAllOpen,
  onApplyRole,
  onSwitchCv,
  onCancelRole,
  onSmartApplySelected,
  onOpenJd,
  onOpenAttachment,
  onFilterNoticesByCompany,
}) => {
  const [search, setSearch] = useState("");
  const [sortMode, setSortMode] = useState<OpenSortMode>("deadline");
  const [appliedSort, setAppliedSort] = useState<AppliedSortMode>("status");
  const [onlyDocs, setOnlyDocs] = useState(false);
  const [onlyUrgent, setOnlyUrgent] = useState(false);
  const [closedExpanded, setClosedExpanded] = useState(false);
  const [expandedAiKeys, setExpandedAiKeys] = useState<Set<string>>(() => new Set());
  const [pendingWithdrawRole, setPendingWithdrawRole] = useState<CompanyRole | null>(null);

  const getCvFocus = (cv: CvNumber): string => {
    if (!cvDiffs) return "";
    return cv === 1 ? cvDiffs.cv1 : cv === 2 ? cvDiffs.cv2 : cvDiffs.cv3;
  };

  const toggleAiExpand = (key: string) => {
    setExpandedAiKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return companies.filter((r) => {
      if (onlyDocs && !r.has_jnf_doc && !r.has_com_doc && !r.has_ppt_doc) {
        return false;
      }
      if (onlyUrgent && r.urgency !== "critical" && r.urgency !== "soon") {
        return false;
      }
      if (!q) return true;
      return (
        r.company.toLowerCase().includes(q) ||
        r.role.toLowerCase().includes(q) ||
        r.ctc.toLowerCase().includes(q) ||
        r.currency.toLowerCase().includes(q)
      );
    });
  }, [companies, search, onlyDocs, onlyUrgent]);

  const { unapplied_open: rawOpen, applied: rawApplied, unapplied_closed } = useMemo(
    () => categorizeCompanies(filtered),
    [filtered]
  );

  const unapplied_open = useMemo(() => {
    if (sortMode === "deadline") return rawOpen;
    const copy = [...rawOpen];
    if (sortMode === "ctc_desc") {
      copy.sort((a, b) => {
        const ca = formatCtcDisplay(a.ctc, a.currency).inrSortValue;
        const cb = formatCtcDisplay(b.ctc, b.currency).inrSortValue;
        if (cb !== ca) return cb - ca;
        return (a.seconds_remaining ?? 1e9) - (b.seconds_remaining ?? 1e9);
      });
    } else if (sortMode === "company") {
      copy.sort((a, b) => a.company.localeCompare(b.company));
    }
    return copy;
  }, [rawOpen, sortMode]);

  const noticeCountsByRoleKey = useMemo(() => {
    const map = new Map<string, number>();
    if (notices.length === 0) return map;
    for (const r of companies) {
      let count = 0;
      for (const n of notices) {
        if (doesNoticeMatchCompany(n.company, r.company)) count += 1;
      }
      if (count > 0) map.set(r.key, count);
    }
    return map;
  }, [companies, notices]);

  const applied = useMemo(
    () => sortAppliedRoles(rawApplied, appliedSort, noticeCountsByRoleKey),
    [rawApplied, appliedSort, noticeCountsByRoleKey]
  );

  const openKeys = unapplied_open.map((r) => r.key);
  const selectedOpenCount = openKeys.filter((k) => selectedKeys.has(k)).length;
  const allOpenSelected = openKeys.length > 0 && selectedOpenCount === openKeys.length;
  const docsCount = useMemo(
    () => companies.filter((r) => r.has_jnf_doc || r.has_com_doc || r.has_ppt_doc).length,
    [companies]
  );
  const urgentCount = useMemo(
    () => companies.filter((r) => r.urgency === "critical" || r.urgency === "soon").length,
    [companies]
  );

  const renderDocChips = (r: CompanyRole) => {
    if (!r.has_jnf_doc && !r.has_com_doc && !r.has_ppt_doc) return null;
    return (
      <div className="mt-1 flex flex-wrap items-center gap-1">
        {r.has_jnf_doc && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenAttachment({
                kind: "JNF",
                com_id: r.com_id,
                jnf_id: r.jnf_id,
                year: r.yop,
                title: `${r.company} — ${r.role}`,
                subtitle: "Official Job Notification Form / JD attachment from ERP",
                filenameStem: `${r.company}_${r.role}_JD`,
              });
            }}
            className="inline-flex cursor-pointer items-center gap-0.5 rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[9.5px] font-bold text-indigo-700 transition hover:border-indigo-400 hover:bg-indigo-100"
            title="Preview & download official JNF / JD PDF uploaded by the company"
          >
            <FileText className="h-2.5 w-2.5" />
            JD PDF
          </button>
        )}
        {r.has_com_doc && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenAttachment({
                kind: "COM",
                com_id: r.com_id,
                year: r.yop,
                title: `${r.company} — Company Brochure`,
                subtitle: "Official company overview document from ERP",
                filenameStem: `${r.company}_Brochure`,
              });
            }}
            className="inline-flex cursor-pointer items-center gap-0.5 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-700 transition hover:border-emerald-400 hover:bg-emerald-100"
            title="Preview & download Company Brochure PDF"
          >
            <Building2 className="h-2.5 w-2.5" />
            Brochure
          </button>
        )}
        {r.has_ppt_doc && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenAttachment({
                kind: "PPT",
                com_id: r.com_id,
                year: r.yop,
                title: `${r.company} — Pre-Placement Deck`,
                subtitle: "Official PPT / presentation file from ERP",
                filenameStem: `${r.company}_PPT`,
              });
            }}
            className="inline-flex cursor-pointer items-center gap-0.5 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-800 transition hover:border-amber-400 hover:bg-amber-100"
            title="Preview & download Pre-Placement Talk presentation"
          >
            <Presentation className="h-2.5 w-2.5" />
            PPT
          </button>
        )}
      </div>
    );
  };

  const renderCtcCell = (r: CompanyRole, muted = false) => {
    const fmt = formatCtcDisplay(r.ctc, r.currency);
    return (
      <div className="leading-tight" title={fmt.secondary ? `Raw ERP CTC: ${fmt.secondary}` : undefined}>
        <div
          className={`whitespace-nowrap text-[11.5px] font-bold ${
            muted ? "text-slate-500" : "text-slate-800"
          }`}
        >
          {fmt.primary}
        </div>
        {fmt.secondary && (
          <div className="whitespace-nowrap text-[9.5px] font-medium text-slate-400">
            {fmt.secondary}
          </div>
        )}
      </div>
    );
  };

  const renderAiRecommendation = (r: CompanyRole, rec: RoleMatchRecommendation) => {
    const isExpanded = expandedAiKeys.has(r.key);
    const fitPct = Math.round(rec.confidence * 100);
    return (
      <div className="mt-1">
        <button
          type="button"
          onClick={() => toggleAiExpand(r.key)}
          aria-expanded={isExpanded}
          className="inline-flex max-w-full cursor-pointer items-center gap-1 rounded px-1 py-0.5 text-left text-[10px] font-semibold text-violet-800 transition hover:bg-violet-50"
          title={isExpanded ? "Collapse AI explanation" : "Click to view full AI explanation"}
        >
          <span className="shrink-0 rounded bg-violet-100 px-1 py-0.2 font-extrabold text-violet-900">
            AI → CV{rec.cv}
          </span>
          <span className="shrink-0 text-[9.5px] font-bold text-violet-600">{fitPct}%</span>
          {!isExpanded && rec.reason && (
            <span className="line-clamp-1 font-normal text-slate-600">{rec.reason}</span>
          )}
          {isExpanded ? (
            <ChevronDown className="h-3 w-3 shrink-0 text-violet-600" />
          ) : (
            <ChevronRight className="h-3 w-3 shrink-0 text-violet-600" />
          )}
        </button>

        {isExpanded && (
          <div className="mt-1 rounded-md border border-violet-200 bg-violet-50/80 p-2 text-[11px] leading-snug text-slate-700">
            <div className="font-bold text-violet-950">
              Why CV{rec.cv} ({fitPct}% fit)
            </div>
            <div className="mt-0.5 whitespace-pre-wrap text-slate-700">
              {rec.reason || "Recommended based on your resume profile and role JD."}
            </div>
          </div>
        )}
      </div>
    );
  };

  const isWithdrawPending = pendingWithdrawRole
    ? Boolean(pendingRoleKeys?.has(pendingWithdrawRole.key))
    : false;

  return (
    <div className="overflow-clip rounded-lg border border-slate-200 bg-white shadow-xs">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${companies.length} roles, companies, or CTC…`}
            className="w-full rounded-md border border-slate-300 bg-white py-1 pr-7 pl-8 text-xs focus:border-blue-600 focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear search"
              className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOnlyUrgent((v) => !v)}
          aria-pressed={onlyUrgent}
          className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold transition ${
            onlyUrgent
              ? "border-red-600 bg-red-600 text-white"
              : "border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
          }`}
          title="Show only roles whose application deadline closes within 24 hours"
        >
          <Clock className="h-3 w-3" />
          Closing &lt; 24h{urgentCount > 0 ? ` (${urgentCount})` : ""}
        </button>

        {docsCount > 0 && (
          <button
            type="button"
            onClick={() => setOnlyDocs((v) => !v)}
            aria-pressed={onlyDocs}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold transition ${
              onlyDocs
                ? "border-indigo-600 bg-indigo-600 text-white"
                : "border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
            }`}
            title="Show only roles where the company uploaded a JD PDF, Brochure, or PPT"
          >
            <FileText className="h-3 w-3" />
            Has PDF ({docsCount})
          </button>
        )}

        <div className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[11px] text-slate-600">
          <ArrowUpDown className="h-3 w-3 text-slate-400" />
          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as OpenSortMode)}
            aria-label="Sort open roles"
            className="cursor-pointer bg-transparent py-0.5 text-[11px] font-semibold text-slate-700 focus:outline-none"
          >
            <option value="deadline">Closing soonest</option>
            <option value="ctc_desc">Highest CTC</option>
            <option value="company">Company A–Z</option>
          </select>
        </div>

        <button
          type="button"
          onClick={onSmartApplySelected}
          disabled={selectedOpenCount === 0 || smartBusy}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-gradient-to-r from-blue-700 to-violet-700 px-3 py-1 text-xs font-bold text-white shadow-xs hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {smartBusy ? "Matching AI…" : `Smart Apply (${selectedOpenCount})`}
        </button>

        {aiWarmingUp && (
          <span className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-700">
            <Sparkles className="h-2.5 w-2.5 animate-pulse" />
            AI analyzing CVs…
          </span>
        )}
      </div>

      {/* Section 1: Open & Not Applied */}
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-blue-50/95 px-3 py-1.5 text-[11px] font-extrabold tracking-wider text-blue-900 uppercase backdrop-blur-[2px]">
        <span>Open — Not Applied ({unapplied_open.length})</span>
        <span className="hidden text-[10px] font-medium normal-case text-slate-500 sm:inline">
          Click role for JD & CTC breakup · PDF chips preview attachments
        </span>
      </div>

      {unapplied_open.length > 0 ? (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  <th className="w-8 px-2.5 py-1.5">
                    <input
                      type="checkbox"
                      checked={allOpenSelected}
                      onChange={(e) => onToggleAllOpen(openKeys, e.target.checked)}
                      className="h-3.5 w-3.5 cursor-pointer accent-blue-700"
                      title="Select all open roles"
                    />
                  </th>
                  <th className="px-2 py-1.5">Company & Docs</th>
                  <th className="px-2 py-1.5">Role</th>
                  <th className="px-2 py-1.5">CTC</th>
                  <th className="px-2 py-1.5">Deadline</th>
                  <th className="px-2.5 py-1.5 text-right">Apply CV</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {unapplied_open.map((r) => {
                  const rec = recommendations[r.key];
                  const noticeHits = noticeCountsByRoleKey.get(r.key) || 0;
                  const isPending = Boolean(pendingRoleKeys?.has(r.key));
                  return (
                    <tr
                      key={r.key}
                      className={`transition-colors hover:bg-blue-50/40 ${
                        r.urgency === "critical" ? "bg-red-50/30" : ""
                      }`}
                    >
                      <td className="px-2.5 py-2 align-top">
                        <input
                          type="checkbox"
                          checked={selectedKeys.has(r.key)}
                          disabled={isPending}
                          onChange={(e) => onToggleKey(r.key, e.target.checked)}
                          className="mt-0.5 h-3.5 w-3.5 cursor-pointer accent-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                        />
                      </td>
                      <td className="max-w-[200px] px-2 py-2 align-top">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="font-semibold text-slate-900">{r.company}</span>
                          {noticeHits > 0 && onFilterNoticesByCompany && (
                            <button
                              type="button"
                              onClick={() => onFilterNoticesByCompany(r.company)}
                              className="cursor-pointer rounded bg-amber-100 px-1 py-0.5 text-[9px] font-bold text-amber-900 hover:bg-amber-200"
                              title={`${noticeHits} placement notice(s) mention ${r.company} — click to filter Notices`}
                            >
                              {noticeHits} notice{noticeHits > 1 ? "s" : ""}
                            </button>
                          )}
                        </div>
                        {renderDocChips(r)}
                      </td>
                      <td className="max-w-[260px] px-2 py-2 align-top">
                        <button
                          type="button"
                          onClick={() => onOpenJd(r)}
                          className="cursor-pointer text-left font-medium text-blue-700 hover:underline"
                        >
                          {r.role}
                        </button>
                        {rec && renderAiRecommendation(r, rec)}
                      </td>
                      <td className="px-2 py-2 align-top">{renderCtcCell(r)}</td>
                      <td className="px-2 py-2 align-top whitespace-nowrap">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeClass[r.urgency]}`}
                          title={r.deadline}
                        >
                          {r.deadline_badge}
                        </span>
                        {r.deadline && (
                          <div className="mt-0.5 text-[9.5px] text-slate-400">
                            {r.deadline.replace(/^\d{2}-([A-Za-z]{3})-\d{4}\s+/, "$1 ")}
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 py-2 text-right align-top whitespace-nowrap">
                        <div className="inline-flex flex-col items-end gap-1">
                          <div className="inline-flex items-center gap-1">
                            {([1, 2, 3] as CvNumber[]).map((cv) => {
                              const isRec = rec?.cv === cv;
                              const cvFocus = getCvFocus(cv);
                              const tip = isRec
                                ? `AI Recommended CV${cv}: ${rec.reason}${cvFocus ? ` | Profile: ${cvFocus}` : ""}`
                                : cvFocus
                                  ? `Apply with CV${cv} (${cvFocus})`
                                  : `Apply with CV${cv}`;
                              return (
                                <button
                                  key={cv}
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => onApplyRole(r, cv)}
                                  className={`cursor-pointer rounded border px-1.5 py-0.5 text-[10px] font-extrabold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${cvPillClass[cv]} ${
                                    isRec ? "ring-2 ring-amber-400 ring-offset-1" : ""
                                  }`}
                                  title={tip}
                                >
                                  {isRec ? `★CV${cv}` : `CV${cv}`}
                                </button>
                              );
                            })}
                          </div>
                          {isPending && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-1.5 py-0.5 text-[9.5px] font-semibold text-blue-700">
                              <Loader2 className="h-2.5 w-2.5 animate-spin" />
                              Submitting…
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="divide-y divide-slate-200 md:hidden">
            <div className="flex items-center justify-between bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-600">
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={allOpenSelected}
                  onChange={(e) => onToggleAllOpen(openKeys, e.target.checked)}
                  className="h-3.5 w-3.5 cursor-pointer accent-blue-700"
                />
                <span>Select all open ({unapplied_open.length})</span>
              </label>
              <span className="text-[10px] text-slate-400">Tap role for JD</span>
            </div>

            {unapplied_open.map((r) => {
              const rec = recommendations[r.key];
              const noticeHits = noticeCountsByRoleKey.get(r.key) || 0;
              const isPending = Boolean(pendingRoleKeys?.has(r.key));
              return (
                <div
                  key={r.key}
                  className={`p-3 ${r.urgency === "critical" ? "bg-red-50/30" : "bg-white"}`}
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={selectedKeys.has(r.key)}
                      disabled={isPending}
                      onChange={(e) => onToggleKey(r.key, e.target.checked)}
                      aria-label={`Select ${r.company} ${r.role}`}
                      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-900">{r.company}</span>
                          {noticeHits > 0 && onFilterNoticesByCompany && (
                            <button
                              type="button"
                              onClick={() => onFilterNoticesByCompany(r.company)}
                              className="cursor-pointer rounded bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-900 hover:bg-amber-200"
                            >
                              {noticeHits} notice{noticeHits > 1 ? "s" : ""}
                            </button>
                          )}
                        </div>
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeClass[r.urgency]}`}
                          title={r.deadline}
                        >
                          {r.deadline_badge}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenJd(r)}
                        className="mt-1 cursor-pointer text-left text-xs font-semibold text-blue-700 hover:underline"
                      >
                        {r.role}
                      </button>

                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                        {renderCtcCell(r)}
                        {r.deadline && (
                          <span className="text-[10px] text-slate-400">
                            {r.deadline.replace(/^\d{2}-([A-Za-z]{3})-\d{4}\s+/, "$1 ")}
                          </span>
                        )}
                      </div>

                      {renderDocChips(r)}
                      {rec && renderAiRecommendation(r, rec)}

                      {isPending && (
                        <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          Submitting…
                        </div>
                      )}

                      <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                        {([1, 2, 3] as CvNumber[]).map((cv) => {
                          const isRec = rec?.cv === cv;
                          const cvFocus = getCvFocus(cv);
                          const tip = isRec
                            ? `AI Recommended CV${cv}: ${rec.reason}${cvFocus ? ` | Profile: ${cvFocus}` : ""}`
                            : cvFocus
                              ? `Apply with CV${cv} (${cvFocus})`
                              : `Apply with CV${cv}`;
                          return (
                            <button
                              key={cv}
                              type="button"
                              disabled={isPending}
                              onClick={() => onApplyRole(r, cv)}
                              className={`w-full cursor-pointer rounded border px-2 py-1.5 text-[11px] font-extrabold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${cvPillClass[cv]} ${
                                isRec ? "ring-2 ring-amber-400 ring-offset-1" : ""
                              }`}
                              title={tip}
                            >
                              {isRec ? `★CV${cv}` : `CV${cv}`}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="px-3 py-4 text-center text-xs text-slate-400">
          No open unapplied roles match the current filter.
        </div>
      )}

      {/* Section 2: Applied */}
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-y border-slate-200 bg-emerald-50/95 px-3 py-1.5 text-[11px] font-extrabold tracking-wider text-emerald-900 uppercase backdrop-blur-[2px]">
        <span>Applied ({applied.length})</span>
        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden text-[10px] font-medium normal-case text-slate-500 sm:inline">
            Switch CV or Undo while deadline is open
          </span>
          {rawApplied.length > 1 && (
            <div className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-white px-2 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-slate-600">
              <ArrowUpDown className="h-3 w-3 text-slate-400" />
              <select
                value={appliedSort}
                onChange={(e) => setAppliedSort(e.target.value as AppliedSortMode)}
                aria-label="Sort applied roles"
                className="cursor-pointer bg-transparent py-0.5 text-[11px] font-semibold text-slate-700 focus:outline-none"
              >
                <option value="status">Open first · closing soon</option>
                <option value="deadline">Closing soonest</option>
                <option value="ctc_desc">Highest CTC</option>
                <option value="company">Company A–Z</option>
                <option value="cv">Submitted CV</option>
                <option value="interview">Interview status</option>
                <option value="notices">Most notices</option>
              </select>
            </div>
          )}
        </div>
      </div>

      {applied.length > 0 ? (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  <th className="px-2.5 py-1.5">Company & Docs</th>
                  <th className="px-2 py-1.5">Role</th>
                  <th className="px-2 py-1.5">CTC</th>
                  <th className="px-2 py-1.5">Status</th>
                  <th className="px-2.5 py-1.5 text-right">Submitted / Switch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {applied.map((r) => {
                  const curCv: CvNumber | null = r.applied_cv ?? null;
                  const noticeHits = noticeCountsByRoleKey.get(r.key) || 0;
                  const isPending = Boolean(pendingRoleKeys?.has(r.key));
                  return (
                    <tr key={r.key} className="bg-emerald-50/20 hover:bg-emerald-50/40">
                      <td className="max-w-[200px] px-2.5 py-2 align-top">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="font-semibold text-slate-900">{r.company}</span>
                          {noticeHits > 0 && onFilterNoticesByCompany && (
                            <button
                              type="button"
                              onClick={() => onFilterNoticesByCompany(r.company)}
                              className="cursor-pointer rounded bg-amber-100 px-1 py-0.5 text-[9px] font-bold text-amber-900 hover:bg-amber-200"
                              title={`${noticeHits} notice(s) mention ${r.company} — click to filter Notices`}
                            >
                              {noticeHits} notice{noticeHits > 1 ? "s" : ""}
                            </button>
                          )}
                        </div>
                        {renderDocChips(r)}
                      </td>
                      <td className="max-w-[210px] px-2 py-2 align-top">
                        <button
                          type="button"
                          onClick={() => onOpenJd(r)}
                          className="cursor-pointer text-left font-medium text-blue-700 hover:underline"
                        >
                          {r.role}
                        </button>
                        {r.interview_status && (
                          <div className="mt-0.5 text-[10px] font-semibold text-emerald-800">
                            Status: {r.interview_status}
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-2 align-top">{renderCtcCell(r)}</td>
                      <td className="px-2 py-2 align-top whitespace-nowrap">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeClass[r.urgency]}`}
                          title={r.deadline}
                        >
                          {r.deadline_badge}
                        </span>
                      </td>
                      <td className="px-2.5 py-2 text-right align-top whitespace-nowrap">
                        <div className="inline-flex flex-col items-end gap-1">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                                curCv ? cvSolidBadge[curCv] : "bg-emerald-700 text-white"
                              }`}
                            >
                              ✓ {curCv ? `CV${curCv}` : "Applied"}
                            </span>

                            {r.is_open && (
                              <>
                                {([1, 2, 3] as CvNumber[])
                                  .filter((cv) => cv !== curCv)
                                  .map((cv) => (
                                    <button
                                      key={cv}
                                      type="button"
                                      disabled={isPending}
                                      onClick={() => onSwitchCv(r, cv, curCv)}
                                      className="cursor-pointer rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-600 hover:border-blue-600 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-45"
                                      title={`Switch to CV${cv}`}
                                    >
                                      →CV{cv}
                                    </button>
                                  ))}

                                {r.switched_from && r.switched_from !== curCv && (
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    onClick={() => onSwitchCv(r, r.switched_from!, null)}
                                    className="inline-flex cursor-pointer items-center gap-0.5 rounded border border-amber-400 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-45"
                                    title={`Revert back to CV${r.switched_from}`}
                                  >
                                    <Undo2 className="h-2.5 w-2.5" />
                                    CV{r.switched_from}
                                  </button>
                                )}

                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => setPendingWithdrawRole(r)}
                                  className="cursor-pointer rounded border border-red-200 bg-white px-1.5 py-0.5 text-[10px] font-bold text-red-600 hover:bg-red-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
                                  title="Withdraw application"
                                  aria-label={`Withdraw application for ${r.company}`}
                                >
                                  ×
                                </button>
                              </>
                            )}
                          </div>
                          {isPending && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9.5px] font-semibold text-emerald-800">
                              <Loader2 className="h-2.5 w-2.5 animate-spin" />
                              Updating…
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="divide-y divide-slate-200 md:hidden">
            {applied.map((r) => {
              const curCv: CvNumber | null = r.applied_cv ?? null;
              const noticeHits = noticeCountsByRoleKey.get(r.key) || 0;
              const isPending = Boolean(pendingRoleKeys?.has(r.key));
              return (
                <div key={r.key} className="bg-emerald-50/20 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-900">{r.company}</span>
                      {noticeHits > 0 && onFilterNoticesByCompany && (
                        <button
                          type="button"
                          onClick={() => onFilterNoticesByCompany(r.company)}
                          className="cursor-pointer rounded bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-900 hover:bg-amber-200"
                        >
                          {noticeHits} notice{noticeHits > 1 ? "s" : ""}
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                          curCv ? cvSolidBadge[curCv] : "bg-emerald-700 text-white"
                        }`}
                      >
                        ✓ {curCv ? `CV${curCv}` : "Applied"}
                      </span>
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeClass[r.urgency]}`}
                        title={r.deadline}
                      >
                        {r.deadline_badge}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenJd(r)}
                    className="mt-1 cursor-pointer text-left text-xs font-semibold text-blue-700 hover:underline"
                  >
                    {r.role}
                  </button>

                  {r.interview_status && (
                    <div className="mt-0.5 text-[10.5px] font-semibold text-emerald-800">
                      Status: {r.interview_status}
                    </div>
                  )}

                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                    {renderCtcCell(r)}
                  </div>

                  {renderDocChips(r)}

                  {isPending && (
                    <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Updating…
                    </div>
                  )}

                  {r.is_open && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {([1, 2, 3] as CvNumber[])
                        .filter((cv) => cv !== curCv)
                        .map((cv) => (
                          <button
                            key={cv}
                            type="button"
                            disabled={isPending}
                            onClick={() => onSwitchCv(r, cv, curCv)}
                            className="flex-1 cursor-pointer rounded border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-bold text-slate-700 hover:border-blue-600 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            →CV{cv}
                          </button>
                        ))}

                      {r.switched_from && r.switched_from !== curCv && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => onSwitchCv(r, r.switched_from!, null)}
                          className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded border border-amber-400 bg-amber-50 px-2 py-1.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <Undo2 className="h-3 w-3" />
                          Undo (CV{r.switched_from})
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => setPendingWithdrawRole(r)}
                        className="flex-1 cursor-pointer rounded border border-red-200 bg-white px-2 py-1.5 text-[11px] font-bold text-red-600 hover:bg-red-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        Withdraw
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="px-3 py-3 text-center text-xs text-slate-400">
          No applied roles yet.
        </div>
      )}

      {/* Section 3: Closed & Not Applied */}
      <button
        type="button"
        onClick={() => setClosedExpanded((v) => !v)}
        className="sticky top-0 z-10 flex w-full cursor-pointer items-center justify-between border-t border-slate-200 bg-slate-100/95 px-3 py-1.5 text-left text-[11px] font-extrabold tracking-wider text-slate-600 uppercase backdrop-blur-[2px] transition hover:bg-slate-200/70"
      >
        <span className="inline-flex items-center gap-1">
          {closedExpanded ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
          Closed — Not Applied ({unapplied_closed.length})
        </span>
        <span className="hidden text-[10px] font-medium normal-case text-slate-500 sm:inline">
          {closedExpanded ? "Click to collapse" : "Click to inspect past roles & PDFs"}
        </span>
      </button>

      {closedExpanded && unapplied_closed.length > 0 && (
        <div className="max-h-80 overflow-auto border-t border-slate-200 opacity-85">
          {/* Desktop Table */}
          <table className="hidden w-full border-collapse text-left text-xs md:table">
            <tbody className="divide-y divide-slate-100">
              {unapplied_closed.map((r) => (
                <tr key={r.key} className="hover:bg-slate-50">
                  <td className="max-w-[200px] px-2.5 py-2 align-top">
                    <div className="font-medium text-slate-700">{r.company}</div>
                    {renderDocChips(r)}
                  </td>
                  <td className="max-w-[220px] px-2 py-2 align-top">
                    <button
                      type="button"
                      onClick={() => onOpenJd(r)}
                      className="cursor-pointer text-left text-slate-600 hover:text-blue-700 hover:underline"
                    >
                      {r.role}
                    </button>
                  </td>
                  <td className="px-2 py-2 align-top">{renderCtcCell(r, true)}</td>
                  <td className="px-2.5 py-2 text-right align-top">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                      {r.deadline_badge}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Mobile Stacked Cards */}
          <div className="divide-y divide-slate-100 md:hidden">
            {unapplied_closed.map((r) => (
              <div key={r.key} className="p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-medium text-slate-700">{r.company}</div>
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                    {r.deadline_badge}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenJd(r)}
                  className="mt-1 cursor-pointer text-left text-xs text-slate-600 hover:text-blue-700 hover:underline"
                >
                  {r.role}
                </button>
                <div className="mt-1.5">{renderCtcCell(r, true)}</div>
                {renderDocChips(r)}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Withdraw Confirmation Dialog */}
      <Dialog.Root
        open={pendingWithdrawRole !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setPendingWithdrawRole(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px]" />
          <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[min(440px,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 bg-red-50 px-4 py-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                <Dialog.Title className="text-sm font-bold text-red-950">
                  Withdraw Application
                </Dialog.Title>
              </div>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close"
                  className="cursor-pointer rounded p-1 text-slate-400 hover:bg-red-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>

            {pendingWithdrawRole && (
              <>
                <div className="space-y-2 p-4 text-xs text-slate-700">
                  <Dialog.Description className="font-semibold text-slate-900">
                    Withdraw application for {pendingWithdrawRole.company} (
                    {pendingWithdrawRole.role})?
                  </Dialog.Description>
                  <p className="leading-relaxed text-slate-600">
                    This will cancel your current submission
                    {pendingWithdrawRole.applied_cv
                      ? ` (CV${pendingWithdrawRole.applied_cv})`
                      : ""}{" "}
                    on ERP. You can still re-apply with any CV before the deadline closes.
                  </p>
                </div>

                <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5">
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      className="cursor-pointer rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      Cancel
                    </button>
                  </Dialog.Close>
                  <button
                    type="button"
                    disabled={isWithdrawPending}
                    onClick={() => {
                      if (!pendingWithdrawRole || isWithdrawPending) return;
                      const roleToCancel = pendingWithdrawRole;
                      setPendingWithdrawRole(null);
                      onCancelRole(roleToCancel);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {isWithdrawPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Withdraw Application
                  </button>
                </div>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
};
