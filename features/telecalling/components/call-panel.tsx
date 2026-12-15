"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, DatePicker, Empty, Input, Select, Skeleton, Tag, Timeline, Tooltip, Typography } from "antd";
import { CopyOutlined, PhoneFilled, WhatsAppOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { listLeadCalls, listServices, logCall } from "../services/telecalling-service";
import type { Lead, OutcomeDef, TelecallingMeta } from "../types";
import { AUDIENCE_LABEL, REGISTERED_LABEL, TONE_COLOR, bookingsText, outcomeColor, outcomeText, when } from "./outcome-meta";

const { Text } = Typography;

/** Quick picks for "call back when", the ones a caller actually says. */
function followUpPresets(): { label: string; value: Dayjs }[] {
  const now = dayjs();
  const tomorrow10 = now.add(1, "day").hour(10).minute(0).second(0);
  return [
    { label: "In 1 hour", value: now.add(1, "hour").second(0) },
    { label: "This evening", value: now.hour() < 17 ? now.hour(18).minute(0).second(0) : now.add(2, "hour").second(0) },
    { label: "Tomorrow 10 AM", value: tomorrow10 },
    { label: "In 3 days", value: tomorrow10.add(2, "day") },
    { label: "Next week", value: tomorrow10.add(6, "day") },
  ];
}

interface Props {
  lead: Lead;
  meta: TelecallingMeta;
  /** After a save: the list refreshes and the caller moves to the next lead. */
  onSaved?: (lead: Lead) => void;
  saveLabel?: string;
}

/**
 * Render with key={lead.id}: the form starts empty for each lead.
 *
 * One lead, being called: the number to dial, what happened last time, and
 * the outcome buttons for this call. Only the fields the chosen outcome needs
 * are shown — a follow-up asks when, a closed deal asks which service, an
 * interview asks the date — so the form is never longer than the call.
 */
export function CallPanel({ lead, meta, onSaved, saveLabel = "Save & next" }: Props) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const audience = lead.campaign.audience;
  const outcomes = meta.outcomes[audience] ?? [];

  const [outcome, setOutcome] = useState<string | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [serviceId, setServiceId] = useState<number | null>(null);
  const [followUpAt, setFollowUpAt] = useState<Dayjs | null>(null);
  const [interviewAt, setInterviewAt] = useState<Dayjs | null>(lead.interviewAt ? dayjs(lead.interviewAt) : null);
  const [notes, setNotes] = useState("");

  const def: OutcomeDef | undefined = outcomes.find((o) => o.key === outcome);
  const needs = (field: OutcomeDef["requires"][number]) => !!def?.requires.includes(field);
  const offersRetry = def?.key === "NOT_CONNECTED";

  const services = useQuery({ queryKey: ["telecalling", "services"], queryFn: listServices, enabled: needs("serviceId"), staleTime: 300_000 });
  const history = useQuery({ queryKey: ["telecalling", "calls", lead.id], queryFn: () => listLeadCalls(lead.id) });

  const missing = useMemo(() => {
    if (!def) return "Pick what the call ended in";
    if (needs("reason") && !reason) return "Pick why";
    if (needs("serviceId") && !serviceId) return "Pick the service";
    if (needs("followUpAt") && !followUpAt) return "Pick when to call back";
    if (needs("interviewAt") && !interviewAt) return "Pick the interview date";
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def, reason, serviceId, followUpAt, interviewAt]);

  const save = useMutation({
    mutationFn: () => logCall(lead.id, {
      outcome: outcome!,
      reason,
      serviceId,
      followUpAt: followUpAt?.toISOString() ?? null,
      interviewAt: interviewAt?.toISOString() ?? null,
      notes: notes.trim() || null,
    }),
    onSuccess: (updated) => {
      void message.success(`${lead.name}: ${outcomeText(meta, audience, updated.outcome, updated.reason)}`);
      void queryClient.invalidateQueries({ queryKey: ["telecalling"] });
      onSaved?.(updated);
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not save the call")),
  });

  const copy = () => {
    void navigator.clipboard?.writeText(lead.phone);
    void message.success("Number copied");
  };

  return (
    <div className="tc-call">
      <div className="tc-call-head">
        <div style={{ minWidth: 0 }}>
          <div className="tc-call-name">{lead.name}</div>
          <div className="tc-call-sub">
            {lead.city && <span>{lead.city}</span>}
            <span>{lead.campaign.name}</span>
            <Tag bordered={false} color={audience === "HERO" ? "purple" : "blue"} style={{ marginInlineEnd: 0 }}>
              {AUDIENCE_LABEL[audience]}
            </Tag>
          </div>
        </div>
        <Tag color={outcomeColor(meta, audience, lead.outcome)} style={{ marginInlineEnd: 0 }}>
          {outcomeText(meta, audience, lead.outcome, lead.reason)}
        </Tag>
      </div>

      {lead.customer && (
        <div className="tc-facts">
          <Tag bordered={false} color={lead.customer.bookings === 0 ? "default" : lead.customer.bookings === 1 ? "blue" : "green"}>
            {bookingsText(lead.customer.bookings)}
          </Tag>
          {lead.customer.lastBookingAt && (
            <Tag bordered={false}>Last booked {dayjs(lead.customer.lastBookingAt).format("D MMM YYYY")}</Tag>
          )}
          <Tag bordered={false}>
            Registered: {REGISTERED_LABEL[lead.customer.registeredFrom]} · {dayjs(lead.customer.registeredAt).format("D MMM YYYY")}
          </Tag>
        </div>
      )}

      <div className="tc-dial">
        <div className="tc-dial-number">
          <span>+91 {lead.phone.slice(0, 5)} {lead.phone.slice(5)}</span>
          <Tooltip title="Copy number">
            <Button type="text" size="small" icon={<CopyOutlined />} onClick={copy} />
          </Tooltip>
        </div>
        <div className="tc-dial-actions">
          <Button type="primary" size="large" icon={<PhoneFilled />} href={`tel:+91${lead.phone}`}>
            Call
          </Button>
          <Button size="large" icon={<WhatsAppOutlined />} href={`https://wa.me/91${lead.phone}`} target="_blank" rel="noreferrer">
            WhatsApp
          </Button>
        </div>
        <div className="tc-dial-meta">
          {lead.callCount === 0 ? "Not called yet" : `Called ${lead.callCount} time${lead.callCount === 1 ? "" : "s"} · last ${when(lead.lastCalledAt)}`}
          {lead.followUpAt && lead.outcome === "FOLLOW_UP" && <> · call back <b>{when(lead.followUpAt)}</b></>}
          {lead.interviewAt && <> · interview <b>{when(lead.interviewAt)}</b></>}
        </div>
      </div>

      <div className="tc-section-label">How did the call go?</div>
      <div className="tc-outcomes">
        {outcomes.map((o) => (
          <button
            key={o.key}
            type="button"
            className={`tc-outcome tc-tone-${o.tone}${outcome === o.key ? " is-active" : ""}`}
            onClick={() => { setOutcome(o.key); setReason(null); }}
          >
            {o.label}
          </button>
        ))}
      </div>

      {def?.reasons && (
        <>
          <div className="tc-section-label">Why?</div>
          <div className="tc-chips">
            {def.reasons.map((r) => (
              <button
                key={r.key}
                type="button"
                className={`tc-chip${reason === r.key ? " is-active" : ""}`}
                onClick={() => setReason(r.key)}
              >
                {r.label}
              </button>
            ))}
          </div>
        </>
      )}

      {needs("serviceId") && (
        <>
          <div className="tc-section-label">Which service?</div>
          <Select
            showSearch
            optionFilterProp="label"
            placeholder="Pick the service sold"
            loading={services.isLoading}
            value={serviceId ?? undefined}
            onChange={(v) => setServiceId(v)}
            options={(services.data ?? []).map((s) => ({ value: s.id, label: s.name }))}
            style={{ width: "100%" }}
          />
        </>
      )}

      {(needs("followUpAt") || offersRetry) && (
        <>
          <div className="tc-section-label">
            {offersRetry ? "Try again at (optional)" : "Call back when?"}
          </div>
          <div className="tc-chips">
            {followUpPresets().map((p) => (
              <button
                key={p.label}
                type="button"
                className={`tc-chip${followUpAt && followUpAt.isSame(p.value, "minute") ? " is-active" : ""}`}
                onClick={() => setFollowUpAt(p.value)}
              >
                {p.label}
              </button>
            ))}
          </div>
          <DatePicker
            showTime={{ format: "h:mm A", minuteStep: 15 }}
            format="ddd D MMM, h:mm A"
            value={followUpAt}
            onChange={setFollowUpAt}
            disabledDate={(d) => d.isBefore(dayjs().startOf("day"))}
            placeholder="Or pick a date and time"
            style={{ width: "100%", marginTop: 8 }}
          />
        </>
      )}

      {needs("interviewAt") && (
        <>
          <div className="tc-section-label">Interview date and time</div>
          <DatePicker
            showTime={{ format: "h:mm A", minuteStep: 15 }}
            format="ddd D MMM, h:mm A"
            value={interviewAt}
            onChange={setInterviewAt}
            disabledDate={(d) => d.isBefore(dayjs().startOf("day"))}
            placeholder="When are they coming to the office?"
            style={{ width: "100%" }}
          />
        </>
      )}

      <div className="tc-section-label">Notes</div>
      <Input.TextArea
        rows={2}
        maxLength={2000}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder={lead.notes ? `Last note: ${lead.notes}` : "Anything the next call should know"}
      />

      <div className="tc-save">
        <Text type="secondary" style={{ fontSize: 12 }}>{missing ?? ""}</Text>
        <Button
          type="primary"
          size="large"
          disabled={!!missing || lead.campaign.status !== "ACTIVE"}
          loading={save.isPending}
          onClick={() => save.mutate()}
        >
          {saveLabel}
        </Button>
      </div>

      <div className="tc-section-label" style={{ marginTop: 20 }}>Call history</div>
      {history.isLoading ? (
        <Skeleton active paragraph={{ rows: 2 }} />
      ) : (history.data ?? []).length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No calls yet" />
      ) : (
        <Timeline
          items={(history.data ?? []).map((call) => {
            const callDef = outcomes.find((o) => o.key === call.outcome);
            return {
              color: callDef ? (TONE_COLOR[callDef.tone] === "default" ? "gray" : TONE_COLOR[callDef.tone]) : "gray",
              content: (
                <div>
                  <Text strong>{outcomeText(meta, audience, call.outcome, call.reason)}</Text>
                  {call.serviceId && services.data && (
                    <Text> · {services.data.find((s) => s.id === call.serviceId)?.name}</Text>
                  )}
                  {call.followUpAt && <Text type="secondary"> · call back {when(call.followUpAt)}</Text>}
                  {call.interviewAt && <Text type="secondary"> · interview {when(call.interviewAt)}</Text>}
                  {call.notes && <div className="tc-history-note">{call.notes}</div>}
                  <div className="tc-history-meta">{call.agent.name} · {when(call.createdAt)}</div>
                </div>
              ),
            };
          })}
        />
      )}
    </div>
  );
}
