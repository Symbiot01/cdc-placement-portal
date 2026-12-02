import React, { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Eye, EyeOff, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { LoginProfile, SecuritySlot, normalizeQuestion } from "../lib/erpParsers";
import { ERP_EXTENSION_STORE_URL } from "../lib/erpBridge";
import { GmailOtpAccount, loadRememberSecretsPreference, padSlots } from "../lib/storage";
import { GmailOtpSettings } from "./GmailOtpSettings";

interface LoginModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialProfile: LoginProfile;
  onFetchQuestions: (rollno: string) => Promise<string[]>;
  onSaveProfile: (profile: LoginProfile, rememberSecrets: boolean) => void;
  onSaveAndLogin?: (profile: LoginProfile, rememberSecrets: boolean) => void;
  gmailAccount: GmailOtpAccount;
  onGmailAccountChange: (account: GmailOtpAccount) => void;
  bridgeReady: boolean;
}

function getSlotStatus(slot: SecuritySlot): {
  label: "Ready" | "Skipped" | "Needs answer";
  badgeClass: string;
} {
  if (!slot.use) {
    return {
      label: "Skipped",
      badgeClass: "bg-slate-200 text-slate-700",
    };
  }
  if (slot.question.trim() !== "" && slot.answer.trim() !== "") {
    return {
      label: "Ready",
      badgeClass: "bg-emerald-100 text-emerald-800",
    };
  }
  return {
    label: "Needs answer",
    badgeClass: "bg-amber-100 text-amber-900",
  };
}

export const LoginModal: React.FC<LoginModalProps> = ({
  open,
  onOpenChange,
  initialProfile,
  onFetchQuestions,
  onSaveProfile,
  onSaveAndLogin,
  gmailAccount,
  onGmailAccountChange,
  bridgeReady,
}) => {
  const [rollno, setRollno] = useState(initialProfile.rollno);
  const [password, setPassword] = useState(initialProfile.password);
  const [slots, setSlots] = useState<[SecuritySlot, SecuritySlot, SecuritySlot]>(() =>
    padSlots(initialProfile.slots)
  );
  const [rememberSecrets, setRememberSecrets] = useState<boolean>(() =>
    loadRememberSecretsPreference()
  );
  const [fetching, setFetching] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showAnswers, setShowAnswers] = useState<[boolean, boolean, boolean]>([
    false,
    false,
    false,
  ]);

  useEffect(() => {
    if (open) {
      setRollno(initialProfile.rollno);
      setPassword(initialProfile.password);
      setSlots(padSlots(initialProfile.slots));
      setRememberSecrets(loadRememberSecretsPreference());
      setShowPassword(false);
      setShowAnswers([false, false, false]);
    }
  }, [open, initialProfile]);

  const toggleAnswerVisibility = (index: 0 | 1 | 2) => {
    setShowAnswers((prev) => {
      const next: [boolean, boolean, boolean] = [prev[0], prev[1], prev[2]];
      next[index] = !next[index];
      return next;
    });
  };

  const handleFetch = async () => {
    const cleanRoll = rollno.trim();
    if (!cleanRoll) {
      toast.error("Enter a roll number first.");
      return;
    }
    setFetching(true);
    try {
      const questions = await onFetchQuestions(cleanRoll);
      if (questions.length < 3) {
        throw new Error("ERP did not return all 3 security questions.");
      }
      const nextSlots = questions.slice(0, 3).map((q) => {
        const cleanQ = normalizeQuestion(q);
        const existing = slots.find(
          (s) => normalizeQuestion(s.question).toLowerCase() === cleanQ.toLowerCase()
        );
        return {
          question: cleanQ,
          answer: existing ? existing.answer : "",
          use: existing ? existing.use : true,
        };
      });
      setSlots(padSlots(nextSlots));
      toast.success("Fetched all 3 security questions from ERP.");
    } catch (err: any) {
      toast.error(`Question fetch failed: ${err?.message || String(err)}`);
    } finally {
      setFetching(false);
    }
  };

  const updateSlot = (index: 0 | 1 | 2, patch: Partial<SecuritySlot>) => {
    setSlots((prev) => {
      const copy: [SecuritySlot, SecuritySlot, SecuritySlot] = [
        { ...prev[0] },
        { ...prev[1] },
        { ...prev[2] },
      ];
      copy[index] = { ...copy[index], ...patch };
      return copy;
    });
  };

  const buildValidatedProfile = (): LoginProfile | null => {
    const cleanRoll = rollno.trim();
    if (!cleanRoll || !password) {
      toast.error("Roll number and password are required.");
      return null;
    }
    if (slots.filter((s) => s.question.trim() !== "").length < 3) {
      toast.error("Fetch all 3 security questions first.");
      return null;
    }
    if (!slots.some((s) => s.use && s.answer.trim() !== "")) {
      toast.error("At least one question must be marked Use and have an answer.");
      return null;
    }
    const missing = slots.find((s) => s.use && s.question.trim() !== "" && !s.answer.trim());
    if (missing) {
      toast.error("A used question has no answer. Fill it or uncheck Use to skip it at login.");
      return null;
    }
    return {
      rollno: cleanRoll,
      password,
      slots,
    };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const built = buildValidatedProfile();
    if (!built) return;
    onSaveProfile(built, rememberSecrets);
    onOpenChange(false);
    toast.success(
      rememberSecrets
        ? "Login saved across browser restarts on this device."
        : "Login saved for this browser session (cleared when browser closes)."
    );
  };

  const handleSaveAndOpenCdc = () => {
    const built = buildValidatedProfile();
    if (!built) return;
    onOpenChange(false);
    if (onSaveAndLogin) {
      onSaveAndLogin(built, rememberSecrets);
      return;
    }
    onSaveProfile(built, rememberSecrets);
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/50" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[92vh] w-[min(560px,96vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg bg-white shadow-xl">
          <div className="flex items-start justify-between bg-[#12305a] px-4 py-2.5 text-white">
            <div>
              <Dialog.Title className="text-sm font-bold">Edit ERP Login</Dialog.Title>
              <Dialog.Description className="text-[11px] text-blue-200">
                100% Local Browser Storage (Never sent to server)
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Close Edit ERP Login"
              className="cursor-pointer text-white/80 hover:text-white"
            >
              <X className="h-5 w-5" />
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-3 p-4">
            <GmailOtpSettings account={gmailAccount} onAccountChange={onGmailAccountChange} />

            <div className="flex flex-col gap-1">
              <label
                htmlFor="erp-rollno-input"
                className="text-[10px] font-bold uppercase tracking-wider text-slate-500"
              >
                Roll Number
              </label>
              <div className="flex gap-1.5">
                <input
                  id="erp-rollno-input"
                  type="text"
                  value={rollno}
                  onChange={(e) => setRollno(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleFetch();
                    }
                  }}
                  placeholder="e.g. 22XX10001"
                  required
                  autoComplete="username"
                  className="flex-1 rounded border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                />
                <button
                  type="button"
                  onClick={handleFetch}
                  disabled={!bridgeReady || fetching}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${fetching ? "animate-spin" : ""}`} />
                  {fetching ? "Fetching…" : "Fetch questions"}
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="erp-password-input"
                className="text-[10px] font-bold uppercase tracking-wider text-slate-500"
              >
                ERP Password
              </label>
              <div className="relative flex items-center">
                <input
                  id="erp-password-input"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="ERP password"
                  required
                  autoComplete="current-password"
                  className="w-full rounded border border-slate-300 py-1.5 pl-2.5 pr-9 text-xs font-semibold text-slate-900"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide ERP password" : "Show ERP password"}
                  aria-pressed={showPassword}
                  className="absolute right-1.5 cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  {showPassword ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            {!bridgeReady && (
              <p className="text-xs leading-relaxed text-amber-900">
                Fetch questions needs the ERP bridge.{" "}
                <a
                  href={ERP_EXTENSION_STORE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold underline"
                >
                  Install or update it
                </a>
                , allow it on this site, then reload.
              </p>
            )}

            <p className="text-xs leading-relaxed text-slate-600">
              ERP has three security questions. Uncheck <strong>Use</strong> on a wrong one — login
              will skip it and fetch another. An empty answer is not skipped; fill it here.
            </p>

            <div className="flex flex-col gap-2">
              {([0, 1, 2] as const).map((idx) => {
                const slot = slots[idx];
                const status = getSlotStatus(slot);
                const revealed = showAnswers[idx];
                return (
                  <div
                    key={idx}
                    className="grid grid-cols-[1fr_auto] gap-x-2.5 gap-y-1.5 rounded-md border border-slate-200 bg-slate-50 p-2.5"
                  >
                    <div className="col-span-2 flex items-start justify-between gap-2">
                      <div
                        className={`text-xs font-semibold ${
                          slot.question ? "text-[#12305a]" : "italic text-slate-400"
                        }`}
                      >
                        {slot.question || `Question ${idx + 1} — click Fetch questions`}
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${status.badgeClass}`}
                      >
                        {status.label}
                      </span>
                    </div>
                    <div className="relative flex items-center">
                      <input
                        type={revealed ? "text" : "password"}
                        value={slot.answer}
                        onChange={(e) => updateSlot(idx, { answer: e.target.value })}
                        placeholder="Security answer"
                        autoComplete="off"
                        aria-label={`Security answer ${idx + 1}`}
                        className="w-full rounded border border-slate-300 bg-white py-1 pl-2.5 pr-8 text-xs font-semibold text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => toggleAnswerVisibility(idx)}
                        aria-label={
                          revealed
                            ? `Hide security answer ${idx + 1}`
                            : `Show security answer ${idx + 1}`
                        }
                        aria-pressed={revealed}
                        className="absolute right-1 cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                      >
                        {revealed ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                    <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-bold uppercase text-slate-600">
                      <input
                        type="checkbox"
                        checked={slot.use}
                        onChange={(e) => updateSlot(idx, { use: e.target.checked })}
                      />
                      Use
                    </label>
                  </div>
                );
              })}
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={rememberSecrets}
                onChange={(e) => setRememberSecrets(e.target.checked)}
              />
              Remember password &amp; security answers across browser restarts on this device
            </label>

            <div className="mt-1 flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="cursor-pointer rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
              </Dialog.Close>
              <button
                type="submit"
                className="cursor-pointer rounded border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-200"
              >
                Save login
              </button>
              {onSaveAndLogin && (
                <button
                  type="button"
                  onClick={handleSaveAndOpenCdc}
                  disabled={!bridgeReady || fetching}
                  className="cursor-pointer rounded bg-blue-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  Save &amp; Open CDC
                </button>
              )}
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
