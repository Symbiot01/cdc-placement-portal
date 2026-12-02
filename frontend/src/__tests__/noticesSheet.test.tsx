import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NoticesSheet } from "../components/NoticesSheet";
import { parseNoticeRow } from "../lib/erpParsers";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

describe("NoticesSheet roll number & list rendering", () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  afterEach(() => {
    if (root) {
      act(() => {
        root!.unmount();
      });
      root = null;
    }
    if (container) {
      container.remove();
      container = null;
    }
  });

  it("renders glued WEX/Mathworks shortlists as individual roll number pills and highlights the user roll", () => {
    const wexNotice = parseNoticeRow(1, [
      "1901",
      "PLACEMENT",
      "Shortlist",
      "WEX",
      `<a title="PFB shortlist for WEX&#10;-23IE1003022EC3903523MA1003922EC3904923MA10005&#10;CDC">Shortlist</a>`,
      "CDC",
      "01-12-2026 23:34",
      "",
    ]);

    const ppoNotice = parseNoticeRow(2, [
      "1902",
      "PLACEMENT",
      "PPO",
      "Atlassian",
      `<a title="Atlassian has extended the offer to the following student(s):YELLAPU DHEERAJ BABU - 23CS10081 KARAN KUMAR SETHI - 22CS30034&#10;CDC, IIT Kharagpur">PPO</a>`,
      "CDC",
      "01-12-2026 20:00",
      "",
    ]);

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root!.render(
        <NoticesSheet
          notices={[wexNotice, ppoNotice]}
          companies={[]}
          readIds={new Set()}
          userRollno="23MA10039"
          onMarkRead={vi.fn()}
          onMarkAllRead={vi.fn()}
          onOpenAttachment={vi.fn()}
        />
      );
    });

    // Collapsed view: user's roll badge visible, preview wraps with spaces (not glued)
    expect(container.textContent).toContain("You're listed");
    expect(container.textContent).toContain("23IE10030 22EC39035 23MA10039");

    // Expand WEX card
    const wexCard = Array.from(container.querySelectorAll("div")).find(
      (el) => el.textContent?.includes("WEX") && el.className.includes("cursor-pointer")
    );
    expect(wexCard).toBeTruthy();
    act(() => {
      wexCard!.click();
    });

    expect(container.textContent).toContain("Roll Numbers (5)");
    expect(container.textContent).toContain("Your roll is listed");

    const pills = Array.from(container.querySelectorAll("span")).filter((s) =>
      ["23IE10030", "22EC39035", "23MA10039", "22EC39049", "23MA10005"].includes(
        (s.textContent || "").trim()
      )
    );
    expect(pills).toHaveLength(5);

    const minePill = pills.find((p) => p.textContent?.trim() === "23MA10039");
    expect(minePill?.className).toContain("bg-emerald-100");

    // Expand Atlassian PPO card
    const ppoCard = Array.from(container.querySelectorAll("div")).find(
      (el) => el.textContent?.includes("Atlassian") && el.className.includes("cursor-pointer")
    );
    expect(ppoCard).toBeTruthy();
    act(() => {
      ppoCard!.click();
    });

    expect(container.textContent).toContain("YELLAPU DHEERAJ BABU");
    expect(container.textContent).toContain("23CS10081");
    expect(container.textContent).toContain("KARAN KUMAR SETHI");
    expect(container.textContent).toContain("22CS30034");
  });
});
