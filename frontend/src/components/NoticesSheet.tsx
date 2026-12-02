import React, { useMemo, useState } from "react";
import {
  Check,
  CheckCheck,
  CheckCircle2,
  Copy,
  FileText,
  Paperclip,
  RotateCcw,
  Search,
  Users,
  X,
} from "lucide-react";
import {
  CompanyRole,
  PlacementNotice,
  doesNoticeMatchCompany,
  extractKgpRollNumbers,
  isKgpRollNumber,
  splitGluedUrl,
} from "../lib/erpParsers";
import type { ErpAttachmentRequest } from "../lib/erpBridge";

type NoticeQuickFilter =
  | "all"
  | "unread"
  | "attachments"
  | "applied"
  | "shortlist"
  | "interview"
  | "test";

export interface NoticesSheetProps {
  notices: PlacementNotice[];
  companies: CompanyRole[];
  readIds: Set<string>;
  userRollno?: string;
  externalSearch?: string;
  onClearExternalSearch?: () => void;
  onMarkRead: (id: string) => void;
  onMarkUnread?: (id: string) => void;
  onMarkAllRead: () => void;
  onOpenAttachment: (req: ErpAttachmentRequest) => void;
  onOpenRole?: (role: CompanyRole) => void;
}

const INLINE_TOKEN_RE = /(https?:\/\/[^\s<>"']+)|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*)/g;
const LABEL_LINE_RE =
  /^(Registration Link(?: for [^:\n]+)?|Additional Details Form|Application Link|Assessment Link|Test Link|Join link|Form link|Google Form|Meeting link|Webinar number|Webinar password|Session number|Session password|Meeting ID|Reporting Time|Passcode|Password|Deadline|Venue|Note|POC|Mode|Link|PFA|PFB)\s*[:：]\s*(.*)$/i;
const STUDENT_DASH_ROLL_RE = /^(?:(\d{1,3}\.)\s+)?(.+?)\s*[-–—]\s*(\d{2}[A-Z]{2}\d[A-Z0-9]{2}\d{2})$/;
const STUDENT_SPACE_ROLL_RE = /^(\d{1,3}\.)\s+([A-Za-z][A-Za-z.\s]{1,50}?)\s+(\d{2}[A-Z]{2}\d[A-Z0-9]{2}\d{2})$/;

function categoryPillClass(category: string): string {
  const low = (category || "").toLowerCase();
  if (low.includes("shortlist") || low.includes("selection") || low.includes("offer")) {
    return "border border-emerald-200 bg-emerald-50 text-emerald-800";
  }
  if (low.includes("interview") || low.includes("gd") || low.includes("schedule")) {
    return "border border-amber-200 bg-amber-50 text-amber-900";
  }
  if (low.includes("test") || low.includes("assessment") || low.includes("coding")) {
    return "border border-purple-200 bg-purple-50 text-purple-800";
  }
  if (low.includes("ppt") || low.includes("workshop") || low.includes("talk")) {
    return "border border-sky-200 bg-sky-50 text-sky-800";
  }
  if (low.includes("urgent") || low.includes("deadline")) {
    return "border border-red-200 bg-red-50 text-red-700";
  }
  return "bg-slate-100 text-slate-700";
}

function renderInlineText(text: string, keyPrefix: string, normalizedUserRoll: string): React.ReactNode {
  if (!text) return null;
  const parts: React.ReactNode[] = [];
  let lastIdx = 0;
  const re = new RegExp(INLINE_TOKEN_RE.source, "g");
  let match: RegExpExecArray | null;

  const pushPlainWithRollHighlight = (segment: string, segKey: string) => {
    if (!segment) return;
    if (!normalizedUserRoll) {
      parts.push(<React.Fragment key={segKey}>{segment}</React.Fragment>);
      return;
    }
    const idx = segment.toUpperCase().indexOf(normalizedUserRoll);
    if (idx < 0) {
      parts.push(<React.Fragment key={segKey}>{segment}</React.Fragment>);
      return;
    }
    const before = segment.slice(0, idx);
    const hit = segment.slice(idx, idx + normalizedUserRoll.length);
    const after = segment.slice(idx + normalizedUserRoll.length);
    parts.push(
      <React.Fragment key={segKey}>
        {before}
        <mark className="rounded bg-emerald-200 px-1 py-0.2 font-mono font-bold text-emerald-950">
          {hit}
        </mark>
        {after}
      </React.Fragment>
    );
  };

  while ((match = re.exec(text)) !== null) {
    if (match.index > lastIdx) {
      pushPlainWithRollHighlight(text.slice(lastIdx, match.index), `${keyPrefix}-t-${lastIdx}`);
    }
    const token = match[0];
    if (match[1]) {
      const { url, tail } = splitGluedUrl(token);
      if (/^https?:\/\//i.test(url)) {
        parts.push(
          <a
            key={`${keyPrefix}-u-${match.index}`}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="font-medium break-all text-blue-700 underline hover:text-blue-900"
          >
            {url}
          </a>
        );
      } else {
        pushPlainWithRollHighlight(url, `${keyPrefix}-u-plain-${match.index}`);
      }
      if (tail) {
        pushPlainWithRollHighlight(tail, `${keyPrefix}-u-tail-${match.index}`);
      }
    } else if (match[2]) {
      parts.push(
        <strong key={`${keyPrefix}-b-${match.index}`} className="font-bold text-slate-900">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (match[3]) {
      parts.push(
        <em key={`${keyPrefix}-i-${match.index}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIdx = re.lastIndex;
  }

  if (lastIdx < text.length) {
    pushPlainWithRollHighlight(text.slice(lastIdx), `${keyPrefix}-tail`);
  }
  return parts;
}

const RollNumberGrid: React.FC<{
  rolls: string[];
  normalizedUserRoll: string;
}> = ({ rolls, normalizedUserRoll }) => {
  const [copied, setCopied] = useState(false);
  const userInList = Boolean(
    normalizedUserRoll && rolls.some((r) => r.toUpperCase() === normalizedUserRoll)
  );

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(rolls.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <div
      className="my-1.5 rounded-md border border-slate-200 bg-white p-2"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-100 pb-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-700">
            <Users className="h-3 w-3 text-slate-500" />
            Roll Numbers ({rolls.length})
          </span>
          {userInList && (
            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-800">
              Your roll is listed
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 hover:border-blue-300 hover:text-blue-700"
          title="Copy all roll numbers"
        >
          {copied ? <Check className="h-2.5 w-2.5 text-emerald-600" /> : <Copy className="h-2.5 w-2.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {rolls.map((roll, idx) => {
          const isMine = Boolean(normalizedUserRoll && roll.toUpperCase() === normalizedUserRoll);
          return (
            <span
              key={`${roll}-${idx}`}
              className={`rounded border px-2 py-0.5 font-mono text-[11px] font-semibold select-all ${
                isMine
                  ? "border-emerald-400 bg-emerald-100 text-emerald-950 ring-1 ring-emerald-400"
                  : "border-slate-200 bg-slate-50 text-slate-800"
              }`}
            >
              {roll}
            </span>
          );
        })}
      </div>
    </div>
  );
};

interface StudentRow {
  serial?: string;
  name: string;
  roll: string;
}

function parseStudentRow(line: string): StudentRow | null {
  const dash = line.match(STUDENT_DASH_ROLL_RE);
  if (dash) {
    return { serial: dash[1], name: dash[2].trim(), roll: dash[3] };
  }
  const space = line.match(STUDENT_SPACE_ROLL_RE);
  if (space) {
    return { serial: space[1], name: space[2].trim(), roll: space[3] };
  }
  return null;
}

const NoticeBody: React.FC<{
  text: string;
  normalizedUserRoll: string;
}> = ({ text, normalizedUserRoll }) => {
  if (!text) {
    return <p className="italic text-slate-400">No notice text.</p>;
  }

  const lines = text.split("\n");
  const blocks: React.ReactNode[] = [];
  let rollBuffer: string[] = [];
  let studentBuffer: StudentRow[] = [];
  let bulletBuffer: string[] = [];

  const flushRolls = (keyPrefix: string) => {
    if (rollBuffer.length === 0) return;
    if (rollBuffer.length >= 2) {
      blocks.push(
        <RollNumberGrid
          key={`${keyPrefix}-rolls`}
          rolls={rollBuffer}
          normalizedUserRoll={normalizedUserRoll}
        />
      );
    } else {
      const only = rollBuffer[0];
      const isMine = Boolean(normalizedUserRoll && only.toUpperCase() === normalizedUserRoll);
      blocks.push(
        <p key={`${keyPrefix}-roll1`} className="my-0.5">
          <span
            className={`inline-block rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${
              isMine
                ? "border-emerald-400 bg-emerald-100 text-emerald-950"
                : "border-slate-200 bg-white text-slate-800"
            }`}
          >
            {only}
          </span>
        </p>
      );
    }
    rollBuffer = [];
  };

  const flushStudents = (keyPrefix: string) => {
    if (studentBuffer.length === 0) return;
    blocks.push(
      <div
        key={`${keyPrefix}-students`}
        className="my-1.5 divide-y divide-slate-100 rounded-md border border-slate-200 bg-white"
      >
        {studentBuffer.map((row, idx) => {
          const isMine = Boolean(
            normalizedUserRoll && row.roll.toUpperCase() === normalizedUserRoll
          );
          return (
            <div
              key={`${row.roll}-${idx}`}
              className={`flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 px-2.5 py-1 ${
                isMine ? "bg-emerald-50/80" : ""
              }`}
            >
              <span className="min-w-0 text-[11.5px] font-medium text-slate-900">
                {row.serial && (
                  <span className="mr-1.5 font-mono text-[10.5px] text-slate-400">
                    {row.serial}
                  </span>
                )}
                {row.name}
              </span>
              <span
                className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10.5px] font-semibold select-all ${
                  isMine
                    ? "border-emerald-400 bg-emerald-100 text-emerald-950 ring-1 ring-emerald-400"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                {row.roll}
              </span>
            </div>
          );
        })}
      </div>
    );
    studentBuffer = [];
  };

  const flushBullets = (keyPrefix: string) => {
    if (bulletBuffer.length === 0) return;
    blocks.push(
      <ul key={`${keyPrefix}-ul`} className="my-1 list-disc space-y-0.5 pl-4">
        {bulletBuffer.map((item, idx) => (
          <li key={idx} className="break-words [overflow-wrap:anywhere]">
            {renderInlineText(item, `${keyPrefix}-b${idx}`, normalizedUserRoll)}
          </li>
        ))}
      </ul>
    );
    bulletBuffer = [];
  };

  const flushAll = (keyPrefix: string) => {
    flushRolls(keyPrefix);
    flushStudents(keyPrefix);
    flushBullets(keyPrefix);
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    const key = `ln-${idx}`;

    if (!line) {
      flushAll(key);
      return;
    }

    if (isKgpRollNumber(line)) {
      flushStudents(key);
      flushBullets(key);
      rollBuffer.push(line);
      return;
    }

    const student = parseStudentRow(line);
    if (student) {
      flushRolls(key);
      flushBullets(key);
      studentBuffer.push(student);
      return;
    }

    const bulletMatch = line.match(/^(?:•|\*)\s+(.*)$/);
    if (bulletMatch) {
      flushRolls(key);
      flushStudents(key);
      bulletBuffer.push(bulletMatch[1]);
      return;
    }

    flushAll(key);

    const labelMatch = line.match(LABEL_LINE_RE);
    if (labelMatch) {
      const label = labelMatch[1].replace(/\s+/g, " ");
      const rest = (labelMatch[2] || "").trim();
      blocks.push(
        <p key={key} className="my-1 break-words [overflow-wrap:anywhere]">
          <span className="font-bold text-slate-900">{label}:</span>
          {rest ? <> {renderInlineText(rest, key, normalizedUserRoll)}</> : null}
        </p>
      );
      return;
    }

    blocks.push(
      <p key={key} className="my-0.5 break-words [overflow-wrap:anywhere]">
        {renderInlineText(line, key, normalizedUserRoll)}
      </p>
    );
  });

  flushAll("end");
  return <>{blocks}</>;
};

function matchesCategoryFilter(category: string, filter: "shortlist" | "interview" | "test"): boolean {
  const low = (category || "").toLowerCase();
  if (filter === "shortlist") return low.includes("shortlist");
  if (filter === "interview") return low.includes("interview");
  return low.includes("test") || low.includes("assessment") || low.includes("coding");
}

export const NoticesSheet: React.FC<NoticesSheetProps> = ({
  notices,
  companies,
  readIds,
  userRollno,
  externalSearch,
  onClearExternalSearch,
  onMarkRead,
  onMarkUnread,
  onMarkAllRead,
  onOpenAttachment,
  onOpenRole,
}) => {
  const [search, setSearch] = useState("");
  const [quickFilter, setQuickFilter] = useState<NoticeQuickFilter>("all");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  const normalizedUserRoll = (userRollno || "").trim().toUpperCase();
  const activeSearch = externalSearch !== undefined && externalSearch !== "" ? externalSearch : search;

  const appliedCompanies = useMemo(
    () => companies.filter((c) => c.applied),
    [companies]
  );

  const matchedAppliedByNoticeId = useMemo(() => {
    const map = new Map<string, CompanyRole>();
    if (appliedCompanies.length === 0) return map;
    for (const n of notices) {
      const hit = appliedCompanies.find((c) => doesNoticeMatchCompany(n.company, c.company));
      if (hit) map.set(String(n.id), hit);
    }
    return map;
  }, [notices, appliedCompanies]);

  const unreadCount = useMemo(
    () => notices.filter((n) => !readIds.has(String(n.id))).length,
    [notices, readIds]
  );
  const attachmentCount = useMemo(
    () => notices.filter((n) => n.has_attachment).length,
    [notices]
  );
  const appliedNoticeCount = matchedAppliedByNoticeId.size;

  const categoryChips = useMemo(() => {
    const specs: Array<{ id: "shortlist" | "interview" | "test"; label: string }> = [
      { id: "shortlist", label: "Shortlist" },
      { id: "interview", label: "Interview" },
      { id: "test", label: "Test" },
    ];
    return specs
      .map((spec) => ({
        ...spec,
        count: notices.filter((n) => matchesCategoryFilter(n.category, spec.id)).length,
      }))
      .filter((chip) => chip.count > 0);
  }, [notices]);

  const filtered = useMemo(() => {
    const q = activeSearch.trim().toLowerCase();
    return notices.filter((n) => {
      const idStr = String(n.id);
      if (quickFilter === "unread" && readIds.has(idStr)) return false;
      if (quickFilter === "attachments" && !n.has_attachment) return false;
      if (quickFilter === "applied" && !matchedAppliedByNoticeId.has(idStr)) return false;
      if (
        (quickFilter === "shortlist" ||
          quickFilter === "interview" ||
          quickFilter === "test") &&
        !matchesCategoryFilter(n.category, quickFilter)
      ) {
        return false;
      }

      if (!q) return true;
      return (
        n.company.toLowerCase().includes(q) ||
        n.category.toLowerCase().includes(q) ||
        n.notice.toLowerCase().includes(q) ||
        doesNoticeMatchCompany(n.company, q)
      );
    });
  }, [notices, activeSearch, quickFilter, readIds, matchedAppliedByNoticeId]);

  const toggleExpand = (n: PlacementNotice) => {
    if (typeof window !== "undefined") {
      const sel = window.getSelection?.()?.toString().trim();
      if (sel) return;
    }
    const id = String(n.id);
    onMarkRead(id);
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs">
      {/* Search + Mark All Read */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
        <div className="relative min-w-[170px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={activeSearch}
            onChange={(e) => {
              if (externalSearch && onClearExternalSearch) onClearExternalSearch();
              setSearch(e.target.value);
            }}
            placeholder={`Search ${notices.length} placement notices…`}
            className="w-full rounded-md border border-slate-300 bg-white py-1 pr-7 pl-8 text-xs focus:border-blue-600 focus:outline-none"
          />
          {activeSearch && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                onClearExternalSearch?.();
              }}
              aria-label="Clear notice filter"
              className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onMarkAllRead}
          disabled={unreadCount === 0}
          className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-blue-600 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <CheckCheck className="h-3.5 w-3.5" />
          Mark all read {unreadCount > 0 ? `(${unreadCount})` : ""}
        </button>
      </div>

      {/* Quick Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-white px-3 py-1.5">
        {(
          [
            { id: "all", label: `All (${notices.length})` },
            { id: "unread", label: `Unread (${unreadCount})` },
            { id: "attachments", label: `With File (${attachmentCount})` },
            { id: "applied", label: `My Applied (${appliedNoticeCount})` },
          ] as Array<{ id: NoticeQuickFilter; label: string }>
        ).map((pill) => {
          const active = quickFilter === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => setQuickFilter(pill.id)}
              className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${
                active
                  ? "bg-blue-700 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {pill.id === "attachments" && (
                <Paperclip className="mr-1 inline h-2.5 w-2.5 -translate-y-[0.5px]" />
              )}
              {pill.label}
            </button>
          );
        })}

        {categoryChips.length > 0 && (
          <>
            <span className="mx-0.5 h-3.5 w-px bg-slate-200" aria-hidden="true" />
            {categoryChips.map((chip) => {
              const active = quickFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setQuickFilter(active ? "all" : chip.id)}
                  className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${
                    active
                      ? "bg-blue-700 text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {chip.label} ({chip.count})
                </button>
              );
            })}
          </>
        )}
      </div>

      {/* External Company Filter Banner */}
      {externalSearch && externalSearch.trim() !== "" && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50/90 px-3 py-1.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-900">
            Filtered by company:{" "}
            <span className="rounded bg-amber-100 px-1.5 py-0.5 font-bold text-amber-950">
              {externalSearch.trim()}
            </span>
          </span>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              onClearExternalSearch?.();
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-amber-300 bg-white px-2.5 py-0.5 text-[11px] font-bold text-amber-900 transition hover:border-amber-500 hover:bg-amber-100"
          >
            Clear filter ×
          </button>
        </div>
      )}

      {filtered.length > 0 ? (
        <div className="divide-y divide-slate-100">
          {filtered.map((n) => {
            const idStr = String(n.id);
            const isUnread = !readIds.has(idStr);
            const isExpanded = expandedIds.has(idStr);
            const matchedApplied = matchedAppliedByNoticeId.get(idStr);
            const noticeRolls = extractKgpRollNumbers(n.notice);
            const userIsListed = Boolean(
              normalizedUserRoll && noticeRolls.some((r) => r.toUpperCase() === normalizedUserRoll)
            );

            return (
              <div
                key={`${idStr}-${n.n}`}
                onClick={() => toggleExpand(n)}
                className={`cursor-pointer px-3 py-2.5 transition-colors hover:bg-slate-50 ${
                  matchedApplied
                    ? "border-l-[3px] border-l-emerald-600 bg-emerald-50/20"
                    : isUnread
                      ? "border-l-[3px] border-l-blue-700 bg-blue-50/20"
                      : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    {isUnread && (
                      <span
                        className="h-2 w-2 shrink-0 rounded-full bg-blue-700"
                        title="Unread notice"
                      />
                    )}
                    <span className="text-xs font-bold text-slate-900">{n.company}</span>
                    {matchedApplied &&
                      (onOpenRole ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenRole(matchedApplied);
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[9.5px] font-extrabold text-emerald-800 transition hover:bg-emerald-200 hover:text-emerald-950"
                          title={`Open JD for ${matchedApplied.company} (${matchedApplied.role})`}
                        >
                          <CheckCircle2 className="h-2.5 w-2.5" />
                          <span>
                            Applied
                            {matchedApplied.applied_cv ? ` · CV${matchedApplied.applied_cv}` : ""}
                          </span>
                          <span className="border-l border-emerald-300 pl-1 text-[9px] font-bold underline decoration-emerald-600/70">
                            View JD
                          </span>
                        </button>
                      ) : (
                        <span
                          className="inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[9.5px] font-extrabold text-emerald-800"
                          title={`You applied to ${matchedApplied.company} (${matchedApplied.role})`}
                        >
                          <CheckCircle2 className="h-2.5 w-2.5" />
                          Applied
                          {matchedApplied.applied_cv ? ` · CV${matchedApplied.applied_cv}` : ""}
                        </span>
                      ))}
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${categoryPillClass(
                        n.category
                      )}`}
                    >
                      {n.category}
                    </span>
                    {userIsListed && (
                      <span
                        className="inline-flex items-center gap-0.5 rounded border border-emerald-300 bg-emerald-100 px-1.5 py-0.5 text-[9.5px] font-extrabold text-emerald-900"
                        title={`Your roll number (${normalizedUserRoll}) appears in this notice`}
                      >
                        You&apos;re listed
                      </span>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {n.has_attachment && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMarkRead(idStr);
                          onOpenAttachment({
                            kind: "NOTICE",
                            id: idStr,
                            year: n.attachment_year,
                            title: `${n.company} — ${n.category}`,
                            subtitle: `Placement Notice #${idStr}${n.when ? ` · ${n.when}` : ""}`,
                            filenameStem: `Notice_${idStr}_${n.company}_${n.category}`,
                          });
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-blue-300 bg-blue-50 px-2 py-0.5 text-[10px] font-extrabold text-blue-800 shadow-2xs transition hover:border-blue-600 hover:bg-blue-700 hover:text-white"
                        title="Preview & download official notice attachment from ERP"
                      >
                        <FileText className="h-3 w-3" />
                        Attachment
                      </button>
                    )}
                    <span className="text-[10.5px] whitespace-nowrap text-slate-400">{n.when}</span>
                  </div>
                </div>

                {isExpanded ? (
                  <div className="mt-1.5 min-w-0 overflow-hidden rounded-md border border-slate-200 bg-slate-50/90 p-2.5 text-xs leading-relaxed text-slate-800 [overflow-wrap:anywhere]">
                    <NoticeBody text={n.notice} normalizedUserRoll={normalizedUserRoll} />
                    {onMarkUnread && (
                      <div className="mt-2 flex items-center justify-end border-t border-slate-200/80 pt-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onMarkUnread(idStr);
                            setExpandedIds((prev) => {
                              const next = new Set(prev);
                              next.delete(idStr);
                              return next;
                            });
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10.5px] font-semibold text-slate-600 transition hover:border-blue-400 hover:text-blue-700"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Mark unread
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="mt-1 line-clamp-2 break-words text-xs text-slate-600 [overflow-wrap:anywhere]">
                    {n.preview}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="px-3 py-6 text-center text-xs text-slate-400">
          No placement notices match the current filter.
        </div>
      )}
    </div>
  );
};
