"use client";

import { PRODUCT_NAME } from "@/constants/product";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert, App, Button, Card, Col, Drawer, Empty, Form, Image, Input, List, Row, Segmented, Select, Space, Spin, Statistic,
  Switch, Table, Tabs, Tag, Tooltip, Typography, Upload,
} from "antd";
import type { InputRef, UploadFile } from "antd";
import type { TextAreaRef } from "antd/es/input/TextArea";
import {
  BarChartOutlined, CheckCircleOutlined, ClockCircleOutlined, CloseCircleOutlined, DownloadOutlined, EditOutlined, EyeOutlined, HistoryOutlined,
  MobileOutlined, PictureOutlined, TeamOutlined, RollbackOutlined, SendOutlined, ThunderboltOutlined, UserOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { useAccess } from "@/features/access/hooks/use-access";
import { listActiveCities, listActiveHubs } from "@/features/master/services/master-service";
import { listActiveCategories, listGroups, listServices } from "@/features/catalog/services/catalog-service";
import { downloadCsv, toCsv, type CsvColumn } from "@/lib/utils/csv";
import { listSettings, saveSettings } from "@/features/settings/services/settings-service";
import {
  TEMPLATE_BODY_MAX,
  TEMPLATE_TITLE_MAX,
  listNotificationTemplates,
  getPushReport,
  listPushHistory,
  previewBroadcast,
  resetNotificationTemplate,
  saveNotificationTemplate,
  sendBroadcast,
  SEGMENT_OPTIONS,
  type BroadcastPreview,
  type BroadcastReach,
  type CustomerSegment,
  type PushReport,
  type NotificationAudience,
  type NotificationTemplate,
  type PushLog,
  type TemplateVariable,
} from "../services/notifications-service";

dayjs.extend(relativeTime);

const { Text, Paragraph } = Typography;
const { TextArea } = Input;

const APP_NAME: Record<NotificationAudience, string> = { HERO: `${PRODUCT_NAME} Hero`, CUSTOMER: PRODUCT_NAME };
const PEOPLE: Record<NotificationAudience, string> = { HERO: "heroes", CUSTOMER: "customers" };

function apiError(error: unknown): string | undefined {
  return (error as { response?: { data?: { message?: string } } } | null)?.response?.data?.message;
}

/** The words with each {placeholder} shown as its example. */
function withExamples(text: string, variables: TemplateVariable[]): string {
  const example = new Map(variables.map((item) => [item.name, item.example]));
  return text.replace(/\{(\w+)\}/g, (match, name: string) => example.get(name) ?? match);
}

/** What the server would refuse (notification-template.service.ts), said while typing. */
function textProblem(template: NotificationTemplate, title: string, body: string): string | null {
  if (!title.trim()) return "Write a title.";
  if (!body.trim()) return "Write a message.";
  if (title.length > TEMPLATE_TITLE_MAX) return `Keep the title to ${TEMPLATE_TITLE_MAX} characters.`;
  if (body.length > TEMPLATE_BODY_MAX) return `Keep the message to ${TEMPLATE_BODY_MAX} characters.`;
  const known = new Set(template.variables.map((item) => item.name));
  for (const [, name] of `${title}\n${body}`.matchAll(/\{(\w+)\}/g)) {
    if (!known.has(name)) return `{${name}} is not something this notification can fill in.`;
  }
  for (const item of template.variables) {
    if (item.required && !`${title}\n${body}`.includes(`{${item.name}}`)) {
      return `Keep {${item.name}} — ${item.description.toLowerCase()}. Without it the message is no use.`;
    }
  }
  return null;
}

/** Roughly what the phone shows. */
function PhonePreview({
  app, title, body, imageUrl, muted = false,
}: { app: string; title: string; body: string; imageUrl?: string; muted?: boolean }) {
  return (
    <div
      style={{
        border: "1px solid var(--ant-color-border-secondary)",
        borderRadius: 14,
        padding: 12,
        background: "var(--ant-color-fill-quaternary)",
        opacity: muted ? 0.5 : 1,
      }}
    >
      <Space align="start" size={10}>
        <div
          style={{
            width: 32, height: 32, borderRadius: 8, background: "#803BA3", color: "#fff",
            display: "grid", placeItems: "center", fontWeight: 700, flex: "none",
          }}
        >
          J
        </div>
        <div style={{ minWidth: 0 }}>
          <Text type="secondary" style={{ fontSize: 11 }}>{app} · now</Text>
          <Text strong style={{ display: "block" }}>{title || "Title"}</Text>
          <Text style={{ whiteSpace: "pre-wrap" }}>{body || "Message"}</Text>
          {imageUrl ? (
            <div style={{ marginTop: 8 }}>
              <Image src={imageUrl} alt="" preview={false} style={{ maxWidth: "100%", borderRadius: 8 }} />
            </div>
          ) : null}
        </div>
      </Space>
    </div>
  );
}

// ── Send a notification ─────────────────────────────────────────────────

interface ComposerValues {
  title: string;
  body: string;
  reach: "ALL" | "CITIES" | "HUB";
  cityIds?: number[];
  hubId?: number;
  segment?: CustomerSegment | "ALL";
  opens?: string;
  opensId?: number;
}

/** What a tap can open in the customer app; the backend keeps the same list. */
const OPENS_OPTIONS = [
  { value: "NONE", label: "Just open the app" },
  { value: "/home", label: "Home" },
  { value: "/bookings", label: "My bookings" },
  { value: "/refer", label: "Refer & earn" },
  { value: "/wallet", label: "Wallet" },
  { value: "/profile/packages", label: "My packages" },
  { value: "/help", label: "Help" },
  { value: "CATEGORY", label: "A service category…" },
  { value: "GROUP", label: "A service group…" },
  { value: "SERVICE", label: "A service…" },
];

const OPENS_PATH: Record<string, string> = { CATEGORY: "/services/category/", GROUP: "/services/group/", SERVICE: "/services/detail/" };

function routeOf(opens: string | undefined, opensId: number | undefined): string | undefined {
  if (!opens || opens === "NONE") return undefined;
  if (OPENS_PATH[opens]) return opensId ? `${OPENS_PATH[opens]}${opensId}` : undefined;
  return opens;
}

function Composer({ audience }: { audience: NotificationAudience }) {
  const { message, modal } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<ComposerValues>();
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const reach = Form.useWatch("reach", form) ?? "ALL";
  const title = Form.useWatch("title", form) ?? "";
  const body = Form.useWatch("body", form) ?? "";
  const cityIds = Form.useWatch("cityIds", form);
  const hubId = Form.useWatch("hubId", form);
  const segment = Form.useWatch("segment", form) ?? "ALL";
  const opens = Form.useWatch("opens", form) ?? "NONE";
  const opensId = Form.useWatch("opensId", form);
  const customers = audience === "CUSTOMER";

  // Both lists hold only the sender's own regions (the server filters them).
  const { data: cities = [] } = useQuery({ queryKey: ["push-cities"], queryFn: () => listActiveCities() });
  const { data: hubs = [] } = useQuery({
    queryKey: ["push-hubs"],
    queryFn: () => listActiveHubs(),
    enabled: audience === "HERO",
  });
  // What a tap can open: only fetched once that kind is picked. Someone without
  // catalogue access gets an empty list and can still pick the fixed screens.
  const catalog = useQuery({
    queryKey: ["push-opens", opens],
    queryFn: async (): Promise<{ value: number; label: string }[]> => {
      if (opens === "CATEGORY") return (await listActiveCategories()).map((c) => ({ value: c.id, label: c.name }));
      if (opens === "GROUP") return (await listGroups()).map((g) => ({ value: g.id, label: g.name }));
      return (await listServices({ active: "true", limit: 500 })).map((sv) => ({ value: sv.id, label: sv.name }));
    },
    enabled: customers && !!OPENS_PATH[opens],
    staleTime: 300_000,
  });

  const route = customers ? routeOf(opens, opensId) : undefined;
  const reachSpec: BroadcastReach = {
    target: audience,
    audience: reach,
    audienceId: reach === "HUB" ? hubId : undefined,
    cityIds: reach === "CITIES" ? cityIds : undefined,
    segment: customers && segment !== "ALL" ? segment : undefined,
  };
  const reachReady = reach === "ALL" || (reach === "CITIES" && (cityIds?.length ?? 0) > 0) || (reach === "HUB" && !!hubId);
  // Who it would reach, recounted whenever the choice of people changes.
  const preview = useQuery({
    queryKey: ["push-preview", audience, reach, cityIds ?? [], hubId ?? null, segment],
    queryFn: () => previewBroadcast(reachSpec),
    enabled: reachReady,
    staleTime: 60_000,
  });

  const image = fileList[0]?.originFileObj;
  const previewUrl = useMemo(() => (image ? URL.createObjectURL(image) : undefined), [image]);
  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const send = useMutation({
    mutationFn: sendBroadcast,
    onSuccess: (result) => {
      const people = result.recipients != null
        ? `${result.recipients} ${result.recipients === 1 ? "person" : "people"}, on `
        : "";
      void message.success(
        `Sent to ${people}${result.sent} phone${result.sent === 1 ? "" : "s"}` +
          (result.failed ? ` · ${result.failed} could not be reached` : "") + ".",
      );
      form.resetFields();
      setFileList([]);
      void queryClient.invalidateQueries({ queryKey: ["push-history", audience] });
    },
    onError: (error) => void message.error(apiError(error) ?? "The notification could not be sent."),
  });

  const chosenCities = cities.filter((city) => cityIds?.includes(city.id)).map((city) => city.name);
  const hubName = hubs.find((hub) => hub.id === hubId)?.name;
  const segmentLabel = customers && segment !== "ALL" ? SEGMENT_OPTIONS.find((o) => o.value === segment)?.label : undefined;
  const where =
    reach === "CITIES" ? `in ${chosenCities.length ? chosenCities.join(", ") : "chosen cities"}`
      : reach === "HUB" ? `at ${hubName ?? "one hub"}`
        : "in your regions";
  const who = `${segmentLabel ? `${PEOPLE[audience]} (${segmentLabel.toLowerCase()})` : PEOPLE[audience]} ${where}`;

  const onFinish = (values: ComposerValues) => {
    const count = preview.data?.people;
    modal.confirm({
      title: `Send this to ${count != null ? `${count.toLocaleString("en-IN")} ` : ""}${who}?`,
      content: "A notification cannot be taken back once it is sent.",
      okText: "Send now",
      onOk: async () => {
        try {
          await send.mutateAsync({
            ...reachSpec,
            title: values.title.trim(),
            body: values.body.trim(),
            route,
            image: image as File | undefined,
          });
        } catch {
          // The error is already shown.
        }
      },
    });
  };

  return (
    <Row gutter={[24, 16]}>
      <Col xs={24} lg={14}>
        <Form form={form} layout="vertical" onFinish={onFinish} initialValues={{ reach: "ALL", segment: "ALL", opens: "NONE" }} requiredMark={false}>
          <Form.Item
            name="title"
            label="Title"
            rules={[{ required: true, whitespace: true, message: "Write a title" }]}
            extra="Keep it short: a phone shows about 40 characters before cutting it off."
          >
            <Input
              maxLength={200}
              placeholder={audience === "HERO" ? "e.g. New bonus scheme this week 🎉" : "e.g. 20% off deep cleaning this weekend"}
            />
          </Form.Item>
          <Form.Item name="body" label="Message" rules={[{ required: true, whitespace: true, message: "Write the message" }]}>
            <TextArea rows={4} maxLength={500} showCount placeholder="What should they know, or do?" />
          </Form.Item>
          <Form.Item
            name="reach"
            label="Send to"
            extra={
              audience === "HERO"
                ? "Verified, active heroes, on every phone they are signed in on."
                : "Customers who have the app and allow notifications. A customer counts in a city where they have an address or a booking."
            }
          >
            <Select
              options={
                audience === "HERO"
                  ? [
                      { value: "ALL", label: "All heroes in your regions" },
                      { value: "CITIES", label: "Heroes in chosen cities" },
                      { value: "HUB", label: "Heroes at one hub" },
                    ]
                  : [
                      { value: "ALL", label: "All customers in your regions" },
                      { value: "CITIES", label: "Customers in chosen cities" },
                    ]
              }
            />
          </Form.Item>
          {reach === "CITIES" ? (
            <Form.Item name="cityIds" label="Cities" rules={[{ required: true, message: "Choose at least one city" }]}>
              <Select
                mode="multiple"
                showSearch
                optionFilterProp="label"
                placeholder="Choose one or more cities, e.g. Ranchi, Patna"
                options={cities.map((city) => ({ value: city.id, label: city.name }))}
              />
            </Form.Item>
          ) : null}
          {reach === "HUB" ? (
            <Form.Item name="hubId" label="Hub" rules={[{ required: true, message: "Choose the hub" }]}>
              <Select
                showSearch
                optionFilterProp="label"
                placeholder="Choose a hub"
                options={hubs.map((hub) => ({ value: hub.id, label: hub.name }))}
              />
            </Form.Item>
          ) : null}
          {customers ? (
            <Form.Item name="segment" label="Which customers" extra="Narrows the cities above to one group of customers.">
              <Select options={SEGMENT_OPTIONS} />
            </Form.Item>
          ) : null}
          {customers ? (
            <Row gutter={12}>
              <Col xs={24} md={OPENS_PATH[opens] ? 10 : 24}>
                <Form.Item
                  name="opens"
                  label="A tap opens"
                  extra={OPENS_PATH[opens] ? undefined : "Needs the newest customer app; older ones just open the app."}
                >
                  <Select options={OPENS_OPTIONS} onChange={() => form.setFieldValue("opensId", undefined)} />
                </Form.Item>
              </Col>
              {OPENS_PATH[opens] ? (
                <Col xs={24} md={14}>
                  <Form.Item
                    name="opensId"
                    label="Which one"
                    rules={[{ required: true, message: "Choose which one" }]}
                    extra="Needs the newest customer app; older ones just open the app."
                  >
                    <Select
                      showSearch
                      optionFilterProp="label"
                      loading={catalog.isLoading}
                      placeholder="Choose"
                      options={catalog.data ?? []}
                      notFoundContent={catalog.isError ? "Could not load the list" : undefined}
                    />
                  </Form.Item>
                </Col>
              ) : null}
            </Row>
          ) : null}
          <Form.Item label="Picture (optional)" extra="Shown large when the notification is opened, on Android phones.">
            <Upload
              listType="picture-card"
              fileList={fileList}
              beforeUpload={() => false}
              onChange={({ fileList: next }) => setFileList(next.slice(-1))}
              accept="image/*"
            >
              {fileList.length === 0 ? (
                <div>
                  <PictureOutlined />
                  <div style={{ marginTop: 8 }}>Add picture</div>
                </div>
              ) : null}
            </Upload>
          </Form.Item>
          <ReachPreview audience={audience} ready={reachReady} loading={preview.isFetching} data={preview.data} failed={preview.isError} />
          <Button type="primary" htmlType="submit" icon={<SendOutlined />} loading={send.isPending} size="large" block>
            Send to {who}
          </Button>
        </Form>
      </Col>
      <Col xs={24} lg={10}>
        <Text type="secondary" style={{ display: "block", marginBottom: 8 }}>How it looks on the phone</Text>
        <PhonePreview app={APP_NAME[audience]} title={title} body={body} imageUrl={previewUrl} />
      </Col>
    </Row>
  );
}

/** "Will reach 1,240 customers on 1,240 phones", and how many in each city. */
function ReachPreview({ audience, ready, loading, data, failed }: {
  audience: NotificationAudience;
  ready: boolean;
  loading: boolean;
  data: BroadcastPreview | undefined;
  failed: boolean;
}) {
  if (!ready) return null;
  return (
    <Alert
      style={{ marginBottom: 16 }}
      type={data && data.people === 0 ? "warning" : "info"}
      showIcon
      icon={<TeamOutlined />}
      message={
        failed ? "Could not count who this would reach."
          : !data ? "Counting who this would reach…"
            : data.people === 0 ? `No ${PEOPLE[audience]} to reach with this choice.`
              : `Will reach ${data.people.toLocaleString("en-IN")} ${data.people === 1 ? PEOPLE[audience].replace(/s$/, "") : PEOPLE[audience]} on ${data.phones.toLocaleString("en-IN")} phone${data.phones === 1 ? "" : "s"}${loading ? " (updating…)" : ""}`
      }
      description={data && data.byCity.length > 0 ? (
        <Space size={[6, 6]} wrap>
          {data.byCity.slice(0, 12).map((row) => (
            <Tag key={row.cityId ?? "none"}>{row.city ?? "City not known"}: {row.people.toLocaleString("en-IN")}</Tag>
          ))}
        </Space>
      ) : undefined}
    />
  );
}

// ── Automatic notifications ─────────────────────────────────────────────

function TemplateEditorForm({ template, onDone }: { template: NotificationTemplate; onDone: () => void }) {
  const { message, modal } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<{ title: string; body: string; enabled: boolean }>();
  const titleRef = useRef<InputRef>(null);
  const bodyRef = useRef<TextAreaRef>(null);
  const [focused, setFocused] = useState<"title" | "body">("body");
  const title = Form.useWatch("title", form) ?? template.current.title;
  const body = Form.useWatch("body", form) ?? template.current.body;
  const enabled = Form.useWatch("enabled", form) ?? template.current.enabled;
  const problem = textProblem(template, title, body);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["notification-templates", template.audience] });
  const save = useMutation({
    mutationFn: (values: { title: string; body: string; enabled: boolean }) => saveNotificationTemplate(template.key, values),
    onSuccess: () => {
      void message.success("Saved. It goes out with these words from now on.");
      void refresh();
      onDone();
    },
    onError: (error) => void message.error(apiError(error) ?? "Could not save."),
  });
  const reset = useMutation({
    mutationFn: () => resetNotificationTemplate(template.key),
    onSuccess: () => {
      void message.success("Back to the default words.");
      void refresh();
      onDone();
    },
    onError: (error) => void message.error(apiError(error) ?? "Could not reset."),
  });

  /** Puts {name} where the cursor is, in whichever box was used last. */
  const insert = (name: string) => {
    const token = `{${name}}`;
    const element = focused === "title" ? titleRef.current?.input : bodyRef.current?.resizableTextArea?.textArea;
    const current = String(form.getFieldValue(focused) ?? "");
    const start = element?.selectionStart ?? current.length;
    const end = element?.selectionEnd ?? current.length;
    form.setFieldValue(focused, current.slice(0, start) + token + current.slice(end));
    requestAnimationFrame(() => {
      element?.focus();
      element?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={template.current}
      onFinish={(values) =>
        save.mutate({
          title: values.title.trim(),
          body: values.body.trim(),
          enabled: template.canDisable ? values.enabled : true,
        })
      }
    >
      <Paragraph type="secondary">
        <ClockCircleOutlined /> {template.when}
      </Paragraph>
      {template.note ? <Alert type="info" showIcon message={template.note} style={{ marginBottom: 16 }} /> : null}
      {template.canDisable ? (
        <Form.Item
          name="enabled"
          label="Send this notification"
          valuePropName="checked"
          extra="Switched off, nothing is sent when this happens."
        >
          <Switch />
        </Form.Item>
      ) : null}
      <Form.Item name="title" label="Title" extra={`${title.length}/${TEMPLATE_TITLE_MAX}`}>
        <Input ref={titleRef} maxLength={TEMPLATE_TITLE_MAX} onFocus={() => setFocused("title")} />
      </Form.Item>
      <Form.Item name="body" label="Message">
        <TextArea ref={bodyRef} rows={4} maxLength={TEMPLATE_BODY_MAX} showCount onFocus={() => setFocused("body")} />
      </Form.Item>
      {template.variables.length ? (
        <div style={{ marginBottom: 16 }}>
          <Text type="secondary" style={{ display: "block", marginBottom: 6 }}>
            Filled in for each person. Click one to add it where the cursor is:
          </Text>
          <Space size={[6, 6]} wrap>
            {template.variables.map((item) => (
              <Tooltip key={item.name} title={`${item.description}. For example: ${item.example}`}>
                <Button size="small" danger={item.required} onClick={() => insert(item.name)}>
                  {`{${item.name}}`}
                  {item.required ? " · must stay" : ""}
                </Button>
              </Tooltip>
            ))}
          </Space>
        </div>
      ) : null}
      {problem ? <Alert type="warning" showIcon message={problem} style={{ marginBottom: 16 }} /> : null}
      <Text type="secondary" style={{ display: "block", marginBottom: 8 }}>Preview, with example details</Text>
      <PhonePreview
        app={APP_NAME[template.audience]}
        title={withExamples(title, template.variables)}
        body={withExamples(body, template.variables)}
        muted={!enabled}
      />
      <Paragraph type="secondary" style={{ marginTop: 12, fontSize: 12 }}>
        Default: <Text strong>{template.title}</Text> — {template.body}
      </Paragraph>
      <Space style={{ marginTop: 8 }}>
        <Button type="primary" htmlType="submit" loading={save.isPending} disabled={Boolean(problem)}>
          Save
        </Button>
        {template.changed ? (
          <Button
            icon={<RollbackOutlined />}
            loading={reset.isPending}
            onClick={() =>
              modal.confirm({
                title: "Go back to the default words?",
                content: `${template.title} — ${template.body}`,
                okText: "Use the default",
                onOk: async () => {
                  try {
                    await reset.mutateAsync();
                  } catch {
                    // The error is already shown.
                  }
                },
              })
            }
          >
            Reset to default
          </Button>
        ) : null}
      </Space>
    </Form>
  );
}

const DUTY_KEYS = {
  enabled: "heroContent.trackingNotificationEnabled",
  title: "heroContent.trackingNotificationTitle",
  body: "heroContent.trackingNotificationBody",
  channel: "heroContent.trackingNotificationChannelName",
} as const;

interface DutyValues {
  enabled: boolean;
  title: string;
  body: string;
  channel: string;
}

function DutyForm({
  initial, canEdit, saving, onSave,
}: { initial: DutyValues; canEdit: boolean; saving: boolean; onSave: (values: DutyValues) => void }) {
  const [form] = Form.useForm<DutyValues>();
  const title = Form.useWatch("title", form) ?? initial.title;
  const body = Form.useWatch("body", form) ?? initial.body;
  const enabled = Form.useWatch("enabled", form) ?? initial.enabled;
  return (
    <Row gutter={[24, 16]}>
      <Col xs={24} lg={14}>
        <Form form={form} layout="vertical" initialValues={initial} onFinish={onSave} disabled={!canEdit}>
          <Form.Item name="enabled" label="Enable optional duty reminders" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item name="title" label="Title" rules={[{ required: true, whitespace: true, message: "Write a title" }]}>
            <Input maxLength={120} />
          </Form.Item>
          <Form.Item name="body" label="Message" rules={[{ required: true, whitespace: true, message: "Write the message" }]}>
            <TextArea rows={2} maxLength={240} showCount />
          </Form.Item>
          <Form.Item
            name="channel"
            label="Android notification channel"
            extra="The name a hero sees for this notification in their phone's notification settings."
          >
            <Input maxLength={60} />
          </Form.Item>
          {canEdit ? (
            <Button type="primary" htmlType="submit" loading={saving}>
              Save
            </Button>
          ) : null}
        </Form>
      </Col>
      <Col xs={24} lg={10}>
        <Text type="secondary" style={{ display: "block", marginBottom: 8 }}>How it looks on the phone</Text>
        <PhonePreview app={APP_NAME.HERO} title={title} body={body} muted={!enabled} />
        <Text type="secondary" style={{ display: "block", fontSize: 12, marginTop: 6 }}>Ongoing · Location in use</Text>
      </Col>
    </Row>
  );
}

/** The ongoing notification while a hero is on duty: an app setting, shown here with the rest. */
function DutyNotificationCard({ canEdit }: { canEdit: boolean }) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const { data: rows, isLoading } = useQuery({ queryKey: ["app-settings"], queryFn: listSettings });
  const save = useMutation({
    mutationFn: saveSettings,
    onSuccess: () => {
      void message.success("Saved. Heroes see it the next time they check in.");
      void queryClient.invalidateQueries({ queryKey: ["app-settings"] });
    },
    onError: (error) => void message.error(apiError(error) ?? "Could not save."),
  });

  const value = (key: string) => rows?.find((row) => row.key === key)?.value;
  const shown = !isLoading && rows && value(DUTY_KEYS.title) !== undefined;

  return (
    <Card
      size="small"
      title="On-duty location notification"
      extra={<Tag color="blue">Stays while checked in</Tag>}
      style={{ marginBottom: 16 }}
      loading={isLoading}
    >
      <Paragraph type="secondary" style={{ marginTop: 0 }}>
        The ongoing notification a hero&apos;s phone shows after they check in, so they know their location is being
        shared. It goes away at checkout. How often the location is sent is in Settings → Hero app content.
      </Paragraph>
      {shown ? (
        <DutyForm
          initial={{
            enabled: value(DUTY_KEYS.enabled) !== "false",
            title: value(DUTY_KEYS.title) ?? "",
            body: value(DUTY_KEYS.body) ?? "",
            channel: value(DUTY_KEYS.channel) ?? "",
          }}
          canEdit={canEdit}
          saving={save.isPending}
          onSave={(values) =>
            save.mutate([
              { key: DUTY_KEYS.enabled, value: String(values.enabled) },
              { key: DUTY_KEYS.title, value: values.title.trim() },
              { key: DUTY_KEYS.body, value: values.body.trim() },
              { key: DUTY_KEYS.channel, value: values.channel.trim() },
            ])
          }
        />
      ) : null}
    </Card>
  );
}

function TemplateRow({
  template, canEdit, onEdit, onToggle, toggling,
}: {
  template: NotificationTemplate;
  canEdit: boolean;
  onEdit: () => void;
  onToggle: () => void;
  toggling: boolean;
}) {
  const { current } = template;
  const actions = [
    template.canDisable ? (
      <Tooltip key="toggle" title={current.enabled ? "Sent. Switch off to stop it." : "Switched off: nothing is sent."}>
        <Switch size="small" checked={current.enabled} disabled={!canEdit} loading={toggling} onChange={onToggle} />
      </Tooltip>
    ) : null,
    template.delivery === "PUSH" && canEdit ? (
      <Button key="edit" size="small" icon={<EditOutlined />} onClick={onEdit}>
        Edit
      </Button>
    ) : null,
  ].filter(Boolean);

  return (
    <List.Item actions={actions}>
      <List.Item.Meta
        title={
          <Space wrap size={6}>
            <Text strong>{template.label}</Text>
            {!current.enabled ? <Tag>Off</Tag> : null}
            {template.changed && current.enabled ? <Tag color="purple">Changed</Tag> : null}
            {!template.canDisable && template.delivery === "PUSH" ? (
              <Tooltip title={template.note}>
                <Tag color="blue">Always sent</Tag>
              </Tooltip>
            ) : null}
            {template.delivery === "APP" ? (
              <Tooltip title={`${template.note ?? ""} Changing these words needs a hero app update.`}>
                <Tag color="gold">Written by the app</Tag>
              </Tooltip>
            ) : null}
          </Space>
        }
        description={
          <Space direction="vertical" size={4} style={{ width: "100%" }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              <ClockCircleOutlined /> {template.when}
            </Text>
            <div style={{ opacity: current.enabled ? 1 : 0.5 }}>
              <Text strong>{withExamples(current.title, template.variables)}</Text>
              <div>{withExamples(current.body, template.variables)}</div>
            </div>
            {template.updatedBy && template.updatedAt ? (
              <Text type="secondary" style={{ fontSize: 11 }}>
                Changed by {template.updatedBy} · {dayjs(template.updatedAt).fromNow()}
              </Text>
            ) : null}
          </Space>
        }
      />
    </List.Item>
  );
}

function AutomaticNotifications({ audience }: { audience: NotificationAudience }) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const { can } = useAccess();
  const canEdit = can("notifications.templates.edit");
  const [editing, setEditing] = useState<NotificationTemplate | null>(null);
  const { data = [], isLoading } = useQuery({
    queryKey: ["notification-templates", audience],
    queryFn: () => listNotificationTemplates(audience),
  });
  const toggle = useMutation({
    mutationFn: (template: NotificationTemplate) =>
      saveNotificationTemplate(template.key, {
        title: template.current.title,
        body: template.current.body,
        enabled: !template.current.enabled,
      }),
    onSuccess: (saved) => {
      void message.success(saved.current.enabled ? `"${saved.label}" is on.` : `"${saved.label}" is off.`);
      void queryClient.invalidateQueries({ queryKey: ["notification-templates", audience] });
    },
    onError: (error) => void message.error(apiError(error) ?? "Could not change it."),
  });

  const groups = useMemo(() => {
    const byGroup = new Map<string, NotificationTemplate[]>();
    for (const template of data) {
      byGroup.set(template.group, [...(byGroup.get(template.group) ?? []), template]);
    }
    return [...byGroup.entries()];
  }, [data]);

  if (isLoading) return <Spin style={{ display: "block", padding: 40 }} />;

  return (
    <>
      <Paragraph type="secondary">
        These go out by themselves when something happens. Words in {"{curly brackets}"} are filled in for each
        person; the list shows them with example details.{" "}
        {canEdit
          ? "Edit the words, or switch off the ones that are optional."
          : "Changing them needs “Change automatic notifications” in Access Control."}
      </Paragraph>
      {audience === "HERO" ? <DutyNotificationCard canEdit={canEdit} /> : null}
      {groups.map(([group, templates]) => (
        <Card key={group} size="small" title={group} style={{ marginBottom: 16 }}>
          <List
            dataSource={templates}
            renderItem={(template) => (
              <TemplateRow
                template={template}
                canEdit={canEdit}
                onEdit={() => setEditing(template)}
                onToggle={() => toggle.mutate(template)}
                toggling={toggle.isPending && toggle.variables?.key === template.key}
              />
            )}
          />
        </Card>
      ))}
      <Drawer
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `Edit: ${editing.label}` : ""}
        size={560}
        destroyOnHidden
      >
        {editing ? <TemplateEditorForm key={editing.key} template={editing} onDone={() => setEditing(null)} /> : null}
      </Drawer>
    </>
  );
}

// ── Sent history ────────────────────────────────────────────────────────

function reachLabel(log: PushLog): string {
  if (log.audience === "CITY") return `City: ${log.audienceName ?? `#${log.audienceId}`}`;
  if (log.audience === "CITIES") return `Cities: ${log.audienceName ?? "chosen cities"}`;
  if (log.audience === "HUB") return `Hub: ${log.audienceName ?? `#${log.audienceId}`}`;
  if (log.audience === "SPECIFIC") return "Chosen heroes";
  return `All ${PEOPLE[log.target]}`;
}

/** The screen a route opens, in words. */
function opensLabel(route: string): string {
  const fixed = OPENS_OPTIONS.find((o) => o.value === route);
  if (fixed) return fixed.label;
  const match = /^\/services\/(category|group|detail)\/(\d+)$/.exec(route);
  if (match) return `${match[1] === "detail" ? "Service" : match[1] === "group" ? "Service group" : "Category"} #${match[2]}`;
  return route;
}

const HISTORY_PAGE_SIZE = 20;

function History({ audience }: { audience: NotificationAudience }) {
  const [page, setPage] = useState(1);
  const [reportId, setReportId] = useState<number | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ["push-history", audience, page],
    queryFn: () => listPushHistory(audience, page, HISTORY_PAGE_SIZE),
  });
  if (isLoading) return <Spin style={{ display: "block", padding: 40 }} />;
  if (!data || data.total === 0) return <Empty description={`Nothing has been sent to ${PEOPLE[audience]} by hand yet.`} />;
  return (
    <>
      <List
        itemLayout="vertical"
        dataSource={data.items}
        pagination={{
          current: page,
          pageSize: HISTORY_PAGE_SIZE,
          total: data.total,
          onChange: setPage,
          showSizeChanger: false,
          showTotal: (total) => `${total} sent`,
        }}
        renderItem={(log) => (
          <List.Item
            key={log.id}
            extra={log.recipientCount > 0 ? (
              <Button icon={<BarChartOutlined />} onClick={() => setReportId(log.id)}>Report</Button>
            ) : null}
          >
            <Space direction="vertical" size={4} style={{ width: "100%" }}>
              <Space wrap size={6}>
                <Tag color="purple">{reachLabel(log)}</Tag>
                {log.segmentLabel ? <Tag color="blue">{log.segmentLabel}</Tag> : null}
                {log.route ? <Tag color="green">Opens: {opensLabel(log.route)}</Tag> : null}
                <Text type="secondary" style={{ fontSize: 12 }}>
                  <ClockCircleOutlined /> {dayjs(log.createdAt).format("D MMM YYYY, h:mm A")} · {dayjs(log.createdAt).fromNow()}
                </Text>
                {log.sentBy ? <Text type="secondary" style={{ fontSize: 12 }}>by {log.sentBy}</Text> : null}
              </Space>
              <Text strong>{log.title}</Text>
              <Paragraph type="secondary" style={{ marginBottom: 0 }} ellipsis={{ rows: 2, expandable: true, symbol: "more" }}>
                {log.body}
              </Paragraph>
              <Space size="large" wrap>
                {log.recipientCount > 0 ? (
                  <Tooltip title="People it was sent to. Someone signed in on two phones is one person.">
                    <Text>
                      <TeamOutlined /> {log.recipientCount} {log.recipientCount === 1 ? "person" : "people"}
                    </Text>
                  </Tooltip>
                ) : null}
                <Tooltip title="Phones Firebase accepted it for. It does not mean the phone showed it or anyone saw it.">
                  <Text type="success">
                    <CheckCircleOutlined /> {log.sentCount} phone{log.sentCount === 1 ? "" : "s"} reached
                  </Text>
                </Tooltip>
                {log.failedCount > 0 ? (
                  <Tooltip title="Phones whose app was uninstalled or signed out since.">
                    <Text type="danger">
                      <CloseCircleOutlined /> {log.failedCount} not reached
                    </Text>
                  </Tooltip>
                ) : null}
                {log.recipientCount > 0 ? (
                  <Tooltip title="Tapped the notification. Counted only from app versions that report taps, so the real number can be higher.">
                    <Text>
                      <EyeOutlined /> {log.openedCount} tapped
                      {` (${Math.round((log.openedCount / log.recipientCount) * 100)}%)`}
                    </Text>
                  </Tooltip>
                ) : null}
                {log.appOpenedCount != null ? (
                  <Tooltip title="Customers it was sent to who used the app within 2 hours after. An estimate: it also counts anyone who would have opened the app anyway.">
                    <Text>
                      <MobileOutlined /> {log.appOpenedCount} opened the app within 2 hrs
                      {log.recipientCount > 0 ? ` (${Math.round((log.appOpenedCount / log.recipientCount) * 100)}%)` : ""}
                    </Text>
                  </Tooltip>
                ) : null}
              </Space>
            </Space>
          </List.Item>
        )}
      />
      <Drawer
        open={reportId != null}
        onClose={() => setReportId(null)}
        width={760}
        title="Notification report"
        destroyOnHidden
      >
        {reportId != null ? <PushReportView id={reportId} /> : null}
      </Drawer>
    </>
  );
}

type PeopleFilter = "ALL" | "TAPPED" | "NOT_TAPPED" | "APP_OPENED";

/** One broadcast in full: reach, taps, the app opened, city by city, and who. */
function PushReportView({ id }: { id: number }) {
  const [filter, setFilter] = useState<PeopleFilter>("ALL");
  const { data, isLoading, isError } = useQuery({ queryKey: ["push-report", id], queryFn: () => getPushReport(id) });
  if (isLoading) return <Spin style={{ display: "block", padding: 40 }} />;
  if (isError || !data) return <Alert type="error" showIcon message="The report could not be loaded." />;
  const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—");
  const people = data.people.filter((p) =>
    filter === "TAPPED" ? !!p.openedAt
      : filter === "NOT_TAPPED" ? !p.openedAt
        : filter === "APP_OPENED" ? p.appOpened === true
          : true);
  const exportCsv = () => {
    const columns: CsvColumn<PushReport["people"][number]>[] = [
      { header: "Name", value: (p) => p.name ?? "" },
      { header: "Phone", value: (p) => p.phone ?? "" },
      { header: "City", value: (p) => p.city ?? "" },
      { header: "Tapped", value: (p) => (p.openedAt ? "Yes" : "No") },
      { header: "Tapped at", value: (p) => (p.openedAt ? dayjs(p.openedAt).format("YYYY-MM-DD HH:mm") : "") },
      ...(data.target === "CUSTOMER" ? [{ header: "Opened the app within 2 hrs", value: (p: PushReport["people"][number]) => (p.appOpened ? "Yes" : "No") }] : []),
    ];
    downloadCsv(`notification-${data.id}-${filter.toLowerCase()}.csv`, toCsv(columns, people, { bom: true }));
  };
  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <div>
        <Text strong>{data.title}</Text>
        <Paragraph type="secondary" style={{ marginBottom: 0 }}>{data.body}</Paragraph>
        <Text type="secondary" style={{ fontSize: 12 }}>
          {dayjs(data.createdAt).format("D MMM YYYY, h:mm A")}
          {data.route ? ` · opens ${opensLabel(data.route)}` : ""}
        </Text>
      </div>
      <Row gutter={[12, 12]}>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Sent to" value={data.recipients} suffix={<Text type="secondary" style={{ fontSize: 12 }}>people</Text>} /></Card></Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Phones reached" value={data.delivered} suffix={<Text type="secondary" style={{ fontSize: 12 }}>{data.failed ? `${data.failed} failed` : ""}</Text>} />
          </Card>
        </Col>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Tapped" value={data.opened} suffix={<Text type="secondary" style={{ fontSize: 12 }}>{pct(data.opened, data.recipients)}</Text>} /></Card></Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Opened the app in 2 hrs"
              value={data.appOpened ?? "—"}
              suffix={data.appOpened != null ? <Text type="secondary" style={{ fontSize: 12 }}>{pct(data.appOpened, data.recipients)}</Text> : null}
            />
          </Card>
        </Col>
      </Row>
      <Text type="secondary" style={{ fontSize: 12 }}>
        Phones do not tell anyone a notification was seen without a tap, so Tapped is the closest count of who looked at it.
        It is counted only from app versions that report taps.
      </Text>
      <Card size="small" title="By city">
        <Table
          size="small"
          rowKey={(row) => row.cityId ?? "none"}
          pagination={false}
          dataSource={data.byCity}
          columns={[
            { title: "City", render: (_, row) => row.city ?? <Text type="secondary">Not known</Text> },
            { title: "Sent to", align: "right", dataIndex: "recipients" },
            { title: "Tapped", align: "right", render: (_, row) => `${row.opened} (${pct(row.opened, row.recipients)})` },
            ...(data.target === "CUSTOMER" ? [{
              title: "Opened the app",
              align: "right" as const,
              render: (_: unknown, row: PushReport["byCity"][number]) => `${row.appOpened ?? 0} (${pct(row.appOpened ?? 0, row.recipients)})`,
            }] : []),
          ]}
        />
      </Card>
      <Card
        size="small"
        title="People"
        extra={<Button size="small" icon={<DownloadOutlined />} onClick={exportCsv} disabled={people.length === 0}>CSV</Button>}
      >
        <Space direction="vertical" size={12} style={{ width: "100%" }}>
          <Segmented<PeopleFilter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: "ALL", label: `All (${data.people.length})` },
              { value: "TAPPED", label: "Tapped" },
              { value: "NOT_TAPPED", label: "Did not tap" },
              ...(data.target === "CUSTOMER" ? [{ value: "APP_OPENED" as const, label: "Opened the app" }] : []),
            ]}
          />
          <Table
            size="small"
            rowKey={(_, index) => String(index)}
            dataSource={people}
            pagination={{ pageSize: 20, showSizeChanger: false }}
            columns={[
              { title: "Name", render: (_, p) => p.name ?? "—" },
              { title: "Phone", render: (_, p) => p.phone ?? "—" },
              { title: "City", render: (_, p) => p.city ?? "—" },
              { title: "Tapped", render: (_, p) => (p.openedAt ? dayjs(p.openedAt).format("D MMM, h:mm A") : <Text type="secondary">—</Text>) },
            ]}
          />
          {data.peopleListed < data.recipients ? (
            <Text type="secondary" style={{ fontSize: 12 }}>
              Showing the first {data.peopleListed.toLocaleString("en-IN")} of {data.recipients.toLocaleString("en-IN")} people, those who tapped first.
            </Text>
          ) : null}
        </Space>
      </Card>
    </Space>
  );
}

function AudiencePanel({ audience }: { audience: NotificationAudience }) {
  const { can } = useAccess();
  return (
    <Tabs
      items={[
        {
          key: "send",
          label: <Space size={6}><SendOutlined />Send a notification</Space>,
          children: can("notifications.send") ? (
            <Composer audience={audience} />
          ) : (
            <Alert
              type="info"
              showIcon
              message="You can see notifications here, but not send them."
              description="Sending needs “Send notifications” in Access Control."
            />
          ),
        },
        {
          key: "automatic",
          label: <Space size={6}><ThunderboltOutlined />Automatic notifications</Space>,
          children: <AutomaticNotifications audience={audience} />,
        },
        {
          key: "history",
          label: <Space size={6}><HistoryOutlined />Sent history</Space>,
          children: <History audience={audience} />,
        },
      ]}
    />
  );
}

/**
 * Admin → Social Posts → Push Notifications: every notification the Hero
 * app and the Customer app show, in one place — sent by hand, or sent by the
 * system when something happens.
 */
export function PushNotificationsTab() {
  return (
    <div>
      <Paragraph type="secondary" style={{ marginBottom: 12 }}>
        Everything heroes and customers are notified about, kept in one place. Pick the app, then send a notification
        by hand, change the words of the ones the system sends by itself, or see what was sent.
      </Paragraph>
      <Tabs
        type="card"
        items={[
          {
            key: "HERO",
            label: <Space size={6}><MobileOutlined />Heroes · Hero app</Space>,
            children: <AudiencePanel audience="HERO" />,
          },
          {
            key: "CUSTOMER",
            label: <Space size={6}><UserOutlined />Customers · Customer app</Space>,
            children: <AudiencePanel audience="CUSTOMER" />,
          },
        ]}
      />
    </div>
  );
}
