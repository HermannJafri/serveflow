"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App, Button, Card, Col, Empty, Form, InputNumber, Row, Select, Space, Spin,
  Tag, TimePicker, Typography,
} from "antd";
import { SaveOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { listActiveHubs, listActiveStates } from "@/features/master/services/master-service";
import { MultiSelect } from "@/components/shared/multi-select";
import {
  getOperationalSettings,
  saveOperationalSettings,
  type OperationalScope,
  type OperationalSettingsParams,
  type OperationalValues,
} from "../services/operational-settings-service";

const { Title, Paragraph } = Typography;

const WEEKDAYS = [
  { value: "MON", label: "Monday" },
  { value: "TUE", label: "Tuesday" },
  { value: "WED", label: "Wednesday" },
  { value: "THU", label: "Thursday" },
  { value: "FRI", label: "Friday" },
  { value: "SAT", label: "Saturday" },
  { value: "SUN", label: "Sunday" },
];

interface OperationalConfigViewProps {
  mode: "schedule" | "lunch";
  pageTitle: string;
  pageSubtitle: string;
}

interface OperationalFormValues {
  shiftStart?: string;
  shiftEnd?: string;
  weeklyOffs?: string[];
  lunchDurationMinutes?: number;
  lunchAllowedFromTime?: string;
  lunchAllowedToTime?: string;
}

export function OperationalConfigView({ mode, pageTitle, pageSubtitle }: OperationalConfigViewProps) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<OperationalFormValues>();
  const [scope, setScope] = useState<OperationalScope>("GLOBAL");
  const [stateId, setStateId] = useState<number | undefined>();
  const [hubId, setHubId] = useState<number | undefined>();

  const { data: states = [] } = useQuery({ queryKey: ["states", "active"], queryFn: listActiveStates });
  const { data: hubs = [] } = useQuery({ queryKey: ["hubs", "active"], queryFn: () => listActiveHubs() });

  const request = useMemo<OperationalSettingsParams>(() => ({
    scope,
    stateId: scope === "STATE" ? stateId : undefined,
    hubId: scope === "HUB" ? hubId : undefined,
  }), [hubId, scope, stateId]);

  const canLoad = scope === "GLOBAL" || (scope === "STATE" && !!stateId) || (scope === "HUB" && !!hubId);

  const { data, isLoading } = useQuery({
    queryKey: ["operational-settings", request],
    queryFn: () => getOperationalSettings(request),
    enabled: canLoad,
  });

  useEffect(() => {
    if (!data) return;
    form.setFieldsValue({
      shiftStart: data.values.shiftStart,
      shiftEnd: data.values.shiftEnd,
      weeklyOffs: data.values.weeklyOffs,
      lunchDurationMinutes: data.values.lunchDurationMinutes,
      lunchAllowedFromTime: data.values.lunchAllowedFromTime,
      lunchAllowedToTime: data.values.lunchAllowedToTime,
    });
  }, [data, form]);

  const saveMut = useMutation({
    mutationFn: (values: OperationalValues) => saveOperationalSettings(request, values),
    onSuccess: () => {
      void message.success("Settings saved");
      void queryClient.invalidateQueries({ queryKey: ["operational-settings"] });
      void queryClient.invalidateQueries({ queryKey: ["app-settings"] });
    },
    onError: () => void message.error("Failed to save settings"),
  });

  const handleScopeChange = (nextScope: OperationalScope) => {
    setScope(nextScope);
    setStateId(undefined);
    setHubId(undefined);
    form.resetFields();
  };

  const handleFinish = (values: OperationalFormValues) => {
    if (!data) return;
    saveMut.mutate({
      ...data.values,
      shiftStart: values.shiftStart ?? data.values.shiftStart,
      shiftEnd: values.shiftEnd ?? data.values.shiftEnd,
      weeklyOffs: values.weeklyOffs ?? data.values.weeklyOffs,
      lunchDurationMinutes: Number(values.lunchDurationMinutes ?? data.values.lunchDurationMinutes),
      lunchAllowedFromTime: values.lunchAllowedFromTime ?? data.values.lunchAllowedFromTime,
      lunchAllowedToTime: values.lunchAllowedToTime ?? data.values.lunchAllowedToTime,
    });
  };

  return (
    <div>
      <Title level={3} style={{ marginBottom: 4 }}>{pageTitle}</Title>
      <Paragraph type="secondary">{pageSubtitle}</Paragraph>

      <Card size="small" style={{ marginBottom: 16 }}>
        <Row gutter={12} align="middle">
          <Col xs={24} md={7}>
            <Select
              value={scope}
              onChange={handleScopeChange}
              style={{ width: "100%" }}
              options={[
                { value: "GLOBAL", label: "Global default" },
                { value: "STATE", label: "State wise" },
                { value: "HUB", label: "Hub wise" },
              ]}
            />
          </Col>
          {scope === "STATE" && (
            <Col xs={24} md={8}>
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                value={stateId}
                placeholder="Select state"
                onChange={setStateId}
                style={{ width: "100%" }}
                options={states.map((state) => ({ value: state.id, label: `${state.name} (${state.code})` }))}
              />
            </Col>
          )}
          {scope === "HUB" && (
            <Col xs={24} md={10}>
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                value={hubId}
                placeholder="Select hub"
                onChange={setHubId}
                style={{ width: "100%" }}
                options={hubs.map((hub) => ({
                  value: hub.id,
                  label: `${hub.name} (${hub.city.name}, ${hub.city.state.code})`,
                }))}
              />
            </Col>
          )}
          {data && (
            <Col flex="auto">
              <Space wrap>
                <Tag color={data.hasOverride ? "green" : "orange"}>
                  {data.hasOverride ? `Saved for ${data.selected.label}` : `Inherited from ${data.source.label}`}
                </Tag>
              </Space>
            </Col>
          )}
        </Row>
      </Card>

      {!canLoad ? (
        <Empty description={`Select a ${scope === "STATE" ? "state" : "hub"} to edit`} />
      ) : isLoading ? (
        <div style={{ textAlign: "center", padding: 80 }}><Spin size="large" /></div>
      ) : (
        <Card>
          <Form form={form} layout="vertical" onFinish={handleFinish}>
            {mode === "schedule" ? <ScheduleFields /> : <LunchFields />}
            <Form.Item style={{ marginBottom: 0 }}>
              <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={saveMut.isPending}>
                Save changes
              </Button>
            </Form.Item>
          </Form>
        </Card>
      )}
    </div>
  );
}

function ScheduleFields() {
  return (
    <Row gutter={16}>
      <Col xs={24} md={12}>
        <Form.Item name="shiftStart" label="Daily shift start" rules={[{ required: true }]}>
          <TimePickerWrapper />
        </Form.Item>
      </Col>
      <Col xs={24} md={12}>
        <Form.Item name="shiftEnd" label="Daily shift end" rules={[{ required: true }]}>
          <TimePickerWrapper />
        </Form.Item>
      </Col>
      <Col xs={24}>
        <Form.Item name="weeklyOffs" label="Weekly off days" rules={[{ required: true }]}>
          <MultiSelect options={WEEKDAYS} placeholder="Select weekly off days" />
        </Form.Item>
      </Col>
    </Row>
  );
}

function LunchFields() {
  return (
    <Row gutter={16}>
      <Col xs={24} md={8}>
        <Form.Item name="lunchAllowedFromTime" label="Allowed from" rules={[{ required: true }]}>
          <TimePickerWrapper />
        </Form.Item>
      </Col>
      <Col xs={24} md={8}>
        <Form.Item name="lunchAllowedToTime" label="Allowed until" rules={[{ required: true }]}>
          <TimePickerWrapper />
        </Form.Item>
      </Col>
      <Col xs={24} md={8}>
        <Form.Item name="lunchDurationMinutes" label="Duration minutes" rules={[{ required: true }]}>
          <InputNumber min={1} max={240} style={{ width: "100%" }} />
        </Form.Item>
      </Col>
    </Row>
  );
}

function TimePickerWrapper({ value, onChange }: { value?: string; onChange?: (v: string) => void }) {
  const dayjsValue: Dayjs | undefined = value ? dayjs(value, "HH:mm") : undefined;
  return (
    <TimePicker
      format="h:mm A"
      value={dayjsValue}
      onChange={(d) => onChange?.(d ? d.format("HH:mm") : "")}
      style={{ width: "100%" }}
    />
  );
}
