"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, App, Button, Drawer, Popconfirm, Tabs, Tooltip } from "antd";
import {
  CalendarOutlined,
  CheckCircleFilled,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  EditOutlined,
  EnvironmentOutlined,
  ExclamationCircleFilled,
  FileProtectOutlined,
  PhoneOutlined,
  ToolOutlined,
  UserOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { useAccess } from "@/features/access/hooks/use-access";
import type { Hero } from "../types";
import { getHeroProfileStatus, getHeroSkills, getHeroWorkSetup, rejectHero, verifyHero } from "../services/heroes-service";
import { ReasonModal } from "./reason-modal";
import { HeroWorkSetupPanel } from "./hero-work-setup-panel";
import { HeroCertificatesTab } from "./hero-certificates-tab";
import { HeroDocumentsPanel } from "./hero-documents-panel";
import { HeroSkillsPanel } from "./hero-skills-panel";
import { HeroOverviewPanel } from "./hero-overview-panel";
import { HeroAvatar, HeroFlags, HeroRating, HeroStateBadge } from "./hero-ui";

interface Props {
  hero: Hero | null;
  onClose: () => void;
  onVerified?: () => void;
  onRejected?: () => void;
  onEdit?: () => void;
  /** Open on this tab. */
  initialTab?: TabKey;
}

type TabKey = "overview" | "documents" | "skills" | "work" | "certificates";

/**
 * A hero's profile: who they are, what is still needed before they can work,
 * and every part of their record — details, documents, skills, schedule and
 * pay, certificates — one tab each. Verify and Reject sit in the header for a
 * hero waiting on them.
 *
 * Kept under its old name so every screen that opened the old modal opens this.
 */
export function HeroApplicationDetailsModal({ hero, onClose, onVerified, onRejected, onEdit, initialTab }: Props) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const { can } = useAccess();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [tab, setTab] = useState<{ heroId: number | null; key: TabKey }>({ heroId: null, key: "overview" });
  const activeTab: TabKey = tab.heroId === hero?.id ? tab.key : initialTab ?? "overview";
  const go = (key: TabKey) => setTab({ heroId: hero?.id ?? null, key });

  const enabled = Boolean(hero);
  const profile = useQuery({ queryKey: ["hero-profile-status", hero?.id], queryFn: () => getHeroProfileStatus(hero!.id), enabled });
  const work = useQuery({ queryKey: ["hero-work-setup", hero?.id], queryFn: () => getHeroWorkSetup(hero!.id), enabled });
  const skills = useQuery({ queryKey: ["hero-skills", hero?.id], queryFn: () => getHeroSkills(hero!.id), enabled });
  const missing = profile.data?.missing ?? [];

  const verify = useMutation({
    mutationFn: () => verifyHero(hero!.id),
    onSuccess: () => {
      void message.success("Hero verified");
      void qc.invalidateQueries({ queryKey: ["heroes"] });
      onVerified?.();
      onClose();
    },
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not verify this hero"), 8),
  });
  const reject = useMutation({
    mutationFn: (reason: string) => rejectHero(hero!.id, reason),
    onSuccess: () => {
      void message.success("Hero rejected");
      void qc.invalidateQueries({ queryKey: ["heroes"] });
      setRejectOpen(false);
      onRejected?.();
      onClose();
    },
    onError: () => void message.error("Could not reject this hero"),
  });

  const canVerify = can("hero.verify");
  const canEdit = can("heroes.edit");
  const pending = hero?.status === "PENDING_APPROVAL";
  // A rejection is not final: the app has no way to apply again, so a hero
  // turned down by mistake, or who has since sorted it out, is verified here.
  const rejected = hero?.status === "REJECTED" && !hero.deletedAt;

  // What stands between this hero and work, each one a way into its tab.
  const docsMissing = missing.filter((item) => item.group === "DOCUMENTS");
  const detailsMissing = missing.filter((item) => !docsMissing.includes(item));
  const skillCount = skills.data?.length ?? 0;
  const ready = [
    {
      key: "overview" as TabKey,
      ok: detailsMissing.length === 0,
      title: "Profile details",
      sub: detailsMissing.length ? `${detailsMissing.length} missing` : "Complete",
      icon: <UserOutlined />,
    },
    {
      key: "documents" as TabKey,
      ok: docsMissing.length === 0,
      title: "Documents",
      sub: docsMissing.length ? `${docsMissing.length} missing` : "All required in",
      icon: <FileProtectOutlined />,
    },
    {
      key: "skills" as TabKey,
      ok: skillCount > 0,
      title: "Skills",
      sub: skillCount ? `${skillCount} service${skillCount === 1 ? "" : "s"}` : "None yet",
      icon: <ToolOutlined />,
    },
    {
      key: "work" as TabKey,
      ok: work.data ? work.data.scheduleId != null : true,
      title: "Schedule",
      sub: work.data?.scheduleId != null ? "Set" : "Not set — cannot punch in",
      icon: <CalendarOutlined />,
    },
  ];

  return (
    <>
      <Drawer
        open={Boolean(hero)}
        onClose={onClose}
        width="min(1040px, 100vw)"
        className="hx-drawer"
        destroyOnHidden
        title={null}
        closable={false}
      >
        {hero ? (
          <>
            <div className="hx-hero-head">
              <HeroAvatar hero={hero} size={64} />
              <div style={{ minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span className="hx-hero-name">{hero.name ?? "No name yet"}</span>
                  <HeroStateBadge hero={hero} size="large" />
                  <HeroFlags hero={hero} />
                </div>
                <div className="hx-hero-meta">
                  <span><PhoneOutlined /> {hero.deletedAt ? hero.deletedPhone ?? hero.phone : hero.phone}</span>
                  <span>#{hero.id}</span>
                  {hero.city || hero.hub ? <span><EnvironmentOutlined /> {[hero.city?.name, hero.hub?.name].filter(Boolean).join(" · ")}</span> : null}
                  <span><ClockCircleOutlined /> Joined {dayjs(hero.createdAt).format("DD MMM YYYY")}</span>
                  <HeroRating hero={hero} />
                </div>
              </div>
              <div className="hx-hero-actions">
                {canEdit && onEdit ? (
                  <Button icon={<EditOutlined />} onClick={() => { onEdit(); onClose(); }}>Edit</Button>
                ) : null}
                {(pending || rejected) && canVerify ? (
                  <>
                    {pending ? (
                      <Button danger icon={<CloseCircleOutlined />} onClick={() => setRejectOpen(true)}>Reject</Button>
                    ) : null}
                    <Popconfirm
                      title="Verify this hero?"
                      description={rejected
                        ? "This overturns the rejection. They become active and can be sent work."
                        : "They become active and can be sent work."}
                      okText="Verify"
                      onConfirm={() => verify.mutate()}
                    >
                      <Tooltip title={missing.length ? `Complete first: ${missing.map((item) => item.label).join(", ")}` : undefined}>
                        <Button type="primary" icon={<CheckCircleOutlined />} loading={verify.isPending} disabled={missing.length > 0}>
                          Verify
                        </Button>
                      </Tooltip>
                    </Popconfirm>
                  </>
                ) : null}
                <Button onClick={onClose}>Close</Button>
              </div>
            </div>

            <div className="hx-body">
              <div className="hx-readiness">
                {ready.map((item) => (
                  <button key={item.key} type="button" className="hx-ready-item" onClick={() => go(item.key)}>
                    <span className={`hx-ready-icon ${item.ok ? "hx-ready-icon--ok" : "hx-ready-icon--todo"}`}>
                      {item.ok ? <CheckCircleFilled /> : <ExclamationCircleFilled />}
                    </span>
                    <span>
                      <div className="hx-ready-title">{item.title}</div>
                      <div className="hx-ready-sub">{item.sub}</div>
                    </span>
                  </button>
                ))}
              </div>

              {pending && missing.length > 0 ? (
                <Alert
                  type="warning"
                  showIcon
                  style={{ marginBottom: 14 }}
                  message={`${missing.length} thing${missing.length === 1 ? "" : "s"} to complete before this hero can be verified`}
                  description={missing.map((item) => item.label).join(" · ")}
                />
              ) : null}

              <Tabs
                className="hx-tabs"
                activeKey={activeTab}
                onChange={(key) => go(key as TabKey)}
                items={[
                  { key: "overview", label: "Overview", children: <HeroOverviewPanel hero={hero} /> },
                  { key: "documents", label: "Documents", children: <HeroDocumentsPanel hero={hero} /> },
                  { key: "skills", label: `Skills${skillCount ? ` (${skillCount})` : ""}`, children: <HeroSkillsPanel heroId={hero.id} /> },
                  {
                    key: "work",
                    label: "Schedule & salary",
                    children: <HeroWorkSetupPanel heroId={hero.id} canEdit={canEdit || canVerify} />,
                  },
                  { key: "certificates", label: "Certificates", children: <HeroCertificatesTab heroId={hero.id} /> },
                ]}
              />
            </div>
          </>
        ) : null}
      </Drawer>

      <ReasonModal
        open={rejectOpen}
        title={`Reject ${hero?.name ?? hero?.phone ?? ""}`}
        actionLabel="Reject"
        loading={reject.isPending}
        onCancel={() => setRejectOpen(false)}
        onConfirm={(reason) => reject.mutate(reason)}
      />
    </>
  );
}

/** The same profile under the name new screens use. */
export const HeroProfileDrawer = HeroApplicationDetailsModal;
