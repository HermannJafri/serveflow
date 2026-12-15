"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Card, Popconfirm, Space, Switch, Typography } from "antd";
import { getApiErrorMessage } from "@/lib/utils/errors";

const { Text } = Typography;

interface Props {
  /** React Query key for the switch's state. */
  queryKey: string;
  title: string;
  /** What being on means. */
  onText: string;
  /** What being off stops, and what it leaves alone. */
  offText: string;
  load: () => Promise<{ enabled: boolean }>;
  save: (enabled: boolean) => Promise<{ enabled: boolean }>;
}

/**
 * One switch over a whole family of automatic rules — incentives, penalties.
 * Off, none of them fires, whatever each rule's own switch says; their
 * settings are kept for when it goes back on. Turning it off asks first.
 */
export function RulesMasterSwitch({ queryKey, title, onText, offText, load, save }: Props) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: [queryKey], queryFn: load });
  const mutation = useMutation({
    mutationFn: save,
    onSuccess: (result) => {
      void message.success(`${title} switched ${result.enabled ? "on" : "off"}`);
      void queryClient.invalidateQueries({ queryKey: [queryKey] });
    },
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not change the switch")),
  });
  const enabled = data?.enabled ?? true;
  const busy = isLoading || mutation.isPending;

  return (
    <Card
      size="small"
      style={{ marginBottom: 16, borderColor: enabled ? undefined : "var(--jf-danger)" }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <Space direction="vertical" size={0} style={{ flex: 1, minWidth: 220 }}>
          <Text strong>{title}: {enabled ? "On" : "Off"}</Text>
          <Text type={enabled ? "secondary" : "danger"} style={{ fontSize: 12 }}>
            {enabled ? onText : offText}
          </Text>
        </Space>
        {enabled ? (
          <Popconfirm
            title={`Switch ${title.toLowerCase()} off?`}
            description={offText}
            okText="Switch off"
            okButtonProps={{ danger: true }}
            onConfirm={() => mutation.mutate(false)}
          >
            <Switch checked loading={busy} checkedChildren="On" unCheckedChildren="Off" />
          </Popconfirm>
        ) : (
          <Switch
            checked={false}
            loading={busy}
            checkedChildren="On"
            unCheckedChildren="Off"
            onChange={() => mutation.mutate(true)}
          />
        )}
      </div>
    </Card>
  );
}
