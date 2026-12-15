"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App, Avatar, Button, DatePicker, Drawer, Empty, Input, Modal, Progress, Segmented, Select, Skeleton, Space, Table, Tag, Tooltip, Typography,
} from "antd";
import { CloudUploadOutlined, DeleteOutlined, PhoneOutlined, EnvironmentOutlined, PlusOutlined, SearchOutlined, SyncOutlined, TeamOutlined, UserOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { getApiErrorMessage } from "@/lib/utils/errors";
import {
  getCampaign, listAgents, listCampaignLeads, listCampaigns, removeCampaignLeads, setCampaignAgents, syncCampaign, updateCampaign,
} from "../services/telecalling-service";
import type { AssignMode, Campaign, CampaignStatus, Lead, TelecallingMeta } from "../types";
import { CallPanel } from "./call-panel";
import { CreateCampaignModal } from "./create-campaign-modal";
import { AddNumberModal } from "./add-number-modal";
import { AUDIENCE_LABEL, REGISTERED_LABEL, TONE_COLOR, WON_OUTCOMES, allOutcomes, bookingsText, outcomeColor, outcomeText, when } from "./outcome-meta";

const { Text } = Typography;

const STATUS_COLOR: Record<CampaignStatus, string> = { ACTIVE: "green", PAUSED: "gold", CLOSED: "default" };
const STATUS_LABEL: Record<CampaignStatus, string> = { ACTIVE: "Active", PAUSED: "Paused", CLOSED: "Closed" };

const won = (counts: Record<string, number>) => WON_OUTCOMES.reduce((s, k) => s + (counts[k] ?? 0), 0);
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export function CampaignsPanel({ meta }: { meta: TelecallingMeta }) {
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [filter, setFilter] = useState<"open" | "all">("open");
  const [stateId, setStateId] = useState<number | undefined>();
  const campaigns = useQuery({ queryKey: ["telecalling", "campaigns"], queryFn: listCampaigns });

  // The states the campaigns are in, for the dropdown: only ones with a campaign.
  const stateOptions = [...new Map(
    (campaigns.data ?? []).filter((c) => c.state).map((c) => [c.state!.id, c.state!.name]),
  ).entries()]
    .sort((a, b) => a[1].localeCompare(b[1]))
    .map(([value, label]) => ({ value, label }));
  const list = (campaigns.data ?? [])
    .filter((c) => filter === "all" || c.status !== "CLOSED")
    .filter((c) => stateId === undefined || c.state?.id === stateId);

  return (
    <div>
      <div className="tc-toolbar">
        <Space wrap>
          <Segmented
            value={filter}
            onChange={(v) => setFilter(v as "open" | "all")}
            options={[{ value: "open", label: "Running" }, { value: "all", label: "All, with closed" }]}
          />
          <Select
            allowClear
            placeholder="All states"
            style={{ width: 170 }}
            value={stateId}
            onChange={(value?: number) => setStateId(value)}
            options={stateOptions}
          />
        </Space>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>New campaign</Button>
      </div>

      {campaigns.isLoading ? (
        <Skeleton active paragraph={{ rows: 6 }} />
      ) : list.length === 0 && stateId !== undefined ? (
        <div className="tc-empty"><Empty description="No campaigns in this state" /></div>
      ) : list.length === 0 ? (
        <div className="tc-empty">
          <Empty description="No calling campaigns yet">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>Create the first one</Button>
          </Empty>
        </div>
      ) : (
        <div className="tc-cards">
          {list.map((c) => <CampaignCard key={c.id} campaign={c} onOpen={() => setOpenId(c.id)} />)}
        </div>
      )}

      {creating && (
        <CreateCampaignModal
          open
          meta={meta}
          onClose={(id) => { setCreating(false); if (id) setOpenId(id); }}
        />
      )}
      <CampaignDrawer key={openId ?? 0} id={openId} meta={meta} onClose={() => setOpenId(null)} />
    </div>
  );
}

function CampaignCard({ campaign: c, onOpen }: { campaign: Campaign; onOpen: () => void }) {
  const closed = won(c.counts);
  return (
    <button type="button" className="tc-card" onClick={onOpen}>
      <div className="tc-card-head">
        <span className="tc-card-name">{c.name}</span>
        <Tag color={STATUS_COLOR[c.status]} bordered={false} style={{ marginInlineEnd: 0 }}>{STATUS_LABEL[c.status]}</Tag>
      </div>
      <div className="tc-card-meta">
        <Tag color={c.audience === "HERO" ? "purple" : "blue"} bordered={false}>{AUDIENCE_LABEL[c.audience]}</Tag>
        {c.state && <span><EnvironmentOutlined /> {c.state.name}</span>}
        {c.source === "CUSTOMERS" && <span><UserOutlined /> From customers</span>}
        <span>{dayjs(c.createdAt).format("D MMM")}</span>
      </div>
      <Progress percent={pct(c.called, c.total)} size="small" showInfo={false} strokeColor="var(--jf-primary)" />
      <div className="tc-card-numbers">
        <div><b>{c.total}</b><span>people</span></div>
        <div><b>{c.called}</b><span>called</span></div>
        <div><b className="tc-good">{closed}</b><span>{c.audience === "HERO" ? "hired / interviews" : "deals"}</span></div>
        <div><b>{pct(closed, c.called)}%</b><span>conversion</span></div>
      </div>
      <div className="tc-card-foot">
        {c.agents.length === 0 ? (
          <Text type="warning" style={{ fontSize: 12 }}>No employees on it yet</Text>
        ) : (
          <Avatar.Group max={{ count: 5 }} size="small">
            {c.agents.map((a) => (
              <Tooltip key={a.id} title={a.name}>
                <Avatar style={{ background: "var(--jf-primary-soft)", color: "var(--jf-primary-text)" }}>{a.name.charAt(0)}</Avatar>
              </Tooltip>
            ))}
          </Avatar.Group>
        )}
      </div>
    </button>
  );
}

function CampaignDrawer({ id, meta, onClose }: { id: number | null; meta: TelecallingMeta; onClose: () => void }) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [importing, setImporting] = useState(false);
  const [editingTeam, setEditingTeam] = useState(false);
  const [team, setTeam] = useState<number[]>([]);
  const [outcome, setOutcome] = useState<string | undefined>();
  const [agent, setAgent] = useState<string | undefined>();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [calling, setCalling] = useState<Lead | null>(null);
  const [removing, setRemoving] = useState(false);
  const [addingNumber, setAddingNumber] = useState(false);
  const [removeDay, setRemoveDay] = useState<string>(() => dayjs().format("YYYY-MM-DD"));

  useEffect(() => {
    const t = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const detail = useQuery({ queryKey: ["telecalling", "campaign", id], queryFn: () => getCampaign(id!), enabled: id != null });
  const leads = useQuery({
    queryKey: ["telecalling", "campaign-leads", id, page, outcome, agent, query],
    queryFn: () => listCampaignLeads(id!, { page, pageSize: 20, outcome, assignedToId: agent, search: query || undefined }),
    enabled: id != null,
    placeholderData: (prev) => prev,
  });
  const agents = useQuery({ queryKey: ["telecalling", "agents"], queryFn: listAgents, enabled: editingTeam });

  const status = useMutation({
    mutationFn: (next: CampaignStatus) => updateCampaign(id!, { status: next }),
    onSuccess: (res) => { void message.success(res.message); void queryClient.invalidateQueries({ queryKey: ["telecalling"] }); },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not update the campaign")),
  });
  const rename = useMutation({
    mutationFn: (name: string) => updateCampaign(id!, { name }),
    onSuccess: (res) => { void message.success(res.message); void queryClient.invalidateQueries({ queryKey: ["telecalling"] }); },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not rename the campaign")),
  });
  const [teamMode, setTeamMode] = useState<AssignMode>("EVEN");
  const sync = useMutation({
    mutationFn: () => syncCampaign(id!),
    onSuccess: (res) => { void message.success(res.message); void queryClient.invalidateQueries({ queryKey: ["telecalling"] }); },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not add new customers")),
  });
  const saveTeam = useMutation({
    mutationFn: async () => {
      if (detail.data && teamMode !== detail.data.assignMode) await updateCampaign(id!, { assignMode: teamMode });
      return setCampaignAgents(id!, team);
    },
    onSuccess: (res) => {
      void message.success(res.message);
      setEditingTeam(false);
      void queryClient.invalidateQueries({ queryKey: ["telecalling"] });
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not update the team")),
  });

  const removePreview = useQuery({
    queryKey: ["telecalling", "remove-preview", id, removeDay],
    queryFn: () => removeCampaignLeads(id!, removeDay).then((r) => r.data),
    enabled: id != null && removing,
  });
  const removeLeads = useMutation({
    mutationFn: () => removeCampaignLeads(id!, removeDay, true),
    onSuccess: (res) => {
      void message.success(res.message);
      setRemoving(false);
      setPage(1);
      void queryClient.invalidateQueries({ queryKey: ["telecalling"] });
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not remove the leads")),
  });

  const c = detail.data;
  const outcomes = c ? allOutcomes(meta, c.audience) : [];
  const fresh = c?.counts["NEW"] ?? 0;

  return (
    <Drawer
      open={id != null}
      onClose={onClose}
      width={1080}
      destroyOnHidden
      title={c ? (
        <div className="tc-drawer-title">
          <Text
            strong
            style={{ fontSize: "inherit", margin: 0 }}
            editable={{
              tooltip: "Rename",
              maxLength: 150,
              onChange: (next) => {
                const name = next.trim();
                if (name && name !== c.name) rename.mutate(name);
              },
            }}
          >
            {c.name}
          </Text>
          <Tag color={c.audience === "HERO" ? "purple" : "blue"} bordered={false}>{AUDIENCE_LABEL[c.audience]}</Tag>
          {c.state && <Text type="secondary" style={{ fontSize: 13 }}><EnvironmentOutlined /> {c.state.name}</Text>}
          {c.source === "CUSTOMERS" && <Tag bordered={false} icon={<UserOutlined />}>From customers</Tag>}
        </div>
      ) : "Campaign"}
      extra={c && (
        <div className="tc-drawer-actions">
          <Segmented
            size="small"
            value={c.status}
            onChange={(v) => status.mutate(v as CampaignStatus)}
            options={(["ACTIVE", "PAUSED", "CLOSED"] as CampaignStatus[]).map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
          />
          <Button danger icon={<DeleteOutlined />} onClick={() => setRemoving(true)}>Remove leads</Button>
          {c.status !== "CLOSED" && <Button icon={<PhoneOutlined />} onClick={() => setAddingNumber(true)}>Add number</Button>}
          <Button icon={<TeamOutlined />} onClick={() => { setTeam(c.agents.map((a) => a.id)); setTeamMode(c.assignMode); setEditingTeam(true); }}>Team</Button>
          {c.source === "CUSTOMERS" ? (
            <Tooltip title="Customers who match this campaign now and are not on it yet — new sign-ups, say">
              <Button type="primary" icon={<SyncOutlined />} loading={sync.isPending} onClick={() => sync.mutate()}>Add new customers</Button>
            </Tooltip>
          ) : (
            <Button type="primary" icon={<CloudUploadOutlined />} onClick={() => setImporting(true)}>Import more</Button>
          )}
        </div>
      )}
    >
      {!c ? (
        <Skeleton active paragraph={{ rows: 10 }} />
      ) : (
        <div className="tc-drawer">
          {c.notes && <div className="tc-notes">{c.notes}</div>}

          <div className="tc-stats">
            <div className="tc-stat"><div className="tc-stat-value">{c.total}</div><div className="tc-stat-label">People</div></div>
            <div className="tc-stat"><div className="tc-stat-value">{c.called}</div><div className="tc-stat-label">Called · {pct(c.called, c.total)}%</div></div>
            <div className="tc-stat"><div className="tc-stat-value">{fresh}</div><div className="tc-stat-label">Not called yet</div></div>
            <div className="tc-stat tc-stat-success"><div className="tc-stat-value">{won(c.counts)}</div><div className="tc-stat-label">{c.audience === "HERO" ? "Interviews + joined" : "Deals closed"}</div></div>
          </div>

          <div className="tc-two">
            <section className="tc-box">
              <div className="tc-box-title">Where the calls ended</div>
              {outcomes.map((o) => {
                const n = c.counts[o.key] ?? 0;
                return (
                  <button
                    key={o.key}
                    type="button"
                    className={`tc-bar${outcome === o.key ? " is-active" : ""}`}
                    onClick={() => { setOutcome(outcome === o.key ? undefined : o.key); setPage(1); }}
                  >
                    <span className="tc-bar-label"><Tag color={TONE_COLOR[o.tone]} bordered={false}>{o.label}</Tag></span>
                    <Progress percent={pct(n, c.total)} size="small" showInfo={false} strokeColor={`var(--jf-${o.tone === "neutral" ? "text-muted" : o.tone === "info" ? "primary" : o.tone})`} />
                    <span className="tc-bar-n">{n}</span>
                  </button>
                );
              })}
            </section>

            <section className="tc-box">
              <div className="tc-box-title">Team</div>
              <Table
                size="small"
                pagination={false}
                rowKey={(r) => r.agent?.id ?? 0}
                dataSource={c.byAgent}
                locale={{ emptyText: "No one on this campaign yet" }}
                columns={[
                  { title: "Employee", render: (_, r) => r.agent?.name ?? <Text type="secondary">Unassigned</Text> },
                  { title: "Leads", dataIndex: "total", width: 64 },
                  { title: "Called", width: 70, render: (_, r) => r.total - (r.counts["NEW"] ?? 0) },
                  { title: "Won", width: 56, render: (_, r) => <Text type="success">{won(r.counts)}</Text> },
                  { title: "Today", dataIndex: "callsToday", width: 64 },
                ]}
              />
            </section>
          </div>

          <section className="tc-box">
            <div className="tc-box-head">
              <div className="tc-box-title" style={{ margin: 0 }}>People</div>
              <div className="tc-filters">
                <Select
                  allowClear
                  placeholder="Any outcome"
                  value={outcome}
                  onChange={(v) => { setOutcome(v); setPage(1); }}
                  options={[{ value: "NEW", label: "Not called yet" }, ...outcomes.map((o) => ({ value: o.key, label: o.label }))]}
                  style={{ width: 200 }}
                />
                <Select
                  allowClear
                  placeholder="Any employee"
                  value={agent}
                  onChange={(v) => { setAgent(v); setPage(1); }}
                  options={[
                    ...c.agents.map((a) => ({ value: String(a.id), label: a.name })),
                    { value: "none", label: "Unassigned" },
                  ]}
                  style={{ width: 170 }}
                />
                <Input
                  allowClear
                  prefix={<SearchOutlined />}
                  placeholder="Name, number or city"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{ width: 200 }}
                />
              </div>
            </div>
            <Table
              size="small"
              rowKey="id"
              loading={leads.isFetching}
              dataSource={leads.data?.items ?? []}
              onRow={(lead) => ({ onClick: () => setCalling(lead), style: { cursor: "pointer" } })}
              pagination={{
                current: page,
                pageSize: 20,
                total: leads.data?.total ?? 0,
                showSizeChanger: false,
                onChange: setPage,
                showTotal: (t) => `${t} people`,
              }}
              columns={[
                { title: "Name", dataIndex: "name", render: (v: string, r) => <div><div>{v}</div><Text type="secondary" style={{ fontSize: 12 }}>{r.phone}</Text></div> },
                { title: "City", dataIndex: "city", width: 110, render: (v: string | null) => v ?? "—" },
                ...(c.source === "CUSTOMERS" ? [
                  {
                    title: "Bookings",
                    width: 110,
                    render: (_: unknown, r: Lead) => (r.customer ? bookingsText(r.customer.bookings) : "—"),
                  },
                  {
                    title: "Registered",
                    width: 130,
                    // Where and when the customer signed up: the date the lead is from.
                    render: (_: unknown, r: Lead) => (r.customer ? (
                      <div>
                        <div>{REGISTERED_LABEL[r.customer.registeredFrom]}</div>
                        <Text type="secondary" style={{ fontSize: 12 }}>{dayjs(r.customer.registeredAt).format("D MMM YYYY")}</Text>
                      </div>
                    ) : "—"),
                  },
                ] : []),
                // When the person was put on this campaign — the import or the top-up they came with.
                { title: "Added", width: 110, render: (_: unknown, r: Lead) => dayjs(r.createdAt).format("D MMM YYYY") },
                { title: "Employee", width: 140, render: (_, r) => r.assignedTo?.name ?? <Text type="secondary">—</Text> },
                {
                  title: "Outcome",
                  width: 230,
                  render: (_, r) => (
                    <Tag color={outcomeColor(meta, c.audience, r.outcome)} bordered={false}>
                      {outcomeText(meta, c.audience, r.outcome, r.reason)}
                    </Tag>
                  ),
                },
                {
                  title: "Next",
                  width: 170,
                  render: (_, r) => r.outcome === "FOLLOW_UP" ? when(r.followUpAt)
                    : r.outcome === "INTERVIEW_SCHEDULED" ? `Interview ${when(r.interviewAt)}` : "",
                },
                { title: "Calls", dataIndex: "callCount", width: 60 },
                { title: "Last call", width: 150, render: (_, r) => (r.lastCalledAt ? when(r.lastCalledAt) : "—") },
              ]}
            />
          </section>
        </div>
      )}

      {c && importing && (
        <CreateCampaignModal open meta={meta} campaign={c} onClose={() => setImporting(false)} />
      )}

      <Modal
        title="Remove leads added by mistake"
        open={removing}
        onCancel={() => setRemoving(false)}
        onOk={() => removeLeads.mutate()}
        okText={`Remove ${removePreview.data?.count ?? 0} leads`}
        okButtonProps={{ danger: true, disabled: !removePreview.data?.count || removePreview.isFetching }}
        confirmLoading={removeLeads.isPending}
        destroyOnHidden
      >
        <Text type="secondary">
          Removes the people added to this campaign on the chosen day who have not been called yet. Anyone who has
          been called stays, with their calls. This cannot be undone.
        </Text>
        <div style={{ marginTop: 12 }}>
          <DatePicker
            value={dayjs(removeDay)}
            onChange={(d) => d && setRemoveDay(d.format("YYYY-MM-DD"))}
            allowClear={false}
            format="D MMM YYYY"
            disabledDate={(d) => d.isAfter(dayjs(), "day")}
          />
        </div>
        <div style={{ marginTop: 12 }}>
          {removePreview.isFetching ? (
            <Text type="secondary">Counting…</Text>
          ) : removePreview.data ? (
            <Text>
              <strong>{removePreview.data.count}</strong> not-yet-called people added on {dayjs(removeDay).format("D MMM YYYY")} will be removed.
              {removePreview.data.kept > 0 && ` ${removePreview.data.kept} already called will stay.`}
            </Text>
          ) : removePreview.isError ? (
            <Text type="danger">{getApiErrorMessage(removePreview.error, "Could not count the leads")}</Text>
          ) : null}
        </div>
      </Modal>

      <Modal
        title="Who works this campaign"
        open={editingTeam}
        onCancel={() => setEditingTeam(false)}
        onOk={() => saveTeam.mutate()}
        okText="Save and share out"
        confirmLoading={saveTeam.isPending}
        destroyOnHidden
      >
        <Text type="secondary">
          Leads not yet finished are shared out again among the people chosen here. Finished leads stay with whoever
          finished them.
        </Text>
        <Segmented
          block
          value={teamMode}
          onChange={(v) => setTeamMode(v as AssignMode)}
          options={[{ value: "REGION", label: "By city and state" }, { value: "EVEN", label: "Evenly" }]}
          style={{ marginTop: 12 }}
        />
        <Select
          mode="multiple"
          showSearch
          optionFilterProp="label"
          value={team}
          onChange={setTeam}
          loading={agents.isLoading}
          options={(agents.data ?? []).map((a) => ({ value: a.id, label: [a.name, a.designation, a.city].filter(Boolean).join(" · ") }))}
          style={{ width: "100%", marginTop: 12 }}
          placeholder="Choose employees"
        />
      </Modal>

      {c && (
        <AddNumberModal
          open={addingNumber}
          campaigns={[c]}
          campaignId={c.id}
          canAssign
          onClose={() => setAddingNumber(false)}
          onAdded={(lead) => { setAddingNumber(false); setCalling(lead); }}
        />
      )}

      <Modal
        title={null}
        open={calling != null}
        onCancel={() => setCalling(null)}
        footer={null}
        width={620}
        destroyOnHidden
      >
        {calling && (
          <CallPanel key={calling.id} lead={calling} meta={meta} saveLabel="Save call" onSaved={() => setCalling(null)} />
        )}
      </Modal>
    </Drawer>
  );
}
