"use client";

import { keepAssignedOptions } from "@/lib/utils/usable-options";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App, Avatar, Button, Card, Col, Drawer, Empty, Form, InputNumber, List,
  Popconfirm, Row, Select, Space, Spin, Tag, TimePicker, Tooltip, Typography,
} from "antd";
import {
  ClockCircleOutlined, DeleteOutlined, EditOutlined, PlusOutlined, SaveOutlined,
  TeamOutlined, UserOutlined,
} from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { listEmployees } from "@/features/employees/services/employees-service";
import { listHeroes } from "@/features/heroes/services/heroes-service";
import { listActiveHubs, listActiveStates } from "@/features/master/services/master-service";
import { formatTime12h } from "@/lib/utils/format-time";
import { MultiSelect } from "@/components/shared/multi-select";
import { getApiErrorMessage } from "@/lib/utils/errors";
import {
  deleteLunchBreak,
  listLunchBreaks,
  saveLunchBreak,
  type LunchBreakCard,
  type LunchBreakValues,
  type LunchSlotMode,
  type OperationalScope,
  type SchedulePerson,
  type WorkScheduleCard,
} from "../services/operational-settings-service";

const { Title, Text, Paragraph } = Typography;

const COLOR_SWATCHES = ["#2563eb", "#7c3aed", "#0f766e", "#dc2626", "#d97706", "#0891b2", "#be185d", "#4f46e5"];

interface LunchFormValues extends LunchBreakValues {
  scope: OperationalScope;
  stateId?: number;
  hubId?: number;
  scheduleColor?: string;
  assignedHeroIds?: number[];
  assignedEmployeeIds?: number[];
  lunchSlotMode: LunchSlotMode;
  lunchSurgeAmount?: number | null;
}

const SLOT_MODE_OPTIONS: Array<{ value: LunchSlotMode; label: string }> = [
  { value: "NORMAL", label: "Sell as usual" },
  { value: "HIDE", label: "Do not offer slots in lunch time" },
  { value: "SURGE", label: "Offer with a lunch-hour surge" },
];

export function LunchBreakView({ hideHeader = false }: { hideHeader?: boolean } = {}) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<LunchFormValues>();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<LunchBreakCard | null>(null);
  const [peopleCard, setPeopleCard] = useState<WorkScheduleCard | null>(null);

  const { data, isLoading } = useQuery({ queryKey: ["lunch-breaks"], queryFn: listLunchBreaks });
  const { data: states = [] } = useQuery({ queryKey: ["states", "active"], queryFn: listActiveStates });
  const { data: hubs = [] } = useQuery({ queryKey: ["hubs", "active"], queryFn: () => listActiveHubs() });
  const { data: heroResult } = useQuery({ queryKey: ["lunch-heroes"], queryFn: () => listHeroes({ limit: 500 }) });
  const { data: employeeResult } = useQuery({ queryKey: ["lunch-employees"], queryFn: () => listEmployees({ page: 1, limit: 500, isActive: true }) });
  const selectedScope = Form.useWatch("scope", form);
  const assignedHeroIds = Form.useWatch("assignedHeroIds", form);
  const assignedEmployeeIds = Form.useWatch("assignedEmployeeIds", form);
  const slotMode = Form.useWatch("lunchSlotMode", form);

  // Active heroes only (the list is active by default), without rejected applications.
  const allHeroes = (heroResult?.heroes ?? []).filter((hero) => hero.status !== "REJECTED");
  const allEmployees = employeeResult?.employees ?? [];

  const hubOptions = useMemo(() => hubs.map((hub) => ({
    value: hub.id,
    label: `${hub.name} (${hub.city.name}, ${hub.city.state.code})`,
  })), [hubs]);

  const saveMutation = useMutation({
    mutationFn: (values: LunchFormValues) => saveLunchBreak(
      {
        scope: values.scope,
        stateId: values.scope === "STATE" ? values.stateId : undefined,
        hubId: values.scope === "HUB" ? values.hubId : undefined,
      },
      {
        lunchDurationMinutes: Number(values.lunchDurationMinutes),
        lunchAllowedFromTime: values.lunchAllowedFromTime,
        lunchAllowedToTime: values.lunchAllowedToTime,
      },
      values.scope === "HUB" ? values.scheduleColor : undefined,
      values.assignedHeroIds ?? [],
      values.assignedEmployeeIds ?? [],
      {
        mode: values.lunchSlotMode,
        surgeAmount: values.lunchSlotMode === "SURGE" ? Number(values.lunchSurgeAmount ?? 0) : 0,
      },
    ),
    onSuccess: () => {
      void message.success("Lunch break saved");
      setDrawerOpen(false);
      setEditing(null);
      void queryClient.invalidateQueries({ queryKey: ["lunch-breaks"] });
      void queryClient.invalidateQueries({ queryKey: ["operational-settings"] });
      void queryClient.invalidateQueries({ queryKey: ["app-settings"] });
    },
    onError: (err: unknown) => void message.error(getApiErrorMessage(err, "Failed to save lunch break")),
  });

  const deleteMutation = useMutation({
    mutationFn: (scopeKey: string) => deleteLunchBreak(scopeKey),
    onSuccess: () => {
      void message.success("Lunch break removed");
      void queryClient.invalidateQueries({ queryKey: ["lunch-breaks"] });
      void queryClient.invalidateQueries({ queryKey: ["operational-settings"] });
      void queryClient.invalidateQueries({ queryKey: ["app-settings"] });
    },
    onError: () => void message.error("Failed to remove lunch break"),
  });

  const openCreate = () => {
    setEditing(null);
    form.setFieldsValue({
      scope: "HUB",
      stateId: undefined,
      hubId: undefined,
      lunchAllowedFromTime: "12:30",
      lunchAllowedToTime: "15:00",
      lunchDurationMinutes: 30,
      scheduleColor: COLOR_SWATCHES[1],
      assignedHeroIds: [],
      assignedEmployeeIds: [],
      lunchSlotMode: "NORMAL",
      lunchSurgeAmount: null,
    });
    setDrawerOpen(true);
  };

  const openEdit = (card: LunchBreakCard) => {
    setEditing(card);
    form.setFieldsValue({
      scope: card.scope,
      stateId: card.stateId ?? undefined,
      hubId: card.hubId ?? undefined,
      lunchAllowedFromTime: card.values.lunchAllowedFromTime,
      lunchAllowedToTime: card.values.lunchAllowedToTime,
      lunchDurationMinutes: card.values.lunchDurationMinutes,
      scheduleColor: card.color,
      assignedHeroIds: card.assignedHeroIds ?? [],
      assignedEmployeeIds: card.assignedEmployeeIds ?? [],
      lunchSlotMode: card.slotPolicy?.mode ?? "NORMAL",
      lunchSurgeAmount: card.slotPolicy?.surgeAmount || null,
    });
    setDrawerOpen(true);
  };

  const cards = data?.breaks ?? [];

  return (
    <div>
      <Row align="middle" justify="space-between" gutter={[16, 16]} style={{ marginBottom: 16 }}>
        {!hideHeader && (
          <Col>
            <Title level={3} style={{ marginBottom: 4 }}>Lunch Break</Title>
            <Paragraph type="secondary" style={{ marginBottom: 0 }}>Lunch windows and duration by global default, state, or hub.</Paragraph>
          </Col>
        )}
        <Col>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>New Lunch Rule</Button>
        </Col>
      </Row>

      <Space wrap style={{ marginBottom: 16 }}>
        <Tag color="purple">{data?.totals.breaks ?? 0} rules</Tag>
        <Tag color="green">{data?.totals.stateOverrides ?? 0} state wise</Tag>
        <Tag color="purple">{data?.totals.hubOverrides ?? 0} hub wise</Tag>
        <Tag color="gold">{data?.totals.people ?? 0} people mapped</Tag>
      </Space>

      {isLoading ? (
        <div style={{ textAlign: "center", padding: 80 }}><Spin size="large" /></div>
      ) : cards.length === 0 ? (
        <Empty description="No lunch rules yet" />
      ) : (
        <div style={{ maxHeight: "calc(100vh - 250px)", overflowY: "auto", paddingRight: 4 }}>
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(310px, 1fr))",
            gap: 16,
          }}>
            {cards.map((card) => (
              <LunchCard
                key={card.scopeKey}
                card={card}
                onEdit={() => openEdit(card)}
                onPeople={() => setPeopleCard(card)}
                onDelete={() => deleteMutation.mutate(card.scopeKey)}
                deleting={deleteMutation.isPending}
              />
            ))}
          </div>
        </div>
      )}

      <Drawer
        title={editing ? `Edit - ${editing.label}` : "New Lunch Rule"}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        width={520}
        destroyOnHidden
        extra={
          <Button type="primary" icon={<SaveOutlined />} loading={saveMutation.isPending} onClick={() => form.submit()}>
            Save
          </Button>
        }
      >
        <Form form={form} layout="vertical" onFinish={(values) => saveMutation.mutate(values)}>
          <Form.Item name="scope" label="Apply to" rules={[{ required: true }]}>
            <Select
              disabled={Boolean(editing)}
              options={[
                { value: "GLOBAL", label: "Global default" },
                { value: "STATE", label: "State wise" },
                { value: "HUB", label: "Specific hub" },
              ]}
            />
          </Form.Item>

          {selectedScope === "STATE" && (
            <Form.Item name="stateId" label="State" rules={[{ required: true, message: "Select a state" }]}>
              <Select
                disabled={Boolean(editing)}
                showSearch
                optionFilterProp="label"
                options={states.map((state) => ({ value: state.id, label: `${state.name} (${state.code})` }))}
              />
            </Form.Item>
          )}

          {selectedScope === "HUB" && (
            <>
              <Form.Item name="hubId" label="Hub" rules={[{ required: true, message: "Select a hub" }]}>
                <Select disabled={Boolean(editing)} showSearch optionFilterProp="label" options={hubOptions} />
              </Form.Item>
              <Form.Item name="scheduleColor" label="Card color">
                <ColorSwatches />
              </Form.Item>
            </>
          )}

          <Row gutter={12}>
            <Col xs={24} md={12}>
              <Form.Item name="lunchAllowedFromTime" label="Allowed from" rules={[{ required: true }]}>
                <TimePickerWrapper />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="lunchAllowedToTime" label="Allowed until" rules={[{ required: true }]}>
                <TimePickerWrapper />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="lunchDurationMinutes" label="Duration minutes" rules={[{ required: true }]}>
            <InputNumber min={1} max={240} style={{ width: "100%" }} />
          </Form.Item>

          <Form.Item
            name="lunchSlotMode"
            label="Booking slots in lunch time"
            extra="Applies to the customer app, dashboard bookings and telesales for the hubs this rule covers. Package visits are never charged a surge."
            rules={[{ required: true }]}
          >
            <Select options={SLOT_MODE_OPTIONS} />
          </Form.Item>
          {slotMode === "SURGE" && (
            <Form.Item
              name="lunchSurgeAmount"
              label="Lunch-hour surge per booking (₹)"
              extra="Added to the customer's bill. All of it goes to the heroes on the job, split equally across the team."
              rules={[{ required: true, message: "Set the surge amount" }]}
            >
              <InputNumber min={1} max={10000} prefix="₹" style={{ width: "100%" }} />
            </Form.Item>
          )}

          <Form.Item name="assignedHeroIds" label="Assign heroes">
            <MultiSelect
              allowClear
              showSearch
              optionFilterProp="label"
              maxTagCount="responsive"
              placeholder="Select heroes for this lunch rule"
              options={keepAssignedOptions(
                allHeroes.map((hero) => ({
                  value: hero.id,
                  label: `${hero.name ?? hero.phone} (${hero.city?.name ?? hero.phone})`,
                })),
                assignedHeroIds,
                editing?.people.list.filter((person) => person.kind === "HERO"),
              )}
            />
          </Form.Item>

          <Form.Item name="assignedEmployeeIds" label="Assign staff">
            <MultiSelect
              allowClear
              showSearch
              optionFilterProp="label"
              maxTagCount="responsive"
              placeholder="Select dashboard users for this lunch rule"
              options={keepAssignedOptions(
                allEmployees.map((employee) => ({
                  value: employee.id,
                  label: `${employee.name} - ${employee.role}`,
                })),
                assignedEmployeeIds,
                editing?.people.list.filter((person) => person.kind === "EMPLOYEE"),
              )}
            />
          </Form.Item>
        </Form>
      </Drawer>

      <PeopleDrawer card={peopleCard} onClose={() => setPeopleCard(null)} />
    </div>
  );
}

function LunchCard({
  card,
  onEdit,
  onPeople,
  onDelete,
  deleting,
}: {
  card: LunchBreakCard;
  onEdit: () => void;
  onPeople: () => void;
  onDelete: () => void;
  deleting: boolean;
}) {
  return (
    <Card
      size="small"
      styles={{ body: { padding: 16 } }}
      style={{ borderTop: `4px solid ${card.color}`, borderRadius: 8, minHeight: 245 }}
    >
      <Space direction="vertical" size={12} style={{ width: "100%" }}>
        <Row justify="space-between" align="top" gutter={12}>
          <Col flex="auto">
            <Space direction="vertical" size={4}>
              <Space wrap>
                <Tag color={scopeColor(card.scope)}>{scopeLabel(card.scope)}</Tag>
                {card.scope === "HUB" && <span style={{ width: 10, height: 10, borderRadius: 999, background: card.color, display: "inline-block" }} />}
              </Space>
              <Text strong style={{ fontSize: 16 }}>{card.label}</Text>
            </Space>
          </Col>
          <Col>
            <Space size={2}>
              <Tooltip title="Edit lunch rule">
                <Button type="text" icon={<EditOutlined />} onClick={onEdit} />
              </Tooltip>
              {card.scope !== "GLOBAL" && (
                <Popconfirm title="Remove this lunch rule?" onConfirm={onDelete}>
                  <Button type="text" danger icon={<DeleteOutlined />} loading={deleting} />
                </Popconfirm>
              )}
            </Space>
          </Col>
        </Row>

        <div>
          <Text type="secondary" style={{ fontSize: 12 }}>Allowed window</Text>
          <div
            style={{
              fontSize: 28,
              fontWeight: 700,
              color: "var(--ant-color-text-heading)",
              lineHeight: 1.2,
            }}
          >
            {formatTime12h(card.values.lunchAllowedFromTime)} - {formatTime12h(card.values.lunchAllowedToTime)}
          </div>
        </div>

        <Space wrap>
          <Tag icon={<ClockCircleOutlined />}>{card.values.lunchDurationMinutes} minutes</Tag>
          <Tag>{card.hubsCovered} hub{card.hubsCovered === 1 ? "" : "s"}</Tag>
          {card.slotPolicy?.mode === "HIDE" && <Tag color="red">No slots in lunch time</Tag>}
          {card.slotPolicy?.mode === "SURGE" && (
            <Tag color="gold">Lunch surge ₹{Number(card.slotPolicy.surgeAmount).toLocaleString("en-IN")}</Tag>
          )}
        </Space>

        <div style={{ borderTop: "1px solid var(--jf-border-subtle)", paddingTop: 12 }}>
          <Row align="middle" justify="space-between" gutter={12}>
            <Col>
              <Space size={12}>
                <Space size={4}><TeamOutlined /><Text>{card.people.total}</Text></Space>
                <Text type="secondary" style={{ fontSize: 12 }}>{card.people.heroes} heroes</Text>
                <Text type="secondary" style={{ fontSize: 12 }}>{card.people.employees} staff</Text>
              </Space>
            </Col>
            <Col>
              <Button size="small" onClick={onPeople}>Names</Button>
            </Col>
          </Row>
          <div style={{ marginTop: 10, minHeight: 24 }}>
            {card.people.names.length > 0 ? (
              <Avatar.Group max={{ count: 5 }}>
                {card.people.names.map((name) => (
                  <Tooltip title={name} key={name}>
                    <Avatar style={{ backgroundColor: card.color }}>{initials(name)}</Avatar>
                  </Tooltip>
                ))}
              </Avatar.Group>
            ) : (
              <Text type="secondary" style={{ fontSize: 12 }}>No mapped people</Text>
            )}
          </div>
        </div>
      </Space>
    </Card>
  );
}

function PeopleDrawer({ card, onClose }: { card: WorkScheduleCard | null; onClose: () => void }) {
  const people = card?.people.list ?? [];
  return (
    <Drawer title={card ? `People - ${card.label}` : "People"} open={Boolean(card)} onClose={onClose} width={460}>
      {people.length === 0 ? (
        <Empty description="No mapped people" />
      ) : (
        <List
          dataSource={people}
          renderItem={(person: SchedulePerson) => (
            <List.Item>
              <List.Item.Meta
                avatar={<Avatar icon={person.kind === "HERO" ? <UserOutlined /> : <TeamOutlined />} />}
                title={<Space><Text strong>{person.name}</Text><Tag>{person.kind === "HERO" ? "Hero" : "Staff"}</Tag></Space>}
                description={
                  <Space direction="vertical" size={0}>
                    <Text type="secondary">{person.subtitle}</Text>
                    {person.hubName && <Text type="secondary">{person.hubName}</Text>}
                  </Space>
                }
              />
            </List.Item>
          )}
        />
      )}
    </Drawer>
  );
}

function ColorSwatches({ value, onChange }: { value?: string; onChange?: (value: string) => void }) {
  return (
    <Space wrap>
      {COLOR_SWATCHES.map((color) => (
        <button
          key={color}
          type="button"
          aria-label={color}
          onClick={() => onChange?.(color)}
          style={{
            width: 30,
            height: 30,
            borderRadius: 8,
            border: value === color ? "3px solid #111827" : "1px solid #d1d5db",
            background: color,
            cursor: "pointer",
          }}
        />
      ))}
    </Space>
  );
}

function TimePickerWrapper({ value, onChange }: { value?: string; onChange?: (value: string) => void }) {
  const dayjsValue: Dayjs | undefined = value ? dayjs(value, "HH:mm") : undefined;
  return (
    <TimePicker
      format="h:mm A"
      value={dayjsValue}
      onChange={(date) => onChange?.(date ? date.format("HH:mm") : "")}
      style={{ width: "100%" }}
    />
  );
}

function scopeLabel(scope: OperationalScope) {
  if (scope === "GLOBAL") return "Global";
  if (scope === "STATE") return "State";
  return "Hub";
}

function scopeColor(scope: OperationalScope) {
  if (scope === "GLOBAL") return "blue";
  if (scope === "STATE") return "green";
  return "purple";
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((part) => part[0]?.toUpperCase()).join("") || "J";
}
