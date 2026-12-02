import React from "react";
import {
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  Mail,
  ShieldCheck,
  AlertTriangle,
  Zap,
} from "lucide-react";
import { ERP_EXTENSION_STORE_URL, type ExtensionBridgeSnapshot } from "../lib/erpBridge";

export interface AuthOnboardingCardProps {
  stage: "uninitialized" | "otp_sent" | "authenticated";
  bridge: ExtensionBridgeSnapshot;
  resumingSession: boolean;
  hasSavedLogin: boolean;
  rollno: string;
  gmailAutoReady: boolean;
  gmailEmail: string;
  sendingOtp: boolean;
  verifyingOtp: boolean;
  readingGmailOtp: boolean;
  onSetupLogin: () => void;
  onSignIn: (opts?: { forceManual?: boolean }) => void;
}

export const AuthOnboardingCard: React.FC<AuthOnboardingCardProps> = ({
  stage,
  bridge,
  resumingSession,
  hasSavedLogin,
  rollno,
  gmailAutoReady,
  gmailEmail,
  sendingOtp,
  verifyingOtp,
  readingGmailOtp,
  onSetupLogin,
  onSignIn,
}) => {
  if (stage === "authenticated") {
    return null;
  }

  const bridgeReady = bridge.status === "connected";
  const busy = resumingSession || sendingOtp || readingGmailOtp || verifyingOtp;

  const extensionStatusLabel =
    bridge.status === "connected"
      ? bridge.version
        ? `Connected (v${bridge.version})`
        : "Connected"
      : bridge.status === "checking"
      ? "Checking…"
      : bridge.status === "outdated"
      ? "Update needed"
      : "Not installed";

  const extensionBadgeClass =
    bridge.status === "connected"
      ? "bg-emerald-100 text-emerald-800"
      : bridge.status === "checking"
      ? "bg-slate-100 text-slate-700"
      : "bg-amber-100 text-amber-900";

  return (
    <section
      aria-label="CDC ERP Sign-in Readiness"
      className="mx-auto my-4 max-w-2xl rounded-xl border border-slate-200 bg-white shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-[#0b1f3a] px-4 py-3 text-white rounded-t-xl">
        <div>
          <h1 className="text-sm font-bold tracking-tight">
            Sign in to IIT KGP CDC Placement
          </h1>
          <p className="mt-0.5 text-[11px] text-slate-300">
            Connect your browser directly to ERP to view open roles, JDs, and placement notices.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
          Direct browser-to-ERP · Credentials stay local
        </span>
      </div>

      {resumingSession ? (
        <div className="p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0b1f3a]">
            <Loader2 className="h-4 w-4 animate-spin text-blue-700" />
            <span>Checking active ERP session…</span>
          </div>
          <div className="mt-4 space-y-3 animate-pulse" aria-hidden="true">
            <div className="h-12 rounded-lg bg-slate-100" />
            <div className="h-12 rounded-lg bg-slate-100" />
            <div className="h-12 rounded-lg bg-slate-100" />
            <div className="h-9 w-40 rounded-md bg-slate-200" />
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4 p-4 sm:p-5">
          <ol className="flex flex-col gap-2.5">
            {/* Step 1: ERP Bridge Extension */}
            <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0b1f3a] text-[11px] font-bold text-white">
                  1
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      ERP Bridge Extension
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${extensionBadgeClass}`}
                    >
                      {bridge.status === "connected" ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : bridge.status === "checking" ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <AlertTriangle className="h-3 w-3" />
                      )}
                      {extensionStatusLabel}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    {bridge.status === "connected"
                      ? "Browser extension is active and ready to talk to erp.iitkgp.ac.in."
                      : bridge.status === "outdated"
                      ? "A newer extension version is required for ERP login and security questions."
                      : "Required Chrome extension that relays requests directly to ERP."}
                  </p>
                </div>
              </div>

              {(bridge.status === "missing" || bridge.status === "outdated") && (
                <a
                  href={ERP_EXTENSION_STORE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-950 hover:bg-amber-100"
                >
                  {bridge.status === "outdated" ? "Update extension" : "Install extension"}
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </li>

            {/* Step 2: Saved ERP Login */}
            <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0b1f3a] text-[11px] font-bold text-white">
                  2
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      Saved ERP Login
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        hasSavedLogin
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {hasSavedLogin ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <AlertTriangle className="h-3 w-3" />
                      )}
                      {hasSavedLogin ? `Saved for ${rollno}` : "Not configured yet"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    Roll number, ERP password, and security answers are stored only in this browser.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onSetupLogin}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
              >
                <KeyRound className="h-3 w-3" />
                Set up / Edit login
              </button>
            </li>

            {/* Step 3: Gmail Auto-OTP */}
            <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0b1f3a] text-[11px] font-bold text-white">
                  3
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      Gmail Auto-OTP
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        gmailAutoReady
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {gmailAutoReady && <CheckCircle2 className="h-3 w-3" />}
                      {gmailAutoReady
                        ? `Ready (${gmailEmail})`
                        : "Optional — manual 6-digit OTP works too"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    {gmailAutoReady
                      ? "Your OTP will be read automatically after requesting sign-in."
                      : "You can connect Gmail in Edit login or type the 6-digit ERP code manually."}
                  </p>
                </div>
              </div>
            </li>
          </ol>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
            {!hasSavedLogin ? (
              <>
                <p className="text-xs text-slate-600">
                  Add your roll number and security answers once to get started.
                </p>
                <button
                  type="button"
                  onClick={onSetupLogin}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-800"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Set up ERP Login
                </button>
              </>
            ) : stage === "otp_sent" ? (
              <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
                <div className="flex items-center gap-2 font-medium">
                  {readingGmailOtp || verifyingOtp ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-700" />
                  ) : (
                    <Mail className="h-4 w-4 shrink-0 text-amber-700" />
                  )}
                  <span>
                    {readingGmailOtp
                      ? `Waiting for the new ERP OTP email in ${gmailEmail}…`
                      : verifyingOtp
                      ? "Verifying OTP and opening CDC…"
                      : "Enter the 6-digit OTP in the bar above to finish opening CDC."}
                  </span>
                </div>
                {!readingGmailOtp && !verifyingOtp && (
                  <button
                    type="button"
                    onClick={() => onSignIn(gmailAutoReady ? undefined : { forceManual: true })}
                    disabled={!bridgeReady || busy}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-950 hover:bg-amber-100 disabled:opacity-50"
                  >
                    Resend OTP
                  </button>
                )}
              </div>
            ) : (
              <>
                <p className="text-xs text-slate-600">
                  {!bridgeReady
                    ? "Install or update the ERP bridge extension above to enable sign-in."
                    : gmailAutoReady
                    ? `Ready to sign in as ${rollno} with automatic Gmail OTP.`
                    : `Ready to send a 6-digit login OTP for ${rollno}.`}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {gmailAutoReady && (
                    <button
                      type="button"
                      onClick={() => onSignIn({ forceManual: true })}
                      disabled={!bridgeReady || busy}
                      className="cursor-pointer rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Manual OTP
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSignIn(gmailAutoReady ? undefined : { forceManual: true })}
                    disabled={!bridgeReady || busy}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-800 disabled:opacity-50"
                  >
                    {busy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : gmailAutoReady ? (
                      <Zap className="h-3.5 w-3.5" />
                    ) : (
                      <Mail className="h-3.5 w-3.5" />
                    )}
                    {sendingOtp
                      ? "Sending OTP…"
                      : readingGmailOtp
                      ? "Reading Gmail…"
                      : verifyingOtp
                      ? "Opening CDC…"
                      : gmailAutoReady
                      ? "Sign in to CDC"
                      : "Send OTP"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
