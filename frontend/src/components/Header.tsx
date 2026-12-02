import React from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  BookOpen,
  FileText,
  KeyRound,
  LogOut,
  Menu,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { CvNumber } from "../lib/erpParsers";
import { ERP_EXTENSION_STORE_URL, type ExtensionBridgeSnapshot } from "../lib/erpBridge";
import type { CvDiffSummary } from "../lib/matcherApi";

interface HeaderProps {
  rollno: string;
  stage: "uninitialized" | "otp_sent" | "authenticated";
  bridge: ExtensionBridgeSnapshot;
  hasSavedLogin: boolean;
  serverConsent: boolean | null;
  isRefreshing: boolean;
  lastSyncedAt?: number | null;
  cvDiffs?: CvDiffSummary | null;
  onOpenCv: (cv: CvNumber) => void;
  onOpenGuidelines?: () => void;
  onRefresh: () => void;
  onEditLogin: () => void;
  onOpenConsent: () => void;
  onLogout: () => void;
}

function formatSyncTime(timestampMs: number): string {
  const date = new Date(timestampMs);
  if (Number.isNaN(date.getTime())) return "";
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `Synced ${hours}:${minutes}`;
}

export const Header: React.FC<HeaderProps> = ({
  rollno,
  stage,
  bridge,
  hasSavedLogin,
  serverConsent,
  isRefreshing,
  lastSyncedAt,
  cvDiffs,
  onOpenCv,
  onOpenGuidelines,
  onRefresh,
  onEditLogin,
  onOpenConsent,
  onLogout,
}) => {
  const isAuthenticated = stage === "authenticated";

  const getCvDiffText = (cv: CvNumber): string => {
    if (!cvDiffs) return "";
    return cv === 1 ? cvDiffs.cv1 : cv === 2 ? cvDiffs.cv2 : cvDiffs.cv3;
  };

  const syncedLabel =
    isAuthenticated && typeof lastSyncedAt === "number" && lastSyncedAt > 0
      ? formatSyncTime(lastSyncedAt)
      : "";

  return (
    <header className="sticky top-0 z-40 flex items-center justify-between gap-2 border-b-2 border-amber-500 bg-[#0b1f3a] px-2.5 py-1.5 text-white sm:gap-3 sm:px-3">
      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        <span className="shrink-0 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-extrabold text-[#0b1f3a]">
          CDC
        </span>
        <strong className="truncate text-[12px] font-bold tracking-tight sm:text-[13px]">
          Placement 2026–27
        </strong>
        {rollno && (
          <span
            className="max-w-[74px] truncate text-[11px] text-slate-300 sm:max-w-none sm:text-xs"
            title={rollno}
          >
            {rollno}
          </span>
        )}
        {syncedLabel && (
          <span className="hidden whitespace-nowrap text-[11px] text-slate-300/80 sm:inline">
            · {syncedLabel}
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
        <span
          className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase sm:px-2 ${
            isAuthenticated
              ? "bg-green-100 text-green-800"
              : stage === "otp_sent"
              ? "bg-amber-100 text-amber-800"
              : "bg-red-100 text-red-800"
          }`}
        >
          {isAuthenticated ? "On" : stage === "otp_sent" ? "OTP" : "Off"}
        </span>

        {bridge.status === "connected" ? (
          <span
            title={`Extension ${bridge.version ?? ""}`.trim()}
            className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-800 sm:px-2"
          >
            <span className="sm:hidden">Ext</span>
            <span className="hidden sm:inline">Extension {bridge.version}</span>
          </span>
        ) : bridge.status === "checking" ? (
          <span
            title="Checking ERP bridge extension"
            className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-700 sm:px-2"
          >
            <span className="sm:hidden">Ext…</span>
            <span className="hidden sm:inline">Extension…</span>
          </span>
        ) : (
          <a
            href={ERP_EXTENSION_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            title={
              bridge.status === "outdated"
                ? "Update ERP bridge extension"
                : "Install ERP bridge extension"
            }
            className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-900 hover:bg-amber-200 sm:px-2"
          >
            <span className="sm:hidden">
              {bridge.status === "outdated" ? "Update" : "Install"}
            </span>
            <span className="hidden sm:inline">
              {bridge.status === "outdated" ? "Update extension" : "Install extension"}
            </span>
          </a>
        )}

        {isAuthenticated && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label="Refresh placement data"
            title="Refresh placement data"
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-white/20 bg-white/10 px-2 py-1 text-[11px] font-bold text-white hover:bg-white/20 disabled:opacity-50 sm:py-0.5"
          >
            <RefreshCw className={`h-3 w-3 ${isRefreshing ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        )}

        {/* Desktop actions */}
        <div className="hidden md:flex md:items-center md:gap-1.5">
          {isAuthenticated && (
            <div className="flex items-center gap-1">
              {([1, 2, 3] as CvNumber[]).map((cv) => {
                const diff = getCvDiffText(cv);
                return (
                  <div key={cv} className="group relative">
                    <button
                      type="button"
                      onClick={() => onOpenCv(cv)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded border border-white/20 bg-white/10 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-amber-400"
                      aria-label={diff ? `Preview CV ${cv}: ${diff}` : `Preview CV ${cv}`}
                      title={diff ? `CV${cv}: ${diff}` : `Preview CV ${cv}`}
                    >
                      <FileText className="h-3 w-3" />
                      CV{cv}
                    </button>
                    {diff && (
                      <div
                        role="tooltip"
                        className="pointer-events-none invisible absolute right-0 top-full z-50 mt-1.5 w-64 rounded-md border border-slate-700 bg-slate-900 p-2 text-[11px] leading-snug text-slate-100 opacity-0 shadow-xl transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100"
                      >
                        <div className="font-bold text-amber-300">CV{cv} Profile Focus</div>
                        <div className="mt-0.5 text-slate-200">{diff}</div>
                      </div>
                    )}
                  </div>
                );
              })}
              {onOpenGuidelines && (
                <button
                  type="button"
                  onClick={onOpenGuidelines}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-white/20 bg-white/10 px-2 py-0.5 text-[11px] font-bold text-slate-200 hover:bg-white/20"
                  title="View official CDC Placement Guidelines PDF"
                >
                  <BookOpen className="h-3 w-3" />
                  <span>Guidelines</span>
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onOpenConsent}
            className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-bold ${
              serverConsent
                ? "border-emerald-400/40 bg-emerald-500/20 text-emerald-100"
                : "border-white/20 bg-white/10 text-slate-200 hover:bg-white/20"
            }`}
            title="Configure permission for sending CV PDFs & JD tables to AI Matcher server"
          >
            <ShieldCheck className="h-3 w-3" />
            {serverConsent ? "AI Sync: On" : "AI Sync: Ask"}
          </button>

          {(hasSavedLogin || isAuthenticated) && (
            <button
              type="button"
              onClick={onEditLogin}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-white/20 bg-white/10 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-white/20"
            >
              <KeyRound className="h-3 w-3" />
              Edit login
            </button>
          )}

          {isAuthenticated && (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-white/20 bg-white/10 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-white/20"
            >
              <LogOut className="h-3 w-3" />
              Logout
            </button>
          )}
        </div>

        {/* Mobile menu */}
        <div className="md:hidden">
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                aria-label="Open menu"
                className="inline-flex cursor-pointer items-center gap-1 rounded border border-white/20 bg-white/10 px-2 py-1 text-[11px] font-bold text-white hover:bg-white/20"
              >
                <Menu className="h-3.5 w-3.5" />
                <span className="hidden min-[380px]:inline">Menu</span>
              </button>
            </DropdownMenu.Trigger>

            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={6}
                className="z-50 min-w-[230px] max-w-[calc(100vw-16px)] rounded-lg border border-slate-200 bg-white p-1.5 text-xs text-slate-800 shadow-xl"
              >
                {isAuthenticated && (
                  <>
                    {([1, 2, 3] as CvNumber[]).map((cv) => {
                      const diff = getCvDiffText(cv);
                      return (
                        <DropdownMenu.Item
                          key={cv}
                          onSelect={() => onOpenCv(cv)}
                          className="flex cursor-pointer items-start gap-2 rounded-md px-2.5 py-2 outline-none hover:bg-slate-100 focus:bg-slate-100"
                        >
                          <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700" />
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900">CV{cv}</div>
                            {diff && (
                              <div className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-slate-500">
                                {diff}
                              </div>
                            )}
                          </div>
                        </DropdownMenu.Item>
                      );
                    })}

                    {onOpenGuidelines && (
                      <DropdownMenu.Item
                        onSelect={onOpenGuidelines}
                        className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 font-semibold text-slate-800 outline-none hover:bg-slate-100 focus:bg-slate-100"
                      >
                        <BookOpen className="h-3.5 w-3.5 shrink-0 text-slate-600" />
                        <span>CDC Guidelines PDF</span>
                      </DropdownMenu.Item>
                    )}

                    <DropdownMenu.Separator className="my-1 h-px bg-slate-200" />
                  </>
                )}

                <DropdownMenu.Item
                  onSelect={onOpenConsent}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 font-semibold text-slate-800 outline-none hover:bg-slate-100 focus:bg-slate-100"
                >
                  <ShieldCheck
                    className={`h-3.5 w-3.5 shrink-0 ${
                      serverConsent ? "text-emerald-600" : "text-slate-500"
                    }`}
                  />
                  <span>{serverConsent ? "AI Sync: On" : "AI Sync: Ask"}</span>
                </DropdownMenu.Item>

                {(hasSavedLogin || isAuthenticated) && (
                  <DropdownMenu.Item
                    onSelect={onEditLogin}
                    className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 font-semibold text-slate-800 outline-none hover:bg-slate-100 focus:bg-slate-100"
                  >
                    <KeyRound className="h-3.5 w-3.5 shrink-0 text-slate-600" />
                    <span>Edit login</span>
                  </DropdownMenu.Item>
                )}

                {isAuthenticated && (
                  <DropdownMenu.Item
                    onSelect={onLogout}
                    className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 font-semibold text-red-700 outline-none hover:bg-red-50 focus:bg-red-50"
                  >
                    <LogOut className="h-3.5 w-3.5 shrink-0" />
                    <span>Logout</span>
                  </DropdownMenu.Item>
                )}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </div>
    </header>
  );
};
