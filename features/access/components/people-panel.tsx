"use client";

import { useDeferredValue, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Avatar, Button, Input, Segmented, Select, Table, Tag, Tooltip, type TableProps } from "antd";
import { EnvironmentOutlined, SearchOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { formatRole } from "@/lib/utils/format";
import { listAccessRoles, listAccessUsers, type AccessUserSummary } from "../services/access-service";
import { UserAccessDrawer } from "./user-access-drawer";

dayjs.extend(relativeTime);

type StatusFilter = "active" | "inactive" | "all";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2)).toUpperCase();
}

/** "All regions", or the regions by name — the first two, then a count. */
export function ScopeSummary({ scope }: { scope: AccessUserSummary["scope"] }) {
  if (scope.all) return <Tag color="blue">All regions</Tag>;
  const names = [
    ...scope.states.map((state) => `${state.name} (state)`),
    ...scope.cities.map((city) => city.name),
    ...scope.hubs.map((hub) => `${hub.name} (hub)`),
  ];
  if (names.length === 0) return <Tag color="error">No regions — sees no data</Tag>;
  const shown = names.slice(0, 2);
  return (
    <Tooltip title={names.length > 2 ? names.join(", ") : undefined}>
      <span className="access-scope-chips">
        <EnvironmentOutlined className="access-muted" />
        {shown.map((name) => <Tag key={name}>{name}</Tag>)}
        {names.length > 2 ? <Tag>+{names.length - 2}</Tag> : null}
      </span>
    </Tooltip>
  );
}

/** Everyone who can sign in to the dashboard, with their role, scope and exceptions. */
export function PeoplePanel() {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search.trim());
  const [role, setRole] = useState<string | undefined>();
  const [status, setStatus] = useState<StatusFilter>("active");
  const [openId, setOpenId] = useState<number | null>(null);

  const usersQ = useQuery({
    queryKey: ["access", "users", deferredSearch, role, status],
    queryFn: () => listAccessUsers({
      search: deferredSearch || undefined,
      role,
      status: status === "all" ? undefined : status,
    }),
    placeholderData: keepPreviousData,
  });
  const rolesQ = useQuery({ queryKey: ["access", "roles"], queryFn: listAccessRoles });

  const columns: TableProps<AccessUserSummary>["columns"] = [
    {
      title: "Person",
      key: "person",
      render: (_, user) => (
        <span className="access-person-cell">
          <Avatar size={32} src={user.profilePhotoUrl ?? undefined} className="access-avatar">
            {initials(user.name)}
          </Avatar>
          <span className="access-person-text">
            <span className="access-person-name">{user.name}</span>
            <span className="access-muted">
              {user.username}
              {user.employeeCode ? ` · ${user.employeeCode}` : ""}
            </span>
          </span>
        </span>
      ),
    },
    {
      title: "Role",
      dataIndex: "role",
      width: 190,
      render: (value: string) => <Tag color={value === "SUPER_ADMIN" ? "gold" : "purple"}>{formatRole(value)}</Tag>,
    },
    {
      title: "Data scope",
      key: "scope",
      width: 300,
      render: (_, user) => <ScopeSummary scope={user.scope} />,
    },
    {
      title: "Exceptions",
      key: "overrides",
      width: 130,
      render: (_, user) => {
        const allow = user.overrides.allow.length;
        const deny = user.overrides.deny.length;
        if (!allow && !deny) return <span className="access-muted">Role only</span>;
        return (
          <Tooltip title="Permissions added to, or removed from, their role for them alone">
            <span className="access-scope-chips">
              {allow ? <Tag color="success">+{allow}</Tag> : null}
              {deny ? <Tag color="error">−{deny}</Tag> : null}
            </span>
          </Tooltip>
        );
      },
    },
    {
      title: "Status",
      dataIndex: "isActive",
      width: 110,
      render: (active: boolean) => (active ? <Tag color="success">Active</Tag> : <Tag>Inactive</Tag>),
    },
    {
      title: "Last sign-in",
      dataIndex: "lastLoginAt",
      width: 140,
      render: (value: string | null) => (value ? <Tooltip title={dayjs(value).format("D MMM YYYY, h:mm A")}>{dayjs(value).fromNow()}</Tooltip> : <span className="access-muted">Never</span>),
    },
    {
      title: "",
      key: "open",
      width: 100,
      align: "right",
      render: (_, user) => (
        <Button size="small" onClick={(event) => { event.stopPropagation(); setOpenId(user.id); }}>
          Manage
        </Button>
      ),
    },
  ];

  return (
    <div className="access-people">
      <div className="access-toolbar">
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="Search by name, username or code"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="access-toolbar-search"
        />
        <Select
          allowClear
          placeholder="Every role"
          value={role}
          onChange={setRole}
          className="access-toolbar-select"
          options={(rolesQ.data ?? []).map((item) => ({ value: item.name, label: formatRole(item.name) }))}
        />
        <Segmented<StatusFilter>
          value={status}
          onChange={setStatus}
          options={[
            { label: "Active", value: "active" },
            { label: "Inactive", value: "inactive" },
            { label: "Everyone", value: "all" },
          ]}
        />
      </div>

      <Table<AccessUserSummary>
        rowKey="id"
        size="middle"
        loading={usersQ.isFetching && !usersQ.data}
        dataSource={usersQ.data ?? []}
        columns={columns}
        pagination={{ pageSize: 20, showSizeChanger: false, hideOnSinglePage: true }}
        scroll={{ x: 1100 }}
        onRow={(user) => ({ onClick: () => setOpenId(user.id), className: "access-row" })}
      />

      <UserAccessDrawer userId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}
