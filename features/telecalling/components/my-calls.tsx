"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Badge, Button, Empty, Input, Modal, Pagination, Select, Skeleton, Tag } from "antd";
import { PhoneOutlined, SearchOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { listCampaigns, listMyLeads } from "../services/telecalling-service";
import type { Lead, MyView, TelecallingMeta } from "../types";
import { CallPanel } from "./call-panel";
import { AddNumberModal } from "./add-number-modal";
import { bookingsText, outcomeColor, outcomeText, when } from "./outcome-meta";

const PAGE_SIZE = 30;

/**
 * A telecaller's day: the leads handed to them in four piles — to call,
 * follow-ups, interviews, done — and the one being called beside the list.
 * Saving a call moves straight on to the next lead in the pile.
 */
export function MyCalls({ meta }: { meta: TelecallingMeta }) {
  const [view, setView] = useState<MyView>("queue");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [campaignId, setCampaignId] = useState<number | undefined>();
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [addingNumber, setAddingNumber] = useState(false);
  const [added, setAdded] = useState<Lead | null>(null);

  useEffect(() => {
    const t = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const campaigns = useQuery({ queryKey: ["telecalling", "campaigns"], queryFn: listCampaigns });
  const leads = useQuery({
    queryKey: ["telecalling", "my", view, page, query, campaignId],
    queryFn: () => listMyLeads({ view, page, pageSize: PAGE_SIZE, search: query || undefined, campaignId }),
    placeholderData: (prev) => prev,
  });

  const items = useMemo(() => leads.data?.items ?? [], [leads.data]);
  // Always a lead open: the one picked, or the first when it has left the pile.
  const selected = items.find((l) => l.id === selectedId) ?? items[0] ?? null;

  const counts = leads.data?.counts;
  const hasHero = (campaigns.data ?? []).some((c) => c.audience === "HERO");
  const myCampaigns = (campaigns.data ?? []).filter((c) => c.status === "ACTIVE");

  const piles: { key: MyView; label: string; count?: number; alert?: number }[] = [
    { key: "queue", label: "To call", count: counts?.queue },
    { key: "followups", label: "Follow-ups", count: counts?.followups, alert: counts?.followupsDue },
    ...(hasHero || (counts?.interviews ?? 0) > 0 ? [{ key: "interviews" as MyView, label: "Interviews", count: counts?.interviews }] : []),
    { key: "done", label: "Done", count: counts?.done },
  ];

  const afterSave = (saved: Lead) => {
    // The saved lead usually leaves this pile; open the one after it.
    const index = items.findIndex((l) => l.id === saved.id);
    const next = items[index + 1] ?? items[index - 1];
    setSelectedId(next && next.id !== saved.id ? next.id : null);
  };

  return (
    <div className="tc-my">
      <div className="tc-stats">
        <Stat label="Calls today" value={leads.data?.today.calls} />
        <Stat label="Closed today" value={leads.data?.today.won} tone="success" />
        <Stat label="To call" value={counts?.queue} />
        <Stat label="Follow-ups due" value={counts?.followupsDue} tone={(counts?.followupsDue ?? 0) > 0 ? "warning" : undefined} />
      </div>

      <div className="tc-toolbar">
        <div className="tc-piles">
          {piles.map((p) => (
            <button
              key={p.key}
              type="button"
              className={`tc-pile${view === p.key ? " is-active" : ""}`}
              onClick={() => { setView(p.key); setPage(1); }}
            >
              {p.label}
              <span className="tc-pile-count">{p.count ?? "–"}</span>
              {!!p.alert && <Badge count={`${p.alert} due`} size="small" style={{ marginInlineStart: 6 }} />}
            </button>
          ))}
        </div>
        <div className="tc-filters">
          {myCampaigns.length > 1 && (
            <Select
              allowClear
              placeholder="All campaigns"
              value={campaignId}
              onChange={(v) => { setCampaignId(v); setPage(1); }}
              options={myCampaigns.map((c) => ({ value: c.id, label: c.name }))}
              style={{ minWidth: 180 }}
            />
          )}
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Name, number or city"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 220 }}
          />
          {myCampaigns.length > 0 && (
            <Button icon={<PhoneOutlined />} onClick={() => setAddingNumber(true)}>Add number</Button>
          )}
        </div>
      </div>

      <div className="tc-work">
        <div className="tc-list">
          {leads.isLoading ? (
            <div style={{ padding: 16 }}><Skeleton active paragraph={{ rows: 6 }} /></div>
          ) : items.length === 0 ? (
            <Empty
              style={{ padding: "48px 16px" }}
              description={
                (campaigns.data ?? []).length === 0
                  ? "You are not on any campaign yet"
                  : view === "queue" ? "Nothing left to call. Well done!" : "Nothing here"
              }
            />
          ) : (
            <>
              {items.map((lead) => (
                <LeadRow
                  key={lead.id}
                  lead={lead}
                  meta={meta}
                  view={view}
                  active={lead.id === selected?.id}
                  onClick={() => setSelectedId(lead.id)}
                />
              ))}
              {(leads.data?.total ?? 0) > PAGE_SIZE && (
                <div className="tc-list-pager">
                  <Pagination
                    size="small"
                    simple
                    current={page}
                    pageSize={PAGE_SIZE}
                    total={leads.data?.total}
                    onChange={setPage}
                  />
                </div>
              )}
            </>
          )}
        </div>

        <div className="tc-panel">
          {selected ? (
            <CallPanel key={selected.id} lead={selected} meta={meta} onSaved={afterSave} />
          ) : (
            <Empty style={{ padding: "64px 16px" }} description="Pick someone from the list to call" />
          )}
        </div>
      </div>
      <AddNumberModal
        open={addingNumber}
        campaigns={myCampaigns}
        campaignId={myCampaigns.length === 1 ? myCampaigns[0]!.id : undefined}
        onClose={() => setAddingNumber(false)}
        onAdded={(lead) => { setAddingNumber(false); setAdded(lead); }}
      />
      <Modal title={null} open={added != null} onCancel={() => setAdded(null)} footer={null} width={620} destroyOnHidden>
        {added && <CallPanel key={added.id} lead={added} meta={meta} saveLabel="Save call" onSaved={() => setAdded(null)} />}
      </Modal>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value?: number; tone?: "success" | "warning" }) {
  return (
    <div className={`tc-stat${tone ? ` tc-stat-${tone}` : ""}`}>
      <div className="tc-stat-value">{value ?? "–"}</div>
      <div className="tc-stat-label">{label}</div>
    </div>
  );
}

function LeadRow({ lead, meta, view, active, onClick }: {
  lead: Lead; meta: TelecallingMeta; view: MyView; active: boolean; onClick: () => void;
}) {
  const audience = lead.campaign.audience;
  const due = lead.outcome === "FOLLOW_UP" && lead.followUpAt && dayjs(lead.followUpAt).isBefore(dayjs());
  const hint = view === "followups" ? (lead.followUpAt ? `Call back ${when(lead.followUpAt)}` : "")
    : view === "interviews" ? (lead.interviewAt ? `Interview ${when(lead.interviewAt)}` : "")
      : lead.lastCalledAt ? `Last call ${when(lead.lastCalledAt)}` : lead.city ?? "";
  return (
    <button type="button" className={`tc-lead${active ? " is-active" : ""}`} onClick={onClick}>
      <div className="tc-lead-top">
        <span className="tc-lead-name">{lead.name}</span>
        <Tag color={outcomeColor(meta, audience, lead.outcome)} bordered={false} style={{ marginInlineEnd: 0 }}>
          {outcomeText(meta, audience, lead.outcome, lead.reason)}
        </Tag>
      </div>
      <div className="tc-lead-sub">
        <span>{lead.phone}</span>
        {lead.city && <span>{lead.city}</span>}
        {lead.customer && <span>{bookingsText(lead.customer.bookings)}</span>}
      </div>
      {hint && <div className={`tc-lead-hint${due ? " is-due" : ""}`}>{due ? `Overdue · ${hint}` : hint}</div>}
    </button>
  );
}
