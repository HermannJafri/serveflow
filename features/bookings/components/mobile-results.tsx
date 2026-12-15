import type { ReactNode } from "react";
import { Alert, Empty, Pagination, Skeleton } from "antd";

interface Props {
  label: string;
  loading: boolean;
  error: boolean;
  total?: number;
  page: number;
  onPage: (page: number) => void;
  children: ReactNode;
}

export function MobileResults({ label, loading, error, total, page, onPage, children }: Props) {
  if (loading) return <Skeleton active />;
  if (error && total === undefined) return <Alert type="error" title={`Unable to load ${label}`} />;
  if (!total) return <Empty description={`No matching ${label}`} />;

  return (
    <div className="booking-results">
      <span aria-live="polite">{total.toLocaleString()} {total === 1 ? label.slice(0, -1) : label}</span>
      {children}
      <Pagination
        simple={{ readOnly: true }}
        hideOnSinglePage
        current={page}
        total={total}
        pageSize={20}
        showSizeChanger={false}
        onChange={onPage}
      />
    </div>
  );
}
