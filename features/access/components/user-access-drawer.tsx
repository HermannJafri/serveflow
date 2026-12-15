"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, App, Avatar, Button, Drawer, Empty, Radio, Select, Spin, Tag, Typography } from "antd";
import { UndoOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { formatRole } from "@/lib/utils/format";
import { useAccess } from "../hooks/use-access";
import {
  getAccessCatalog,
  getAccessUser,
  listAccessRoles,
  updateAccessUser,
  type AccessNode,
  type AccessRole,
  type AccessUserDetail,
} from "../services/access-service";
import { GeographyScopePicker, regionCount, type RegionSelection } from "./geography-scope-picker";
import { PermissionTree, buildCatalogModel, summarizeGrants } from "./permission-tree";

const { Text } = Typography;

/** One person's access: their role, the regions they see, and their exceptions. */
export function UserAccessDrawer({ userId, onClose }: { userId: number | null; onClose: () => void }) {
  const detailQ = useQuery({
    queryKey: ["access", "user", userId],
    queryFn: () => getAccessUser(userId!),
    enabled: userId != null,
  });
  const catalogQ = useQuery({ queryKey: ["access", "catalog"], queryFn: getAccessCatalog, staleTime: 5 * 60_000 });
  const rolesQ = useQuery({ queryKey: ["access", "roles"], queryFn: listAccessRoles });

  const loading = detailQ.isLoading || catalogQ.isLoading || rolesQ.isLoading;
  const user = detailQ.data;

  return (
    <Drawer
      open={userId != null}
      onClose={onClose}
      size={780}
      title="Access"
      destroyOnHidden
      className="access-drawer-shell"
    >
      {loading ? (
        <div className="access-center"><Spin /></div>
      ) : detailQ.isError ? (
        <Alert type="error" showIcon message={getApiErrorMessage(detailQ.error, "Could not load this person's access")} />
      ) : user && catalogQ.data && rolesQ.data ? (
        <UserAccessForm
          key={`${user.id}-${detailQ.dataUpdatedAt}`}
          user={user}
          catalog={catalogQ.data}
          roles={rolesQ.data}
          onClose={onClose}
        />
      ) : (
        <Empty />
      )}
    </Drawer>
  );
}

function UserAccessForm({
  user,
  catalog,
  roles,
  onClose,
}: {
  user: AccessUserDetail;
  catalog: AccessNode[];
  roles: AccessRole[];
  onClose: () => void;
}) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const { can, me } = useAccess();
  const model = useMemo(() => buildCatalogModel(catalog), [catalog]);
  const roleByName = useMemo(() => new Map(roles.map((role) => [role.name, role])), [roles]);

  const initialRegions: RegionSelection = {
    stateIds: user.scope.states.map((state) => state.id),
    cityIds: user.scope.cities.map((city) => city.id),
    hubIds: user.scope.hubs.map((hub) => hub.id),
  };
  const [role, setRole] = useState(user.role);
  const [scopeAll, setScopeAll] = useState(user.scope.all);
  const [regions, setRegions] = useState<RegionSelection>(initialRegions);
  const [effective, setEffective] = useState<string[]>(user.effective);

  const baseline = useMemo(
    () => (role === user.role ? user.rolePermissions : roleByName.get(role)?.permissions ?? []),
    [role, roleByName, user.role, user.rolePermissions],
  );
  const baselineSet = useMemo(() => new Set(baseline), [baseline]);
  const effectiveSet = useMemo(() => new Set(effective), [effective]);
  const extra = effective.filter((key) => !baselineSet.has(key));
  const removed = baseline.filter((key) => !effectiveSet.has(key));

  const isSelf = me?.userId === user.id;
  const targetIsSuper = user.role === "SUPER_ADMIN";
  const readOnly = !can("access.manage") || isSelf || (targetIsSuper && !me?.isSuperAdmin);
  const lockedKeys = useMemo(() => {
    if (!me || me.isSuperAdmin) return undefined;
    const held = new Set(me.permissions);
    return new Set(catalog.filter((node) => node.grantable && !held.has(node.key)).map((node) => node.key));
  }, [catalog, me]);

  const sameIds = (a: number[], b: number[]) => a.length === b.length && a.every((id) => b.includes(id));
  const scopeChanged =
    scopeAll !== user.scope.all ||
    (!scopeAll && (!sameIds(regions.stateIds, initialRegions.stateIds) || !sameIds(regions.cityIds, initialRegions.cityIds) || !sameIds(regions.hubIds, initialRegions.hubIds)));
  const overridesChanged =
    extra.length !== user.overrides.allow.length ||
    removed.length !== user.overrides.deny.length ||
    extra.some((key) => !user.overrides.allow.includes(key)) ||
    removed.some((key) => !user.overrides.deny.includes(key));
  const dirty = role !== user.role || scopeChanged || overridesChanged;
  const scopeValid = scopeAll || regionCount(regions) > 0;

  // Changing the role keeps this person's exceptions: what was extra stays
  // extra, what was taken away stays taken away.
  const changeRole = (next: string) => {
    const nextBase = next === user.role ? user.rolePermissions : roleByName.get(next)?.permissions ?? [];
    const nextEffective = new Set(nextBase);
    for (const key of extra) nextEffective.add(key);
    for (const key of removed) nextEffective.delete(key);
    setRole(next);
    setEffective([...nextEffective]);
  };

  const saveMut = useMutation({
    mutationFn: () => updateAccessUser(user.id, {
      role,
      scope: scopeAll ? { all: true, stateIds: [], cityIds: [], hubIds: [] } : { all: false, ...regions },
      overrides: { allow: extra, deny: removed },
    }),
    onSuccess: () => {
      void message.success(`Access saved for ${user.name}`);
      void qc.invalidateQueries({ queryKey: ["access"] });
      onClose();
    },
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not save access")),
  });

  const summary = summarizeGrants(model, effective);
  const roleOptions = roles
    .filter((item) => item.name !== "SUPER_ADMIN" || me?.isSuperAdmin || item.name === user.role)
    .map((item) => ({
      value: item.name,
      label: `${formatRole(item.name)} · ${item.locked ? "every permission" : `${item.permissions.length} permissions`}`,
    }));

  return (
    <div className="access-drawer">
      <div className="access-person">
        <Avatar size={48} src={user.profilePhotoUrl ?? undefined} className="access-avatar">
          {user.name.slice(0, 2).toUpperCase()}
        </Avatar>
        <div className="access-person-text">
          <span className="access-person-title">{user.name}</span>
          <span className="access-muted">
            {user.username}
            {user.employeeCode ? ` · ${user.employeeCode}` : ""}
            {user.designation ? ` · ${user.designation}` : ""}
          </span>
          <span className="access-person-tags">
            {user.isActive ? <Tag color="success">Active</Tag> : <Tag>Inactive</Tag>}
            <span className="access-muted">
              {user.lastLoginAt ? `Last signed in ${dayjs(user.lastLoginAt).format("D MMM YYYY, h:mm A")}` : "Never signed in"}
            </span>
          </span>
        </div>
      </div>

      {isSelf ? (
        <Alert type="info" showIcon className="access-alert" message="This is your own access. Another admin has to change it." />
      ) : targetIsSuper && !me?.isSuperAdmin ? (
        <Alert type="info" showIcon className="access-alert" message="Only a super admin can change a super admin." />
      ) : !can("access.manage") ? (
        <Alert type="info" showIcon className="access-alert" message="You can see access but not change it." />
      ) : null}

      <section className="access-section">
        <SectionHead number={1} title="Role" hint="The starting point for what they can open and do." />
        <Select
          value={role}
          onChange={changeRole}
          disabled={readOnly}
          options={roleOptions}
          showSearch
          optionFilterProp="label"
          style={{ width: "100%" }}
        />
      </section>

      <section className="access-section">
        <SectionHead
          number={2}
          title="Data scope"
          hint="Every screen — bookings, heroes, staff, HR, payroll, customers, reports and the live map — shows data only from these regions."
        />
        <Radio.Group
          value={scopeAll ? "all" : "some"}
          onChange={(event) => setScopeAll(event.target.value === "all")}
          disabled={readOnly || targetIsSuper}
          optionType="button"
          buttonStyle="solid"
          options={[
            { label: "Every region", value: "all" },
            { label: "Specific regions", value: "some" },
          ]}
        />
        {!scopeAll ? (
          <div className="access-scope-picker">
            <GeographyScopePicker value={regions} onChange={setRegions} disabled={readOnly} />
            {!scopeValid ? <Text type="danger" className="access-hint">Pick at least one state, city or hub.</Text> : null}
            <Text type="secondary" className="access-hint">
              A whole state includes every city in it, now and later. A hub covers its city&apos;s bookings, heroes and reports.
            </Text>
          </div>
        ) : null}
      </section>

      <section className="access-section">
        <SectionHead
          number={3}
          title="Permissions"
          hint="Ticked is what they can open and do. Anything that differs from their role is marked, and saved as an exception for them alone."
          extra={
            <span className="access-section-extra">
              {extra.length ? <Tag color="success">+{extra.length} extra</Tag> : null}
              {removed.length ? <Tag color="error">−{removed.length} removed</Tag> : null}
              <Button
                size="small"
                icon={<UndoOutlined />}
                disabled={readOnly || (extra.length === 0 && removed.length === 0)}
                onClick={() => setEffective([...baseline])}
              >
                Same as role
              </Button>
            </span>
          }
        />
        <div className="access-stats">
          <span className="access-stat"><strong>{summary.screens}</strong> screens</span>
          <span className="access-stat"><strong>{summary.tabs}</strong> tabs</span>
          <span className="access-stat"><strong>{summary.actions}</strong> actions</span>
          <span className="access-stat"><strong>{summary.widgets}</strong> Home blocks</span>
        </div>
        <PermissionTree
          catalog={catalog}
          value={targetIsSuper ? catalog.filter((node) => node.grantable).map((node) => node.key) : effective}
          baseline={targetIsSuper ? undefined : baselineSet}
          onChange={readOnly || targetIsSuper ? undefined : setEffective}
          lockedKeys={lockedKeys}
          height={440}
        />
      </section>

      <div className="access-savebar is-drawer">
        <span className="access-muted">{dirty ? "Unsaved changes" : "No changes"}</span>
        <span className="access-savebar-actions">
          <Button onClick={onClose}>Close</Button>
          {!readOnly ? (
            <Button
              type="primary"
              disabled={!dirty || !scopeValid}
              loading={saveMut.isPending}
              onClick={() => saveMut.mutate()}
            >
              Save access
            </Button>
          ) : null}
        </span>
      </div>
    </div>
  );
}

function SectionHead({
  number,
  title,
  hint,
  extra,
}: {
  number: number;
  title: string;
  hint: string;
  extra?: React.ReactNode;
}) {
  return (
    <div className="access-section-head">
      <span className="access-section-num">{number}</span>
      <span className="access-section-text">
        <span className="access-section-title">{title}</span>
        <span className="access-section-hint">{hint}</span>
      </span>
      {extra}
    </div>
  );
}
