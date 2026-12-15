"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Alert, App, Button, Empty, Modal, Skeleton, Table, Typography } from "antd";
import { ToolOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { applyTierCorrection, getTierCorrection, type TierCorrectionDay } from "../services/payroll-hub-service";
import { money } from "./shared";

const { Text } = Typography;

/**
 * Hero runs only: finds the days a hero was paid every tier on the way to the
 * one they reached (₹50 + ₹100 + … instead of the top tier's bonus alone),
 * shows what would be taken back, and on confirmation removes the extra
 * entries and recalculates the run. For an approver, on a draft run.
 */
export function TierCorrectionButton({ runId, onDone }: { runId: number; onDone: () => void }) {
  const { message } = App.useApp();
  const [open, setOpen] = useState(false);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["pay-run-tier-correction", runId],
    queryFn: () => getTierCorrection(runId),
    enabled: open,
  });
  const apply = useMutation({
    mutationFn: () => applyTierCorrection(runId),
    onSuccess: (r) => {
      void message.success(r.removed ? `${money(r.excess, 2)} taken back from ${r.heroes} heroes and recalculated` : "Nothing to correct");
      setOpen(false);
      onDone();
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not correct the incentives"), 6),
  });

  const rows = (data?.days ?? []).filter((d) => d.removed.length || d.locked.length);
  return (
    <>
      <Button icon={<ToolOutlined />} onClick={() => { setOpen(true); void refetch(); }}>Fix tier bonuses</Button>
      <Modal
        title="Tier bonuses paid more than once a day"
        open={open}
        width={760}
        onCancel={() => setOpen(false)}
        okText={data?.excess ? `Take back ${money(data.excess, 2)} and recalculate` : "Close"}
        okButtonProps={{ danger: Boolean(data?.excess), disabled: isLoading }}
        confirmLoading={apply.isPending}
        onOk={() => (data?.excess ? apply.mutate() : setOpen(false))}
        destroyOnHidden
      >
        <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
          A day pays the bonus of the highest target reached. These days paid every tier on the way to it as well; the
          extra entries are removed and the run recalculated.
        </Text>
        {isError ? <Alert type="error" showIcon message="Could not check the incentives" /> : null}
        {isLoading ? <Skeleton active /> : rows.length === 0 ? (
          <Empty description="No day paid more than one tier bonus" />
        ) : (
          <>
            {data && data.lockedExcess > 0 ? (
              <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 12 }}
                message={`${money(data.lockedExcess, 2)} is on payslips already locked and is not changed here.`}
              />
            ) : null}
            <Table<TierCorrectionDay>
              size="small"
              pagination={{ pageSize: 8, hideOnSinglePage: true }}
              rowKey={(r) => `${r.heroId}-${r.day}`}
              dataSource={rows}
              columns={[
                { title: "Hero", dataIndex: "name" },
                { title: "Day", dataIndex: "day", render: (d: string) => dayjs(d).format("D MMM") },
                { title: "Keeps", render: (_, r) => `₹${r.kept.target.toLocaleString("en-IN")} tier · ${money(r.kept.amount, 2)}` },
                {
                  title: "Taken back",
                  align: "right",
                  render: (_, r) => (
                    <span>
                      <Text type="danger">−{money(r.excess, 2)}</Text>
                      <div><Text type="secondary" style={{ fontSize: 12 }}>{r.removed.map((e) => `₹${e.target.toLocaleString("en-IN")}`).join(", ")}</Text></div>
                    </span>
                  ),
                },
              ]}
              summary={() => (
                <Table.Summary.Row>
                  <Table.Summary.Cell index={0} colSpan={3}><Text strong>{data?.heroes} heroes</Text></Table.Summary.Cell>
                  <Table.Summary.Cell index={1} align="right"><Text strong type="danger">−{money(data?.excess ?? 0, 2)}</Text></Table.Summary.Cell>
                </Table.Summary.Row>
              )}
            />
          </>
        )}
      </Modal>
    </>
  );
}
