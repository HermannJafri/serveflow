"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Form, Input, Modal, Select, Typography } from "antd";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { addOneLead, listCities } from "../services/telecalling-service";
import type { Campaign, Lead } from "../types";

const { Text } = Typography;

interface Values { campaignId: number; name?: string; phone: string; cityId: number | "OTHER"; city?: string; assignedToId?: number }

/**
 * One number typed in by hand — someone who rang in, say. Added to the
 * campaign and handed to whoever adds it; a manager may give it to someone
 * else on the team. A number the campaign already has comes back as it is.
 */
export function AddNumberModal({ open, campaigns, campaignId, canAssign = false, onClose, onAdded }: {
  open: boolean;
  /** The campaigns it can go into; just the one when campaignId is set. */
  campaigns: Pick<Campaign, "id" | "name" | "agents" | "state">[];
  campaignId?: number;
  /** Managers: choose who on the team gets it. */
  canAssign?: boolean;
  onClose: () => void;
  onAdded: (lead: Lead) => void;
}) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<Values>();
  const chosenId = Form.useWatch("campaignId", form) ?? campaignId;
  const chosen = campaigns.find((c) => c.id === chosenId);
  const team = chosen?.agents ?? [];
  const stateId = chosen?.state?.id ?? null;
  const cityId = Form.useWatch("cityId", form);
  // Active cities in the campaign's state (every active city when it has none).
  const cities = useQuery({
    queryKey: ["telecalling", "cities", stateId],
    queryFn: () => listCities(stateId),
    enabled: open && chosen != null,
  });

  const add = useMutation({
    mutationFn: ({ campaignId: id, ...rest }: Values) => addOneLead(id, rest),
    onSuccess: (res) => {
      void message[res.data.existed ? "info" : "success"](res.message);
      void queryClient.invalidateQueries({ queryKey: ["telecalling"] });
      form.resetFields();
      onAdded(res.data.lead);
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not add the number")),
  });

  return (
    <Modal
      title="Add a number"
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      okText="Add and log the call"
      confirmLoading={add.isPending}
      destroyOnHidden
    >
      <Text type="secondary">
        For someone who rang in or isn&apos;t on the list. After adding, the call panel opens so you can note how it went.
      </Text>
      <Form
        form={form}
        layout="vertical"
        style={{ marginTop: 12 }}
        initialValues={{ campaignId: campaignId ?? (campaigns.length === 1 ? campaigns[0]!.id : undefined) }}
        onFinish={(v) => add.mutate({ ...v, campaignId: v.campaignId ?? campaignId! })}
        onValuesChange={(changed: Partial<Values>) => {
          // Another campaign may be in another state, with another team.
          if ("campaignId" in changed) form.setFieldsValue({ cityId: undefined, city: undefined, assignedToId: undefined });
        }}
      >
        {campaignId == null && (
          <Form.Item name="campaignId" label="Campaign" rules={[{ required: true, message: "Choose the campaign" }]}>
            <Select placeholder="Choose the campaign" options={campaigns.map((c) => ({ value: c.id, label: c.name }))} />
          </Form.Item>
        )}
        <Form.Item
          name="phone"
          label="Mobile number"
          rules={[
            { required: true, message: "Enter the number" },
            {
              validator: (_, v: string | undefined) => {
                let d = (v ?? "").replace(/\D/g, "");
                if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
                if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
                return !v || /^[6-9]\d{9}$/.test(d) ? Promise.resolve() : Promise.reject(new Error("Enter a 10-digit mobile number"));
              },
            },
          ]}
        >
          <Input inputMode="tel" maxLength={16} placeholder="98XXXXXXXX" autoFocus />
        </Form.Item>
        <Form.Item name="name" label="Name">
          <Input maxLength={150} placeholder="If they told you" />
        </Form.Item>
        <Form.Item name="cityId" label="City" rules={[{ required: true, message: "Choose the city, or Others" }]}>
          <Select
            showSearch
            optionFilterProp="label"
            placeholder={chosen ? "Choose the city" : "Choose the campaign first"}
            disabled={!chosen}
            loading={cities.isLoading}
            options={[
              ...(cities.data ?? []).map((c) => ({ value: c.id, label: c.name })),
              { value: "OTHER", label: "Others" },
            ]}
          />
        </Form.Item>
        {cityId === "OTHER" && (
          <Form.Item name="city" label="Which city">
            <Input maxLength={100} placeholder="If they told you" />
          </Form.Item>
        )}
        {canAssign && team.length > 0 && (
          <Form.Item name="assignedToId" label="Give to" extra="Left empty: yours if you are on the team, otherwise shared out as usual.">
            <Select allowClear placeholder="Who calls them" options={team.map((a) => ({ value: a.id, label: a.name }))} />
          </Form.Item>
        )}
      </Form>
    </Modal>
  );
}
