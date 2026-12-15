"use client";

import { Button, Skeleton } from "antd";
import { ReloadOutlined } from "@ant-design/icons";

export interface DashboardPanelProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Right-aligned header slot: a link, a filter, a segmented control. */
  extra?: React.ReactNode;
  children: React.ReactNode;
  /** Drop body padding for edge-to-edge lists and tables. */
  flush?: boolean;
  className?: string;
}

/**
 * The one card shape every Home panel uses. Plain tokens, not an AntD Card,
 * so spacing, radius and borders stay identical across panels in both themes.
 */
export function DashboardPanel({ title, subtitle, extra, children, flush, className }: DashboardPanelProps) {
  return (
    <section className={className ? `jf-panel ${className}` : "jf-panel"}>
      <header className="jf-panel-head">
        <div style={{ minWidth: 0 }}>
          <h2 className="jf-panel-title">{title}</h2>
          {subtitle ? <p className="jf-panel-sub">{subtitle}</p> : null}
        </div>
        {extra ? <div className="jf-panel-extra">{extra}</div> : null}
      </header>
      <div className={flush ? "jf-panel-body jf-panel-body-flush" : "jf-panel-body"}>{children}</div>
    </section>
  );
}

/** Loading placeholder sized like the content it stands in for. */
export function PanelLoading({ rows = 4 }: { rows?: number }) {
  return (
    <div style={{ padding: "4px 0" }}>
      <Skeleton active title={false} paragraph={{ rows }} />
    </div>
  );
}

/**
 * One panel failing never takes down the page: it shows this in place, with
 * a retry, and every other panel keeps working.
 */
export function PanelError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="jf-panel-state">
      <div>
        <div>Couldn&apos;t load this panel.</div>
        <Button size="small" icon={<ReloadOutlined />} onClick={onRetry} style={{ marginTop: 10 }}>
          Try again
        </Button>
      </div>
    </div>
  );
}

export function PanelEmpty({ children }: { children: React.ReactNode }) {
  return <div className="jf-panel-state">{children}</div>;
}
