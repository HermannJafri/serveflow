"use client";

import { useCallback, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Input, Modal, Radio, Segmented, Select, Space, Steps, Typography } from "antd";
import { ShoppingOutlined, TeamOutlined, CheckCircleFilled, FileExcelOutlined, UserOutlined } from "@ant-design/icons";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { addCampaignLeads, createCampaign, listAgents, listStates } from "../services/telecalling-service";
import type { AssignMode, Audience, Campaign, CustomerFilters, CustomerPreview, SheetPreview, TelecallingMeta } from "../types";
import { ImportStep } from "./import-step";
import { CustomerSourceStep, DEFAULT_CUSTOMER_FILTERS } from "./customer-source-step";

const { Text } = Typography;

const AUDIENCE_CARDS: { key: Audience; title: string; text: string; icon: React.ReactNode }[] = [
  {
    key: "CUSTOMER",
    title: "Customers",
    text: "Sell services. Calls end in deal closed (with the service), follow up, not interested, out of location or DND.",
    icon: <ShoppingOutlined />,
  },
  {
    key: "HERO",
    title: "Hero recruitment",
    text: "Hire heroes. Calls end in interview scheduled (with the date), follow up, salary low, joined or did not join.",
    icon: <TeamOutlined />,
  },
];

const goodRows = (preview: SheetPreview) =>
  preview.rows.filter((r) => !r.error).map((r) => ({ name: r.name, phone: r.phone, city: r.city }));

/**
 * Mounted only while open, so every opening starts from a blank form.
 *
 * New campaign in three steps — who it is for, who to call (customers from
 * the customer list by default, or an Excel file), and who calls them — or,
 * with `campaign`, another Excel list into an existing one.
 */
export function CreateCampaignModal({ open, onClose, meta, campaign }: {
  open: boolean;
  onClose: (createdId?: number) => void;
  meta: TelecallingMeta;
  campaign?: Campaign;
}) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const importOnly = !!campaign;

  const [step, setStep] = useState(0);
  const [audience, setAudience] = useState<Audience | null>(null);
  const [name, setName] = useState("");
  const [stateId, setStateId] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [preview, setPreview] = useState<SheetPreview | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [agentIds, setAgentIds] = useState<number[]>([]);
  const [source, setSource] = useState<"CUSTOMERS" | "EXCEL">("CUSTOMERS");
  const [filters, setFilters] = useState<CustomerFilters>(DEFAULT_CUSTOMER_FILTERS);
  const [customerPreview, setCustomerPreview] = useState<CustomerPreview | null>(null);
  const onCustomerPreview = useCallback((p: CustomerPreview | null) => setCustomerPreview(p), []);
  const [assignMode, setAssignMode] = useState<AssignMode>("REGION");

  // Heroes come from a spreadsheet; only a customer campaign can use the customer list.
  const fromCustomers = audience === "CUSTOMER" && source === "CUSTOMERS";
  const peopleCount = fromCustomers
    ? Math.min(customerPreview?.total ?? 0, customerPreview?.max ?? Infinity)
    : preview?.valid ?? 0;

  const states = useQuery({ queryKey: ["telecalling", "states"], queryFn: listStates, enabled: open && !importOnly });
  const agents = useQuery({ queryKey: ["telecalling", "agents"], queryFn: listAgents, enabled: open && !importOnly });

  const create = useMutation({
    mutationFn: () => createCampaign({
      name: name.trim(), audience: audience!, stateId, notes: notes.trim() || undefined, agentIds, assignMode,
      ...(fromCustomers ? { source: "CUSTOMERS" as const, customerFilters: filters } : { source: "EXCEL" as const, leads: goodRows(preview!) }),
    }),
    onSuccess: (res) => {
      void message.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ["telecalling"] });
      onClose(res.data?.id);
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not create the campaign")),
  });

  const addMore = useMutation({
    mutationFn: () => addCampaignLeads(campaign!.id, goodRows(preview!)),
    onSuccess: (res) => {
      void message.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ["telecalling"] });
      onClose(campaign!.id);
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not import the list")),
  });

  const steps = [
    { title: "For whom" },
    { title: "Who to call" },
    { title: "Team" },
  ];

  const canNext = step === 0 ? !!audience && name.trim().length > 0 : step === 1 ? peopleCount > 0 : true;
  const perAgent = agentIds.length > 0 ? Math.ceil(peopleCount / agentIds.length) : null;

  if (importOnly) {
    return (
      <Modal
        title={`Import more into “${campaign.name}”`}
        open={open}
        onCancel={() => onClose()}
        width={760}
        destroyOnHidden
        footer={[
          <Button key="c" onClick={() => onClose()}>Cancel</Button>,
          <Button key="ok" type="primary" disabled={!preview || preview.valid === 0} loading={addMore.isPending} onClick={() => addMore.mutate()}>
            Add {preview?.valid ?? 0} people
          </Button>,
        ]}
      >
        <Text type="secondary">
          Numbers already in this campaign are skipped. New people are shared out among its {campaign.agents.length} employee
          {campaign.agents.length === 1 ? "" : "s"}.
        </Text>
        <div style={{ marginTop: 16 }}>
          <ImportStep preview={preview} fileName={fileName} onPreview={(p, f) => { setPreview(p); setFileName(f); }} />
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title="New calling campaign"
      open={open}
      onCancel={() => onClose()}
      width={820}
      destroyOnHidden
      footer={
        <div className="tc-wizard-footer">
          <Button onClick={() => (step === 0 ? onClose() : setStep(step - 1))}>{step === 0 ? "Cancel" : "Back"}</Button>
          {step < 2 ? (
            <Button type="primary" disabled={!canNext} onClick={() => setStep(step + 1)}>Next</Button>
          ) : (
            <Button type="primary" loading={create.isPending} onClick={() => create.mutate()}>
              Create campaign
            </Button>
          )}
        </div>
      }
    >
      <Steps size="small" current={step} items={steps} style={{ margin: "8px 0 24px" }} />

      {step === 0 && (
        <div className="tc-step">
          <div className="tc-label">Who are you calling?</div>
          <div className="tc-audience">
            {AUDIENCE_CARDS.map((card) => (
              <button
                key={card.key}
                type="button"
                className={`tc-audience-card${audience === card.key ? " is-active" : ""}`}
                onClick={() => { setAudience(card.key); setAssignMode(card.key === "CUSTOMER" && source === "CUSTOMERS" ? "REGION" : "EVEN"); }}
              >
                <span className="tc-audience-icon">{card.icon}</span>
                <span className="tc-audience-title">
                  {card.title}
                  {audience === card.key && <CheckCircleFilled className="tc-audience-check" />}
                </span>
                <span className="tc-audience-text">{card.text}</span>
              </button>
            ))}
          </div>

          <div className="tc-grid-2">
            <div>
              <div className="tc-label">Campaign name</div>
              <Input
                value={name}
                maxLength={150}
                onChange={(e) => setName(e.target.value)}
                placeholder={audience === "HERO" ? "e.g. Patna hero hiring — October" : "e.g. Car wash — Kankarbagh leads"}
              />
            </div>
            <div>
              <div className="tc-label">State</div>
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder="Select a state"
                loading={states.isLoading}
                value={stateId ?? undefined}
                onChange={(v) => { setStateId(v ?? null); setFilters((f) => ({ ...f, cityIds: [] })); }}
                options={(states.data ?? []).map((s) => ({ value: s.id, label: s.name }))}
                style={{ width: "100%" }}
              />
            </div>
          </div>
          <div className="tc-label">Notes for the callers (optional)</div>
          <Input.TextArea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="What to offer, what to say, the price to quote…"
          />
        </div>
      )}

      {step === 1 && (
        <div className="tc-step">
          {audience === "CUSTOMER" && (
            <Segmented
              block
              value={source}
              onChange={(v) => { setSource(v as "CUSTOMERS" | "EXCEL"); setAssignMode(v === "CUSTOMERS" ? "REGION" : "EVEN"); }}
              options={[
                { value: "CUSTOMERS", label: <Space><UserOutlined />From our customers</Space> },
                { value: "EXCEL", label: <Space><FileExcelOutlined />From an Excel file</Space> },
              ]}
              style={{ marginBottom: 8 }}
            />
          )}
          {fromCustomers ? (
            <CustomerSourceStep stateId={stateId} filters={filters} onChange={setFilters} onPreview={onCustomerPreview} />
          ) : (
            <>
              <ImportStep preview={preview} fileName={fileName} onPreview={(p, f) => { setPreview(p); setFileName(f); }} />
              <Text type="secondary" style={{ fontSize: 12 }}>
                Up to {meta.maxLeadsPerImport.toLocaleString("en-IN")} people per file. You can import more later.
              </Text>
            </>
          )}
        </div>
      )}

      {step === 2 && (
        <div className="tc-step">
          <div className="tc-label">Which employees will call?</div>
          <Select
            mode="multiple"
            showSearch
            optionFilterProp="label"
            placeholder="Choose employees"
            loading={agents.isLoading}
            value={agentIds}
            onChange={setAgentIds}
            options={(agents.data ?? []).map((a) => ({
              value: a.id,
              label: [a.name, a.designation, a.city].filter(Boolean).join(" · "),
            }))}
            style={{ width: "100%" }}
          />
          <div className="tc-label">How are the people shared out?</div>
          <Radio.Group value={assignMode} onChange={(e) => setAssignMode(e.target.value as AssignMode)} style={{ width: "100%" }}>
            <Space direction="vertical">
              <Radio value="REGION">
                <b>By city and state</b>
                <div className="tc-radio-help">Each employee gets the people in the cities their account covers. People in a city nobody covers are shared among the rest.</div>
              </Radio>
              <Radio value="EVEN">
                <b>Evenly</b>
                <div className="tc-radio-help">The same number to everyone, wherever the people are.</div>
              </Radio>
            </Space>
          </Radio.Group>
          <div className="tc-share">
            {agentIds.length === 0 ? (
              <Text type="secondary">No one chosen yet — you can add employees from the campaign later. Until then nobody gets these calls.</Text>
            ) : assignMode === "REGION" ? (
              <Text>
                <b>{peopleCount.toLocaleString("en-IN")}</b> people go to the <b>{agentIds.length}</b> employee{agentIds.length === 1 ? "" : "s"} by the cities they cover.
              </Text>
            ) : (
              <Text>
                <b>{peopleCount.toLocaleString("en-IN")}</b> people shared between <b>{agentIds.length}</b> employee{agentIds.length === 1 ? "" : "s"} —
                about <b>{perAgent}</b> each.
              </Text>
            )}
          </div>
          <div className="tc-review">
            <div><Text type="secondary">Campaign</Text><div>{name}</div></div>
            <div><Text type="secondary">For</Text><div>{audience === "HERO" ? "Hero recruitment" : "Customers"}</div></div>
            <div><Text type="secondary">State</Text><div>{states.data?.find((s) => s.id === stateId)?.name ?? "Any"}</div></div>
            <div><Text type="secondary">People</Text><div>{peopleCount.toLocaleString("en-IN")}{fromCustomers ? " customers" : ""}</div></div>
          </div>
        </div>
      )}
    </Modal>
  );
}
