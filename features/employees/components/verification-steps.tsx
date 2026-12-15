"use client";

import type { CSSProperties } from "react";
import { theme } from "antd";
import { CheckOutlined, CloseOutlined } from "@ant-design/icons";
import type { EmployeeVerificationStatus } from "../verification-types";

/**
 * Where someone is in getting verified, drawn as the same rail-and-dots track
 * the Live Tracker uses for a booking, so the two read as one dashboard rather
 * than two designs.
 *
 * Four steps, because that is what actually happens: fill in who you are,
 * upload the documents, send it in, and wait for an admin. Rejection is not a
 * fifth step — it sends you back to the step you have to fix, and turns the
 * rail red so it is obvious nothing is in progress.
 */

const STEP_BLUE = "#1677ff";
const STEP_RED = "#e5484d";

export const VERIFICATION_STEPS = [
  { key: "DETAILS", label: "Your details" },
  { key: "DOCUMENTS", label: "Documents" },
  { key: "SUBMITTED", label: "Sent for review" },
  { key: "VERIFIED", label: "Verified" },
] as const;

export type VerificationStepKey = (typeof VERIFICATION_STEPS)[number]["key"];

const STEPS_CSS = `
.vs-wrap { overflow-x: auto; padding: 4px 0 2px; }
.vs-track { position: relative; min-width: 460px; height: 72px; margin: 0 52px; }
.vs-rail { position: absolute; left: 0; right: 0; top: 16px; height: 4px; border-radius: 2px; background: var(--vs-rail); }
.vs-rail-fill { height: 100%; width: var(--vs-progress); border-radius: 2px; background: ${STEP_BLUE}; transition: width .5s ease; }
.vs-track.is-rejected .vs-rail-fill { background: ${STEP_RED}; }
.vs-step { position: absolute; top: 0; width: 108px; transform: translateX(-50%);
  display: flex; flex-direction: column; align-items: center; text-align: center; }
.vs-marker { height: 36px; display: flex; align-items: center; justify-content: center; }
.vs-dot { width: 14px; height: 14px; border-radius: 50%; box-sizing: border-box;
  background: var(--vs-bg); border: 3px solid var(--vs-rail); }
.vs-step.is-done .vs-dot { background: ${STEP_BLUE}; border-color: ${STEP_BLUE}; }
.vs-badge { width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
  font-size: 14px; color: ${STEP_BLUE}; background: var(--vs-bg); border: 2px solid ${STEP_BLUE};
  box-shadow: 0 0 0 4px rgba(22, 119, 255, .16); }
.vs-badge.is-rejected { color: ${STEP_RED}; border-color: ${STEP_RED}; box-shadow: 0 0 0 4px rgba(229, 72, 77, .18); }
.vs-label { margin-top: 4px; font-size: 12px; line-height: 1.25; color: var(--vs-muted); }
.vs-step.is-done .vs-label { color: var(--vs-text); }
.vs-step.is-current .vs-label { color: ${STEP_BLUE}; font-weight: 600; }
.vs-step.is-current.is-rejected .vs-label { color: ${STEP_RED}; }
.vs-hint { font-size: 11px; color: var(--vs-muted); }
@media (prefers-reduced-motion: reduce) { .vs-rail-fill { transition: none; } }
`;

/**
 * Which step someone is standing on.
 *
 * Derived from what is actually true rather than stored separately, so it can
 * never drift from the requirements list: details and documents are done when
 * nothing in that group is missing any more.
 */
export function currentVerificationStep(
  status: EmployeeVerificationStatus,
  missingGroups: readonly string[],
): number {
  if (status === "VERIFIED") return 3;
  if (status === "PENDING_APPROVAL") return 2;
  // INCOMPLETE or REJECTED: back to whichever part still needs work. Personal,
  // financial and work answers are all "your details"; only files are step two.
  const detailsLeft = missingGroups.some((group) => group !== "DOCUMENTS");
  if (detailsLeft) return 0;
  if (missingGroups.includes("DOCUMENTS")) return 1;
  // Everything is filled in but not sent yet.
  return 2;
}

export function VerificationSteps({
  status,
  missing,
}: {
  status: EmployeeVerificationStatus;
  missing: readonly { group: string }[];
}) {
  const { token } = theme.useToken();
  const rejected = status === "REJECTED";
  const current = currentVerificationStep(status, missing.map((item) => item.group));
  const lastIndex = VERIFICATION_STEPS.length - 1;

  const vars = {
    "--vs-bg": token.colorBgContainer,
    "--vs-rail": token.colorBorder,
    "--vs-muted": token.colorTextSecondary,
    "--vs-text": token.colorText,
    "--vs-progress": `${(current / lastIndex) * 100}%`,
  } as CSSProperties;

  return (
    <div className="vs-wrap" style={vars}>
      <style>{STEPS_CSS}</style>
      <div
        className={`vs-track${rejected ? " is-rejected" : ""}`}
        role="group"
        aria-label={`Verification: ${VERIFICATION_STEPS[current].label}`}
      >
        <div className="vs-rail">
          <div className="vs-rail-fill" />
        </div>
        {VERIFICATION_STEPS.map((step, index) => {
          const isCurrent = index === current;
          const isDone = index < current || (index === lastIndex && status === "VERIFIED");
          const state = `${isDone ? " is-done" : ""}${isCurrent ? " is-current" : ""}${
            isCurrent && rejected ? " is-rejected" : ""
          }`;
          return (
            <div
              key={step.key}
              className={`vs-step${state}`}
              style={{ left: `${(index / lastIndex) * 100}%` }}
              aria-current={isCurrent ? "step" : undefined}
            >
              <div className="vs-marker">
                {isCurrent ? (
                  <div className={`vs-badge${rejected ? " is-rejected" : ""}`}>
                    {rejected ? <CloseOutlined /> : index + 1}
                  </div>
                ) : isDone ? (
                  <div className="vs-badge" aria-hidden>
                    <CheckOutlined />
                  </div>
                ) : (
                  <span className="vs-dot" />
                )}
              </div>
              <div className="vs-label">{step.label}</div>
              {isCurrent && rejected && <div className="vs-hint">Sent back</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
