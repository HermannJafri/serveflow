"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Button,
  Checkbox,
  Dropdown,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Table,
  Tooltip,
  Typography,
  type MenuProps,
  type TableProps,
} from "antd";
import {
  CalendarOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  EnvironmentOutlined,
  MoreOutlined,
  PauseCircleOutlined,
  PoweroffOutlined,
  SearchOutlined,
  StopOutlined,
  TeamOutlined,
  UndoOutlined,
  UserAddOutlined,
  UsergroupAddOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import apiClient from "@/services/api/client";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { useAccess } from "@/features/access/hooks/use-access";
import { TypewriterSearchInput } from "@/components/search/typewriter-search-input";
import { WORK_TYPE_LABELS } from "../constants";
import type { Hero } from "../types";
import {
  blacklistHero,
  deleteHero,
  getHeroStats,
  listHeroes,
  purgeHero,
  restoreHero,
  setHeroCheckInAnywhere,
  setHeroTeamEligible,
  setHeroWorksOnWeeklyOffs,
  toggleHero,
} from "../services/heroes-service";
import { HeroFormDrawer } from "./hero-form-drawer";
import { HeroApplicationDetailsModal } from "./hero-application-details-modal";
import { ReasonModal } from "./reason-modal";
import { ACCOUNT_STATES, HeroAvatar, HeroFlags, HeroRating, HeroStateBadge, type AccountState } from "./hero-ui";

const { Text } = Typography;

/** Weekday codes as the backend stores them, in week order. */
const WEEKDAY_OPTIONS = [
  { label: "Mon", value: "MON" },
  { label: "Tue", value: "TUE" },
  { label: "Wed", value: "WED" },
  { label: "Thu", value: "THU" },
  { label: "Fri", value: "FRI" },
  { label: "Sat", value: "SAT" },
  { label: "Sun", value: "SUN" },
];

interface City {
  id: number;
  name: string;
}

type Blacklist = "ALL" | "ONLY" | "HIDE";

/**
 * Heroes: the directory. Who is on the roster and in what state, filtered to
 * the slice wanted; a row opens the hero's profile, and everything else that
 * can be done to a hero sits in its menu.
 */
export function HeroDetailsTab({ onCountChange }: { onCountChange?: (count: number) => void } = {}) {
  const { message, modal } = App.useApp();
  const { can, isSuperAdmin } = useAccess();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [accountState, setAccountState] = useState<AccountState | undefined>();
  const [cityId, setCityId] = useState<number | undefined>();
  const [blacklist, setBlacklist] = useState<Blacklist>("ALL");
  const [page, setPage] = useState(1);
  const [selectedKeys, setSelectedKeys] = useState<number[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editHero, setEditHero] = useState<Hero | undefined>();
  const [profileHero, setProfileHero] = useState<Hero | null>(null);
  const [blacklistTarget, setBlacklistTarget] = useState<Hero | null>(null);
  const [weeklyOffHero, setWeeklyOffHero] = useState<Hero | null>(null);
  const [weeklyOffDays, setWeeklyOffDays] = useState<string[]>([]);

  const { data: cities = [] } = useQuery<City[]>({
    queryKey: ["cities-active"],
    queryFn: () => apiClient.get<{ data: City[] }>("/geography/cities", { params: { active: "true" } }).then((r) => r.data.data),
  });
  const { data: stats } = useQuery({ queryKey: ["heroes", "stats", cityId], queryFn: () => getHeroStats({ cityId }) });
  const { data, isLoading } = useQuery({
    queryKey: ["heroes", "details", { search, accountState, cityId, blacklist, page }],
    queryFn: () =>
      listHeroes({
        search: search || undefined,
        accountState,
        cityId,
        isBlacklisted: blacklist === "ONLY" ? true : blacklist === "HIDE" ? false : undefined,
        // No state picked means every hero, not only the switched-on ones.
        isActive: accountState ? undefined : "all",
        page,
        limit: 20,
      }),
  });

  useEffect(() => {
    if (data) onCountChange?.(data.total);
  }, [data, onCountChange]);

  const refresh = () => void qc.invalidateQueries({ queryKey: ["heroes"] });
  const done = (text: string) => () => { void message.success(text); refresh(); };
  const failed = (fallback: string) => (error: unknown) => void message.error(getApiErrorMessage(error, fallback), 6);

  const toggle = useMutation({ mutationFn: toggleHero, onSuccess: done("Status updated"), onError: failed("Could not change the status") });
  // Waives the hub-radius gate for one hero: pre-dawn subscription rounds go
  // straight from home to the customer. Super admin only, on the server too.
  const checkInAnywhere = useMutation({
    mutationFn: ({ id, allowed }: { id: number; allowed: boolean }) => setHeroCheckInAnywhere(id, allowed),
    onSuccess: (_d, v) => { void message.success(v.allowed ? "Can now check in from anywhere" : "Hub radius required again"); refresh(); },
    onError: failed("Could not change the check-in rule"),
  });
  // Works in a day team, or alone (the early-morning car wash).
  const teamEligible = useMutation({
    mutationFn: ({ id, eligible }: { id: number; eligible: boolean }) => setHeroTeamEligible(id, eligible),
    onSuccess: (_d, v) => { void message.success(v.eligible ? "Now works in a day team" : "Now works alone"); refresh(); },
    onError: failed("Could not change the team setting"),
  });
  const weeklyOff = useMutation({
    mutationFn: ({ id, weekdays }: { id: number; weekdays: string[] }) => setHeroWorksOnWeeklyOffs(id, weekdays),
    onSuccess: (_d, v) => {
      void message.success(v.weekdays.length ? `Works on ${v.weekdays.join(", ")}` : "Follows the standard weekly offs");
      setWeeklyOffHero(null);
      refresh();
    },
    onError: failed("Could not change weekly offs"),
  });
  const blacklistMut = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => blacklistHero(id, reason),
    onSuccess: () => { void message.success("Hero blacklisted"); setBlacklistTarget(null); refresh(); },
    onError: failed("Could not blacklist"),
  });
  const remove = useMutation({ mutationFn: deleteHero, onSuccess: done("Hero deleted"), onError: failed("Could not delete the hero") });
  const restore = useMutation({ mutationFn: restoreHero, onSuccess: done("Hero restored"), onError: failed("Could not restore this hero") });
  const purge = useMutation({ mutationFn: purgeHero, onSuccess: done("Hero permanently deleted"), onError: failed("Could not delete permanently") });
  const bulkDelete = useMutation({
    mutationFn: async (ids: number[]) => { await Promise.all(ids.map((id) => deleteHero(id))); },
    onSuccess: (_d, ids) => { void message.success(`Deleted ${ids.length} hero${ids.length === 1 ? "" : "es"}`); setSelectedKeys([]); refresh(); },
    onError: failed("Bulk delete failed"),
  });

  const openEdit = (hero?: Hero) => { setEditHero(hero); setFormOpen(true); };

  const menuFor = (hero: Hero): MenuProps["items"] => {
    if (hero.deletedAt) {
      return [
        { key: "restore", icon: <UndoOutlined />, label: "Restore account", onClick: () => restore.mutate(hero.id) },
        ...(can("heroes.delete-permanent")
          ? [{
              key: "purge", icon: <DeleteOutlined />, danger: true, label: "Delete permanently",
              onClick: () => modal.confirm({
                title: `Delete #${hero.id} permanently?`,
                content: "Removes this record, its documents and profile for good. Only possible if the hero never worked — otherwise you are told what keeps it.",
                okText: "Delete permanently",
                okButtonProps: { danger: true },
                onOk: () => purge.mutateAsync(hero.id),
              }),
            }]
          : []),
      ];
    }
    const weekly = hero.worksOnWeeklyOffs ?? [];
    return [
      { key: "open", icon: <TeamOutlined />, label: "Open profile", onClick: () => setProfileHero(hero) },
      { key: "edit", icon: <EditOutlined />, label: "Edit details", onClick: () => openEdit(hero) },
      { type: "divider" },
      {
        key: "toggle", icon: hero.isActive ? <PauseCircleOutlined /> : <PoweroffOutlined />,
        label: hero.isActive ? "Deactivate" : "Activate", onClick: () => toggle.mutate(hero.id),
      },
      {
        key: "weekly", icon: <CalendarOutlined />,
        label: weekly.length ? `Works on weekly offs (${weekly.join(", ")})` : "Work on weekly offs…",
        onClick: () => { setWeeklyOffDays(weekly); setWeeklyOffHero(hero); },
      },
      {
        key: "team", icon: <UsergroupAddOutlined />,
        label: hero.teamEligible === false ? "Work in a day team" : "Works alone (no team)",
        onClick: () => teamEligible.mutate({ id: hero.id, eligible: hero.teamEligible === false }),
      },
      ...(isSuperAdmin
        ? [{
            key: "anywhere", icon: <EnvironmentOutlined />,
            label: hero.canCheckInAnywhere ? "Require hub radius for check-in" : "Allow check-in from anywhere",
            onClick: () => checkInAnywhere.mutate({ id: hero.id, allowed: !hero.canCheckInAnywhere }),
          }]
        : []),
      { type: "divider" },
      ...(!hero.isBlacklisted
        ? [{ key: "blacklist", icon: <StopOutlined />, danger: true, label: "Blacklist…", onClick: () => setBlacklistTarget(hero) }]
        : []),
      {
        key: "delete", icon: <DeleteOutlined />, danger: true, label: "Delete",
        onClick: () => modal.confirm({
          title: `Delete ${hero.name ?? hero.phone}?`,
          content: "The account is closed and signed out, and its number freed. Restore it any time from Deleted.",
          okText: "Delete",
          okButtonProps: { danger: true },
          onOk: () => remove.mutateAsync(hero.id),
        }),
      },
    ];
  };

  const columns: TableProps<Hero>["columns"] = [
    {
      title: "Hero",
      fixed: "left",
      width: 260,
      render: (_, hero) => (
        <div className="hx-person">
          <HeroAvatar hero={hero} size={38} />
          <div style={{ minWidth: 0 }}>
            <div className="hx-person-name">{hero.name ?? "No name yet"}</div>
            <div className="hx-person-sub">
              {hero.deletedAt ? hero.deletedPhone ?? hero.phone : hero.phone} · #{hero.id}
            </div>
          </div>
        </div>
      ),
    },
    {
      title: "Status",
      width: 190,
      render: (_, hero) => (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4, alignItems: "center" }}>
          <HeroStateBadge hero={hero} />
          <HeroFlags hero={hero} />
        </div>
      ),
    },
    {
      title: "Works as",
      width: 220,
      render: (_, hero) => {
        const roles = hero.jobRoles?.map((role) => role.name) ?? [];
        return (
          <div>
            {roles.length ? (
              <Tooltip title={roles.join(", ")}>
                <div className="hx-chips">
                  {roles.slice(0, 2).map((name) => <span key={name} className="hx-chip">{name}</span>)}
                  {roles.length > 2 ? <span className="hx-chip">+{roles.length - 2}</span> : null}
                </div>
              </Tooltip>
            ) : <Text type="secondary">—</Text>}
            {hero.workType ? <div className="hx-person-sub" style={{ marginTop: 3 }}>{WORK_TYPE_LABELS[hero.workType] ?? hero.workType}</div> : null}
          </div>
        );
      },
    },
    {
      title: "Location",
      width: 170,
      render: (_, hero) => (
        <div>
          <div>{hero.city?.name ?? <Text type="secondary">—</Text>}</div>
          {hero.hub ? <div className="hx-person-sub">{hero.hub.name}</div> : null}
        </div>
      ),
    },
    { title: "Rating", width: 110, render: (_, hero) => <HeroRating hero={hero} /> },
    {
      title: "Jobs",
      width: 70,
      align: "right",
      render: (_, hero) => <Text>{hero.totalBookings ?? 0}</Text>,
    },
    {
      title: "Joined",
      width: 120,
      render: (_, hero) => <Text type="secondary" style={{ fontSize: 12.5 }}>{dayjs(hero.createdAt).format("DD MMM YYYY")}</Text>,
    },
    {
      title: "",
      key: "actions",
      fixed: "right",
      width: 110,
      render: (_, hero) => (
        <div style={{ display: "flex", gap: 4, justifyContent: "flex-end" }} onClick={(e) => e.stopPropagation()}>
          {!hero.deletedAt ? (
            <Button size="small" onClick={() => setProfileHero(hero)}>Open</Button>
          ) : (
            <Button size="small" icon={<UndoOutlined />} loading={restore.isPending && restore.variables === hero.id} onClick={() => restore.mutate(hero.id)}>
              Restore
            </Button>
          )}
          <Dropdown menu={{ items: menuFor(hero) }} trigger={["click"]} placement="bottomRight">
            <Button size="small" type="text" icon={<MoreOutlined />} aria-label="More actions" />
          </Dropdown>
        </div>
      ),
    },
  ];

  const kpis: { label: string; value: number | undefined; color: string; icon: React.ReactNode; state?: AccountState }[] = [
    { label: "All heroes", value: stats?.total, color: "#7c3aed", icon: <TeamOutlined /> },
    { label: "Active", value: stats?.ACTIVE, color: "#059669", icon: <CheckCircleOutlined />, state: "ACTIVE" },
    { label: "Pending", value: stats?.PENDING, color: "#D97706", icon: <ClockCircleOutlined />, state: "PENDING" },
    { label: "Inactive", value: stats?.INACTIVE, color: "#DC2626", icon: <PauseCircleOutlined />, state: "INACTIVE" },
    { label: "Deleted", value: stats?.DELETED, color: "#475569", icon: <DeleteOutlined />, state: "DELETED" },
  ];

  return (
    <>
      <div className="hx-kpis">
        {kpis.map((kpi) => {
          const active = kpi.state ? accountState === kpi.state : accountState === undefined;
          return (
            <button
              key={kpi.label}
              type="button"
              className={`hx-kpi${active ? " hx-kpi--active" : ""}`}
              style={{ ["--hx-accent" as string]: kpi.color }}
              onClick={() => { setAccountState(kpi.state && accountState !== kpi.state ? kpi.state : undefined); setPage(1); }}
            >
              <span className="hx-kpi-icon">{kpi.icon}</span>
              <span>
                <div className="hx-kpi-label">{kpi.label}</div>
                <div className="hx-kpi-value">{kpi.value?.toLocaleString("en-IN") ?? "—"}</div>
              </span>
            </button>
          );
        })}
      </div>

      <div className="hx-toolbar">
        <div className="hx-toolbar-filters">
          <TypewriterSearchInput
            prefix={<SearchOutlined />}
            value={search}
            onChange={(event) => { setSearch(event.target.value); setPage(1); }}
            style={{ width: 260 }}
            allowClear
          />
          <Select
            placeholder="All cities"
            allowClear
            showSearch
            optionFilterProp="label"
            style={{ width: 160 }}
            value={cityId}
            onChange={(value) => { setCityId(value); setPage(1); }}
            options={cities.map((city) => ({ value: city.id, label: city.name }))}
          />
          <Select
            placeholder="Any status"
            allowClear
            style={{ width: 150 }}
            value={accountState}
            onChange={(value) => { setAccountState(value); setPage(1); }}
            options={ACCOUNT_STATES.map((state) => ({
              value: state.value,
              label: <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><span className="hx-dot" style={{ background: state.color }} />{state.label}</span>,
            }))}
          />
          <Segmented<Blacklist>
            value={blacklist}
            onChange={(value) => { setBlacklist(value); setPage(1); }}
            options={[
              { label: "All", value: "ALL" },
              { label: "Blacklisted", value: "ONLY" },
              { label: "Not blacklisted", value: "HIDE" },
            ]}
          />
          {selectedKeys.length > 0 ? (
            <Popconfirm
              title={`Delete ${selectedKeys.length} hero${selectedKeys.length === 1 ? "" : "es"}?`}
              description="Each account is closed and its number freed. Restore any of them from Deleted."
              okText="Delete"
              okButtonProps={{ danger: true }}
              onConfirm={() => bulkDelete.mutate(selectedKeys)}
            >
              <Button danger icon={<DeleteOutlined />} loading={bulkDelete.isPending}>Delete {selectedKeys.length}</Button>
            </Popconfirm>
          ) : null}
        </div>
        <Button type="primary" icon={<UserAddOutlined />} onClick={() => openEdit(undefined)}>Add hero</Button>
      </div>

      <Table
        rowKey="id"
        className="hero-details-table"
        dataSource={data?.heroes ?? []}
        columns={columns}
        loading={isLoading}
        size="middle"
        scroll={{ x: "max-content", y: "var(--dashboard-table-max-height, max(380px, calc(100vh - 300px)))" }}
        rowSelection={{ selectedRowKeys: selectedKeys, onChange: (keys) => setSelectedKeys(keys as number[]) }}
        onRow={(hero) => ({
          onClick: (event) => {
            // The row's checkbox selects; it does not open the profile.
            if ((event.target as HTMLElement).closest(".ant-table-selection-column")) return;
            if (!hero.deletedAt) setProfileHero(hero);
          },
          style: { cursor: hero.deletedAt ? "default" : "pointer" },
        })}
        pagination={{
          current: page,
          pageSize: 20,
          total: data?.total ?? 0,
          onChange: setPage,
          showSizeChanger: false,
          showTotal: (total) => `${total.toLocaleString("en-IN")} heroes`,
        }}
      />

      <HeroFormDrawer open={formOpen} hero={editHero} onClose={() => setFormOpen(false)} onSaved={() => setFormOpen(false)} />

      <HeroApplicationDetailsModal
        hero={profileHero}
        onClose={() => setProfileHero(null)}
        onVerified={() => setProfileHero(null)}
        onRejected={() => setProfileHero(null)}
        onEdit={() => { if (profileHero) openEdit(profileHero); }}
      />

      <Modal
        open={Boolean(weeklyOffHero)}
        title={`Weekly offs for ${weeklyOffHero?.name ?? weeklyOffHero?.phone ?? ""}`}
        okText="Save"
        confirmLoading={weeklyOff.isPending}
        onCancel={() => setWeeklyOffHero(null)}
        onOk={() => weeklyOffHero && weeklyOff.mutate({ id: weeklyOffHero.id, weekdays: weeklyOffDays })}
        destroyOnHidden
      >
        <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
          Ticked days stay working days for this hero even when the calendar marks them a weekly off. Everyone else is unaffected.
        </Text>
        <Checkbox.Group options={WEEKDAY_OPTIONS} value={weeklyOffDays} onChange={(days) => setWeeklyOffDays(days as string[])} />
      </Modal>

      <ReasonModal
        open={Boolean(blacklistTarget)}
        title={`Blacklist ${blacklistTarget?.name ?? blacklistTarget?.phone ?? ""}`}
        actionLabel="Blacklist"
        loading={blacklistMut.isPending}
        onCancel={() => setBlacklistTarget(null)}
        onConfirm={(reason) => { if (blacklistTarget) blacklistMut.mutate({ id: blacklistTarget.id, reason }); }}
      />
    </>
  );
}
