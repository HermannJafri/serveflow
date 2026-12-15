"use client";

import { Tooltip } from "antd";
import type { LeaderboardHero } from "../services/dashboard-service";
import { DashboardPanel, PanelEmpty, PanelError, PanelLoading } from "./dashboard-panel";

const INR = new Intl.NumberFormat("en-IN");
const rupees = (n: number) => `₹${INR.format(Math.round(n))}`;
const plural = (n: number, word: string) => `${INR.format(n)} ${word}${n === 1 ? "" : "s"}`;

/**
 * Each hero on their own: the work they finished against their daily target,
 * and the incentive they were paid.
 *
 * Achieved is the hero's share of each job - split evenly across the lead and
 * helpers, the way the tier bonuses are decided - so the bar is the progress
 * the bonus was paid on. Incentive is what was credited to their wallet in
 * these dates: tier bonuses and every incentive rule.
 */
export function HeroLeaderboardPanel({
  heroes,
  loading,
  error,
  onRetry,
  rangeLabel,
}: {
  heroes: LeaderboardHero[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  rangeLabel: string;
}) {
  const totalIncentive = heroes.reduce((sum, h) => sum + h.incentive, 0);
  return (
    <DashboardPanel
      title="Hero leaderboard"
      subtitle={`Work completed ${rangeLabel}${heroes.length ? ` · ${rupees(totalIncentive)} in incentives for the top ${heroes.length}` : ""}`}
      flush
    >
      {error ? (
        <PanelError onRetry={onRetry} />
      ) : loading ? (
        <div style={{ padding: "0 20px" }}>
          <PanelLoading rows={6} />
        </div>
      ) : heroes.length === 0 ? (
        <PanelEmpty>No completed work in this period</PanelEmpty>
      ) : (
        <>
          <table className="jf-leaderboard" aria-label="Hero leaderboard">
            <thead>
              <tr><th>Rank</th><th>Hero</th><th>Work completed</th><th>Daily target</th><th>Incentive</th></tr>
            </thead>
            <tbody>
              {heroes.map((h, index) => (
                <tr key={h.hero.id}>
                  <td>{index + 1}</td>
                  <th scope="row">
                    {h.hero.name ?? `Hero #${h.hero.id}`}
                    {h.hero.hub && <span className="jf-list-muted"> · {h.hero.hub}</span>}
                    <div className="jf-work-line">{workLine(h)}</div>
                  </th>
                  <td><span className="jf-mobile-label">Completed</span>{rupees(h.achieved)}</td>
                  <td><TargetCell h={h} /></td>
                  <td>
                    <span className="jf-mobile-label">Incentive</span>{rupees(h.incentive)}
                    {h.penalty > 0 && (
                      <Tooltip title="Penalties in this period">
                        <div className="jf-penalty">−{rupees(h.penalty)}</div>
                      </Tooltip>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="jf-list-footer">
            Ranked by completed work, split equally between leads and helpers. Incentives include all bonuses
            credited to each hero’s wallet during this period.
          </div>
        </>
      )}
    </DashboardPanel>
  );
}

function workLine(h: LeaderboardHero) {
  const parts = [];
  if (h.jobs > 0) parts.push(plural(h.jobs, "job"));
  if (h.helped > 0) parts.push(`helped on ${plural(h.helped, "job")}`);
  if (h.daysWorked > 1) parts.push(`on ${plural(h.daysWorked, "day")}`);
  return parts.join(" · ") || "—";
}

/**
 * One day: a bar towards the next tier, with the tiers reached. Several days:
 * the total, and on how many of them the first tier was reached.
 */
function TargetCell({ h }: { h: LeaderboardHero }) {
  const tiers = h.target?.tiers ?? [];
  const top = tiers[tiers.length - 1];
  const tierText = tiers.map((t) => `${t.label ?? "Tier"}: ${rupees(t.target)} → ${rupees(t.bonus)} bonus`).join("\n");
  const goal = h.target && h.tiersReached !== null && top ? h.nextTier?.target ?? top.target : 0;
  const percent = goal > 0 ? Math.min(100, Math.round((h.achieved / goal) * 100)) : null;
  return (
    <Tooltip
      trigger={["hover", "focus", "click"]}
      title={h.target ? <span style={{ whiteSpace: "pre-line" }}>{`${h.target.plan} (${h.target.source === "HUB" ? "hub" : "state"} plan)\n${tierText}`}</span> : "No incentive plan for this hero's hub or state."}
    >
      <div className="jf-target" tabIndex={0}>
        {!h.target ? "No target set" : h.tiersReached === null ? (
          `Target hit on ${INR.format(h.daysTargetHit)} of ${plural(h.daysWorked, "day")}`
        ) : (
          <>
            <div className="jf-target-caption">
              <span>{h.nextTier ? `Goal ${rupees(h.nextTier.target)}` : "All targets hit"}</span>
              {percent !== null && <span>{percent}%</span>}
            </div>
            {percent !== null && <progress aria-label="Daily target" max={100} value={percent} />}
            {tiers.length > 0 && (
              <div>{h.tiersReached} of {tiers.length} {tiers.length === 1 ? "target" : "targets"} reached
                {h.nextTier && ` · ${rupees(h.nextTier.target - h.achieved)} to next`}
              </div>
            )}
          </>
        )}
      </div>
    </Tooltip>
  );
}
