"use client";

import type { ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { Button, Empty, Result, Skeleton, Spin } from "antd";
import { getApiErrorMessage } from "@/lib/utils/errors";

interface QueryStateProps<T> {
  query: UseQueryResult<T>;
  /** True when the answer has nothing to show. */
  isEmpty?: (data: T) => boolean;
  emptyText?: ReactNode;
  skeleton?: ReactNode;
  children: (data: T) => ReactNode;
}

/**
 * The same three states on every tab: a skeleton while the first answer is on
 * its way, an error with a way to try again, and an empty message. While a
 * changed filter is fetching, the old answer stays up under a spinner instead
 * of flashing away.
 */
export function QueryState<T>({ query, isEmpty, emptyText, skeleton, children }: QueryStateProps<T>) {
  if (query.isPending) return <>{skeleton ?? <Skeleton active paragraph={{ rows: 8 }} />}</>;

  if (query.isError && !query.data) {
    return (
      <Result
        status="error"
        title="Could not load this"
        subTitle={getApiErrorMessage(query.error, "Something went wrong reading the analytics. Try again.")}
        extra={<Button type="primary" loading={query.isFetching} onClick={() => void query.refetch()}>Try again</Button>}
      />
    );
  }

  const data = query.data as T;
  if (isEmpty?.(data)) {
    return (
      <Spin spinning={query.isFetching}>
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={emptyText ?? "Nothing in this range. Try a longer one, or clear a filter."}
          style={{ padding: "48px 0" }}
        />
      </Spin>
    );
  }
  return <Spin spinning={query.isFetching}>{children(data)}</Spin>;
}
