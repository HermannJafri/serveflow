"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Empty, Skeleton, Tag, Tooltip, Typography } from "antd";
import dayjs from "dayjs";
import { getCustomerWallet, WALLET_TX_LABELS } from "../services/wallet-service";
import type { WalletTransaction } from "../services/wallet-service";

const { Text } = Typography;

const rupees = (n: number) => `₹${Math.abs(n).toFixed(2)}`;

/**
 * A debit typed LEGACY_SUBSCRIPTION is a reversal of the carry-over, not another
 * helping of it — calling both "Old subscription balance" would have the ledger
 * read as if the customer were credited twice.
 */
function labelFor(tx: WalletTransaction) {
  const meta = WALLET_TX_LABELS[tx.type] ?? { label: tx.type, colour: undefined };
  if (tx.type === "LEGACY_SUBSCRIPTION" && tx.amount < 0) {
    return { label: "Old subscription reversal", colour: "volcano" };
  }
  return meta;
}

/**
 * The balance as it stood immediately after each row.
 *
 * Walked backwards from today's balance rather than forwards from zero: the
 * statement is capped at the most recent rows, so there is no first row to
 * start from, and the figure an operator is asked to explain is always the
 * recent one.
 */
function withRunningBalance(balance: number, transactions: WalletTransaction[]) {
  let after = balance;
  return transactions.map((tx) => {
    const row = { tx, balanceAfter: Math.round(after * 100) / 100 };
    after = Math.round((after - tx.amount) * 100) / 100;
    return row;
  });
}

export function WalletActivityRail({ customerId }: { customerId: number }) {
  const { data, isLoading } = useQuery({
    queryKey: ["customer-wallet", customerId],
    queryFn: () => getCustomerWallet(customerId),
  });

  const rows = data ? withRunningBalance(data.balance, data.transactions) : [];

  // Whether the list runs past its own bottom edge right now. Chromium renders
  // this scrollbar as an overlay that only paints mid-scroll, and on some
  // platforms not at all, so the scrollbar cannot be the only sign that there
  // is more below — a fade over the last row is visible everywhere.
  const [moreBelow, setMoreBelow] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const syncFade = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setMoreBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 4);
  }, []);

  useEffect(syncFade, [syncFade, rows.length, isLoading]);

  return (
    <aside
      style={{
        width: 340,
        flexShrink: 0,
        alignSelf: "flex-start",
        position: "sticky",
        top: 0,
        // Fill the drawer rather than stopping at an arbitrary height: a short
        // cap left the list cramped with empty space under it, which read as
        // the rows being cut off rather than scrolled. 168px covers the drawer
        // header and the body's own padding.
        maxHeight: "calc(100vh - 168px)",
        display: "flex",
        flexDirection: "column",
        border: "1px solid var(--jf-border-subtle)",
        borderRadius: 10,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          flexShrink: 0,
          padding: "14px 16px",
          borderBottom: "1px solid var(--jf-border-subtle)",
        }}
      >
        <Text type="secondary" style={{ fontSize: 12, letterSpacing: 0.3 }}>
          WALLET ACTIVITY
          {rows.length > 0 && (
            // The count is the honest cue that the list runs past the fold —
            // a scrollbar that only paints mid-scroll is not one.
            <> · {rows.length} {rows.length === 1 ? "entry" : "entries"}</>
          )}
        </Text>
        {isLoading ? (
          <Skeleton.Input active size="small" style={{ marginTop: 6, width: 120 }} />
        ) : (
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 2 }}>
            <Text style={{ fontSize: 24, fontWeight: 600, lineHeight: 1.2 }}>
              {rupees(data?.balance ?? 0)}
            </Text>
            <Text type="secondary" style={{ fontSize: 12 }}>left to spend</Text>
          </div>
        )}
      </div>

      <div style={{ position: "relative", flex: 1, minHeight: 0, display: "flex" }}>
      <div
        ref={scrollRef}
        onScroll={syncFade}
        className="wallet-rail-scroll"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          // Reaching the end of the statement should not start scrolling the
          // customer record behind it.
          overscrollBehavior: "contain",
        }}
      >
        {isLoading ? (
          <div style={{ padding: 16 }}>
            <Skeleton active paragraph={{ rows: 4 }} title={false} />
          </div>
        ) : rows.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="No wallet activity yet"
            style={{ padding: "28px 0" }}
          />
        ) : (
          rows.map(({ tx, balanceAfter }, index) => {
            const meta = labelFor(tx);
            const credit = tx.amount >= 0;
            return (
              <div
                key={tx.id}
                style={{
                  padding: "11px 16px",
                  borderTop: index === 0
                    ? undefined
                    : "1px solid var(--ant-color-border-secondary, #f5f5f5)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <Tag color={meta.colour} style={{ marginInlineEnd: 0 }}>{meta.label}</Tag>
                  <Text
                    type={credit ? "success" : "danger"}
                    style={{ fontWeight: 600, whiteSpace: "nowrap" }}
                  >
                    {credit ? "+" : "−"}{rupees(tx.amount)}
                  </Text>
                </div>

                {tx.description && (
                  <div style={{ marginTop: 5 }}>
                    <Text style={{ fontSize: 12.5 }}>{tx.description}</Text>
                  </div>
                )}

                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 8,
                    marginTop: 5,
                  }}
                >
                  <Text type="secondary" style={{ fontSize: 11.5 }}>
                    {dayjs(tx.createdAt).format("DD MMM YYYY, hh:mm A")}
                  </Text>
                  <Tooltip title="Balance immediately after this entry">
                    <Text type="secondary" style={{ fontSize: 11.5, whiteSpace: "nowrap" }}>
                      bal {rupees(balanceAfter)}
                    </Text>
                  </Tooltip>
                </div>
              </div>
            );
          })
        )}
      </div>

        {moreBelow && (
          <div
            aria-hidden
            style={{
              position: "absolute",
              insetInline: 0,
              bottom: 0,
              height: 36,
              pointerEvents: "none",
              background:
                "linear-gradient(to top, var(--ant-color-bg-container, #fff), transparent)",
            }}
          />
        )}
      </div>
    </aside>
  );
}
