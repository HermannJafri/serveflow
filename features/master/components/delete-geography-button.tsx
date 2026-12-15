"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, App, Button, Modal, Select, Skeleton, Tag, Tooltip, Typography } from "antd";
import { DeleteOutlined } from "@ant-design/icons";
import { useAccess } from "@/features/access/hooks/use-access";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { deleteGeography, getGeographyDeleteImpact, type GeographyKindPath } from "../services/master-service";

const { Text } = Typography;

const NOUN: Record<GeographyKindPath, string> = { states: "state", cities: "city", hubs: "hub" };

/**
 * Delete a state, city or hub. Super admin only; nobody else sees the button.
 *
 * Opens on what is attached to it. Its own settings go with it; real records —
 * bookings, heroes, staff, addresses — are never deleted, they move to another
 * place of the same kind, chosen here. With nothing attached it just goes.
 */
export function DeleteGeographyButton({
  kind, id, name, onDeleted,
}: {
  kind: GeographyKindPath;
  id: number;
  name: string;
  onDeleted?: () => void;
}) {
  const { message } = App.useApp();
  const { isSuperAdmin } = useAccess();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [moveTo, setMoveTo] = useState<number | null>(null);

  const impact = useQuery({
    queryKey: ["geography-delete-impact", kind, id],
    queryFn: () => getGeographyDeleteImpact(kind, id),
    enabled: open,
  });

  const remove = useMutation({
    mutationFn: () => deleteGeography(kind, id, moveTo),
    onSuccess: () => {
      void message.success(`${name} deleted`);
      setOpen(false);
      void qc.invalidateQueries();
      onDeleted?.();
    },
    onError: (err) => void message.error(getApiErrorMessage(err, `Could not delete this ${NOUN[kind]}`)),
  });

  if (!isSuperAdmin) return null;
  const data = impact.data;
  const moved = data?.linked.filter((row) => row.action === "MOVED") ?? [];
  const removed = data?.linked.filter((row) => row.action === "REMOVED") ?? [];
  const blocked = !data || (data.needsTarget && !moveTo);

  return (
    <>
      <Tooltip title={`Delete ${NOUN[kind]}`}>
        <Button
          type="text"
          danger
          icon={<DeleteOutlined />}
          onClick={(e) => { e.stopPropagation(); setMoveTo(null); setOpen(true); }}
        />
      </Tooltip>
      <Modal
        open={open}
        title={`Delete ${name}?`}
        onCancel={() => setOpen(false)}
        okText={data?.needsTarget ? "Move and delete" : "Delete"}
        okButtonProps={{ danger: true, disabled: blocked }}
        confirmLoading={remove.isPending}
        onOk={() => remove.mutate()}
        destroyOnHidden
      >
        {impact.isLoading ? (
          <Skeleton active paragraph={{ rows: 3 }} />
        ) : impact.isError || !data ? (
          <Alert type="error" showIcon message={getApiErrorMessage(impact.error, "Could not check what is attached")} />
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {data.linked.length === 0 ? (
              <Text>Nothing is attached to this {NOUN[kind]}. It can be deleted straight away.</Text>
            ) : null}

            {moved.length > 0 ? (
              <div>
                <Text strong>Attached records — these are kept, and moved:</Text>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                  {moved.map((row) => <Tag key={row.label} color="blue">{row.label}: {row.count}</Tag>)}
                </div>
              </div>
            ) : null}

            {removed.length > 0 ? (
              <div>
                <Text strong>Its own settings — removed with it:</Text>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                  {removed.map((row) => <Tag key={row.label}>{row.label}: {row.count}</Tag>)}
                </div>
              </div>
            ) : null}

            {data.needsTarget ? (
              <div>
                <Text strong>Move the attached records to</Text>
                <Select
                  style={{ width: "100%", marginTop: 6 }}
                  placeholder={`Choose a ${NOUN[kind]}`}
                  showSearch
                  optionFilterProp="label"
                  value={moveTo ?? undefined}
                  onChange={setMoveTo}
                  options={data.targets.map((target) => ({ value: target.id, label: target.name }))}
                />
                <Alert
                  type="warning"
                  showIcon
                  style={{ marginTop: 10 }}
                  message="This cannot be undone"
                  description={`Everything listed above will belong to the ${NOUN[kind]} you choose, and ${data.name} will be gone.`}
                />
              </div>
            ) : null}
          </div>
        )}
      </Modal>
    </>
  );
}
