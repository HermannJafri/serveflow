"use client";

import { Checkbox, Typography } from "antd";
import dayjs from "dayjs";
import type { Advance } from "@/features/advances/services/advances-service";

const { Text } = Typography;

const money = (value: number) => Math.round(value * 100) / 100;
const inr = (v: number) => `₹ ${v.toFixed(2)}`;

/** What each ticked advance gives, oldest first, and what it then has left. */
function planUse(picked: Advance[], due: number) {
  const plan: { advance: Advance; take: number; leftover: number }[] = [];
  let left = money(due);
  for (const a of picked) {
    const take = left > 0.005 ? money(Math.min(a.remaining, left)) : 0;
    left = money(left - take);
    plan.push({ advance: a, take, leftover: take > 0 ? money(a.remaining - take) : 0 });
  }
  return plan;
}

/**
 * The customer's paid advances, to tick towards the booking being made.
 *
 * The preview follows the server's own rule (advances/advance.service.ts,
 * planAllocation): ticked advances are used oldest first until nothing is due;
 * one that gave something and has some left moves the rest to the wallet when
 * the wallet is on (otherwise it stays on the advance); one that was not
 * needed is not touched. The server works it out again when the booking is
 * saved, against the balances at that moment.
 */
export function AdvancePicker({ advances, walletEnabled, chosen, onChange, due }: {
  advances: Advance[];
  walletEnabled: boolean;
  chosen: number[];
  onChange: (ids: number[]) => void;
  /** What is left to pay after the wallet, before any advance. */
  due: number;
}) {
  // In the server's order (oldest paid first), not the order they were ticked.
  const picked = advances.filter((a) => chosen.includes(a.id));
  const plan = planUse(picked, due);
  const used = money(plan.reduce((s, p) => s + p.take, 0));

  return (
    <div style={{ borderTop: "1px dashed var(--jf-border)", marginTop: 6, paddingTop: 6 }}>
      <Text type="secondary">Advance paid by this customer</Text>
      <div style={{ display: "grid", gap: 4, marginTop: 4 }}>
        {advances.map((a) => (
          <Checkbox
            key={a.id}
            checked={chosen.includes(a.id)}
            onChange={(e) =>
              onChange(e.target.checked ? [...chosen, a.id] : chosen.filter((id) => id !== a.id))
            }
          >
            <Text strong>#{a.id}</Text> · {inr(a.remaining)} left
            {a.remaining < a.amount - 0.005 && <Text type="secondary"> of {inr(a.amount)}</Text>}
            <Text type="secondary" style={{ fontSize: 12 }}>
              {" "}· paid {a.paidAt ? dayjs(a.paidAt).format("DD MMM YYYY") : "—"}
              {a.note ? ` · ${a.note}` : ""}
            </Text>
          </Checkbox>
        ))}
      </div>

      {picked.length > 0 && (
        <div style={{ marginTop: 6, display: "grid", gap: 2 }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <Text type="secondary">Paid by advance</Text>
            <Text>− {inr(used)}</Text>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <Text strong>To collect</Text>
            <Text strong style={{ fontSize: 16 }}>{inr(Math.max(0, money(due - used)))}</Text>
          </div>
          {plan.map(({ advance, take, leftover }) =>
            take <= 0 ? (
              <Text key={advance.id} type="secondary" style={{ fontSize: 11 }}>
                #{advance.id} is not needed for this bill and stays as it is.
              </Text>
            ) : leftover > 0.005 ? (
              <Text key={advance.id} type="warning" style={{ fontSize: 11 }}>
                {walletEnabled
                  ? `#${advance.id}: ${inr(leftover)} left over goes to the customer's wallet.`
                  : `#${advance.id}: ${inr(leftover)} left over stays on the advance for another booking.`}
              </Text>
            ) : null,
          )}
        </div>
      )}
    </div>
  );
}
