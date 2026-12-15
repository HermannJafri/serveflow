"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, App, Button, Empty, Form, Input, Modal, Popconfirm, Select, Spin, Tag, Tooltip, Typography } from "antd";
import { CopyOutlined, DeleteOutlined, EditOutlined, PlusOutlined, SearchOutlined } from "@ant-design/icons";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { formatRole } from "@/lib/utils/format";
import { useAccess } from "../hooks/use-access";
import {
  createAccessRole,
  deleteAccessRole,
  getAccessCatalog,
  listAccessRoles,
  renameAccessRole,
  updateAccessRole,
  type AccessRole,
} from "../services/access-service";
import { PermissionTree, buildCatalogModel, summarizeGrants } from "./permission-tree";

const { Text, Paragraph } = Typography;

/** A role and exactly what it can open and do, edited as one tree. */
export function RolesPanel() {
  const { message, modal } = App.useApp();
  const qc = useQueryClient();
  const { can, me } = useAccess();
  const canManage = can("access.manage");

  const catalogQ = useQuery({ queryKey: ["access", "catalog"], queryFn: getAccessCatalog, staleTime: 5 * 60_000 });
  const rolesQ = useQuery({ queryKey: ["access", "roles"], queryFn: listAccessRoles });
  const catalog = useMemo(() => catalogQ.data ?? [], [catalogQ.data]);
  const model = useMemo(() => buildCatalogModel(catalog), [catalog]);
  const roles = useMemo(() => rolesQ.data ?? [], [rolesQ.data]);

  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [draft, setDraft] = useState<string[] | null>(null);
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState<{ copyFrom?: string } | null>(null);
  const [renaming, setRenaming] = useState(false);

  const current: AccessRole | null = roles.find((role) => role.name === selectedName) ?? roles[0] ?? null;
  const saved = useMemo(() => current?.permissions ?? [], [current]);
  const working = draft ?? saved;
  const added = working.filter((key) => !saved.includes(key)).length;
  const removed = saved.filter((key) => !working.includes(key)).length;
  const dirty = added + removed > 0;

  const isOwnRole = !!me && !me.isSuperAdmin && me.role === current?.name;
  const editable = canManage && !!current && !current.locked && !isOwnRole;
  const lockedKeys = useMemo(() => {
    if (!me || me.isSuperAdmin) return undefined;
    const held = new Set(me.permissions);
    return new Set(catalog.filter((node) => node.grantable && !held.has(node.key)).map((node) => node.key));
  }, [catalog, me]);

  const refresh = () => void qc.invalidateQueries({ queryKey: ["access"] });

  const saveMut = useMutation({
    mutationFn: () => updateAccessRole(current!.name, { permissions: working }),
    onSuccess: () => {
      void message.success(`${formatRole(current!.name)} saved`);
      setDraft(null);
      refresh();
    },
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not save the role")),
  });

  const describeMut = useMutation({
    mutationFn: (description: string) => updateAccessRole(current!.name, { description }),
    onSuccess: () => refresh(),
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not save the description")),
  });

  const deleteMut = useMutation({
    mutationFn: (name: string) => deleteAccessRole(name),
    onSuccess: () => {
      void message.success("Role deleted");
      setSelectedName(null);
      setDraft(null);
      refresh();
    },
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not delete the role")),
  });

  const selectRole = (name: string) => {
    if (name === current?.name) return;
    if (!dirty) {
      setSelectedName(name);
      setDraft(null);
      return;
    }
    modal.confirm({
      title: "Discard unsaved changes?",
      content: `${added + removed} permission changes to ${formatRole(current?.name ?? "")} have not been saved.`,
      okText: "Discard",
      okButtonProps: { danger: true },
      onOk: () => {
        setSelectedName(name);
        setDraft(null);
      },
    });
  };

  const visibleRoles = roles.filter((role) =>
    !search.trim() || formatRole(role.name).toLowerCase().includes(search.trim().toLowerCase()),
  );

  if (rolesQ.isLoading || catalogQ.isLoading) {
    return <div className="access-center"><Spin /></div>;
  }
  if (rolesQ.isError || catalogQ.isError) {
    return <Alert type="error" showIcon message={getApiErrorMessage(rolesQ.error ?? catalogQ.error, "Could not load roles")} />;
  }

  const summary = summarizeGrants(model, current?.locked ? catalog.filter((node) => node.grantable).map((node) => node.key) : working);
  const holders = (current?.activeUsers ?? 0) + (current?.inactiveUsers ?? 0);

  return (
    <div className="access-roles">
      <aside className="access-role-list">
        <div className="access-role-list-head">
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Search roles"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          {canManage ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating({})}>
              New role
            </Button>
          ) : null}
        </div>
        <div className="access-role-items">
          {visibleRoles.map((role) => (
            <button
              type="button"
              key={role.name}
              className={role.name === current?.name ? "access-role-item is-active" : "access-role-item"}
              onClick={() => selectRole(role.name)}
            >
              <span className="access-role-item-top">
                <span className="access-role-name">{formatRole(role.name)}</span>
                {role.locked ? <Tag color="gold">Full access</Tag> : role.isSystem ? <Tag>Built-in</Tag> : <Tag color="purple">Custom</Tag>}
              </span>
              <span className="access-role-meta">
                {role.activeUsers} active {role.activeUsers === 1 ? "person" : "people"}
                {" · "}
                {role.locked ? "every permission" : `${role.permissions.length} permissions`}
              </span>
            </button>
          ))}
          {visibleRoles.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No roles match" /> : null}
        </div>
      </aside>

      <section className="access-role-editor">
        {current ? (
          <>
            <div className="access-editor-head">
              <div className="access-editor-heading">
                <div className="access-editor-title">
                  {formatRole(current.name)}
                  <Text code className="access-editor-key">{current.name}</Text>
                </div>
                <Paragraph
                  type="secondary"
                  className="access-editor-desc"
                  editable={editable ? { onChange: (text) => describeMut.mutate(text), tooltip: "Edit description" } : false}
                >
                  {current.description || (editable ? "Add a description — what this role is for" : "No description")}
                </Paragraph>
                <div className="access-stats">
                  <span className="access-stat"><strong>{summary.screens}</strong> screens</span>
                  <span className="access-stat"><strong>{summary.tabs}</strong> tabs</span>
                  <span className="access-stat"><strong>{summary.actions}</strong> actions</span>
                  <span className="access-stat"><strong>{summary.widgets}</strong> Home blocks</span>
                  <span className="access-stat"><strong>{current.activeUsers}</strong> active people</span>
                </div>
              </div>
              {canManage && !current.locked ? (
                <div className="access-editor-actions">
                  {!current.isSystem ? (
                    <Tooltip
                      title={
                        dirty
                          ? "Save or discard the permission changes first"
                          : isOwnRole
                            ? "Another admin has to rename your own role"
                            : undefined
                      }
                    >
                      <Button icon={<EditOutlined />} disabled={dirty || isOwnRole} onClick={() => setRenaming(true)}>
                        Rename
                      </Button>
                    </Tooltip>
                  ) : null}
                  <Button icon={<CopyOutlined />} onClick={() => setCreating({ copyFrom: current.name })}>
                    Duplicate
                  </Button>
                  <Tooltip title={holders > 0 ? `${holders} ${holders === 1 ? "person has" : "people have"} this role. Move them first.` : undefined}>
                    <Popconfirm
                      title={`Delete ${formatRole(current.name)}?`}
                      description="This cannot be undone."
                      okText="Delete"
                      okButtonProps={{ danger: true }}
                      disabled={holders > 0}
                      onConfirm={() => deleteMut.mutate(current.name)}
                    >
                      <Button danger icon={<DeleteOutlined />} disabled={holders > 0} loading={deleteMut.isPending}>
                        Delete
                      </Button>
                    </Popconfirm>
                  </Tooltip>
                </div>
              ) : null}
            </div>

            {current.locked ? (
              <Alert
                type="info"
                showIcon
                className="access-alert"
                message="Super Admin holds every permission and every region. It cannot be restricted, and new screens are included automatically."
              />
            ) : isOwnRole ? (
              <Alert type="warning" showIcon className="access-alert" message="This is your own role. Another admin has to change it." />
            ) : !canManage ? (
              <Alert type="info" showIcon className="access-alert" message="You can see roles but not change them." />
            ) : null}

            <PermissionTree
              catalog={catalog}
              value={current.locked ? catalog.filter((node) => node.grantable).map((node) => node.key) : working}
              onChange={editable ? setDraft : undefined}
              lockedKeys={lockedKeys}
              height={560}
            />

            {editable && dirty ? (
              <div className="access-savebar">
                <span>
                  <strong>Unsaved changes</strong>
                  <span className="access-muted">
                    {added ? ` · ${added} added` : ""}
                    {removed ? ` · ${removed} removed` : ""}
                    {` · applies to ${current.activeUsers} active ${current.activeUsers === 1 ? "person" : "people"}`}
                  </span>
                </span>
                <span className="access-savebar-actions">
                  <Button onClick={() => setDraft(null)}>Discard</Button>
                  <Button type="primary" loading={saveMut.isPending} onClick={() => saveMut.mutate()}>
                    Save role
                  </Button>
                </span>
              </div>
            ) : null}
          </>
        ) : (
          <Empty description="No roles yet" />
        )}
      </section>

      <RenameRoleModal
        open={renaming && current != null}
        role={current}
        onClose={() => setRenaming(false)}
        onRenamed={(name) => {
          setRenaming(false);
          setDraft(null);
          setSelectedName(name);
          refresh();
        }}
      />

      <CreateRoleModal
        open={creating != null}
        copyFrom={creating?.copyFrom}
        roles={roles}
        onClose={() => setCreating(null)}
        onCreated={(name) => {
          setCreating(null);
          setDraft(null);
          setSelectedName(name);
          refresh();
        }}
      />
    </div>
  );
}

function CreateRoleModal({
  open,
  copyFrom,
  roles,
  onClose,
  onCreated,
}: {
  open: boolean;
  copyFrom?: string;
  roles: AccessRole[];
  onClose: () => void;
  onCreated: (name: string) => void;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm<{ name: string; description?: string; copyFrom?: string }>();
  const createMut = useMutation({
    mutationFn: createAccessRole,
    onSuccess: (role) => {
      void message.success(`${formatRole(role.name)} created`);
      form.resetFields();
      onCreated(role.name);
    },
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not create the role")),
  });

  return (
    <Modal
      title={copyFrom ? `Duplicate ${formatRole(copyFrom)}` : "New role"}
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      okText="Create role"
      confirmLoading={createMut.isPending}
      destroyOnHidden
      afterOpenChange={(visible) => {
        if (visible) form.setFieldsValue({ name: "", description: "", copyFrom });
      }}
    >
      <Form
        form={form}
        layout="vertical"
        requiredMark={false}
        onFinish={(values) => createMut.mutate({
          name: values.name,
          description: values.description || undefined,
          copyFrom: values.copyFrom || undefined,
        })}
      >
        <Form.Item
          name="name"
          label="Role name"
          extra="Capital letters, digits and underscores — e.g. CITY_MANAGER. A custom role can be renamed later."
          normalize={(value?: string) => value?.toUpperCase().replace(/\s+/g, "_")}
          rules={[
            { required: true, message: "Give the role a name" },
            { pattern: /^[A-Z][A-Z0-9_]{1,49}$/, message: "2–50 characters, starting with a letter" },
          ]}
        >
          <Input autoComplete="off" placeholder="CITY_MANAGER" />
        </Form.Item>
        <Form.Item name="description" label="What it is for">
          <Input.TextArea rows={2} maxLength={500} placeholder="Runs one city's bookings and heroes" />
        </Form.Item>
        <Form.Item name="copyFrom" label="Start from" extra="Copies that role's permissions; you can change them afterwards.">
          <Select
            allowClear
            placeholder="Nothing — start empty"
            options={roles.filter((role) => !role.locked).map((role) => ({ value: role.name, label: formatRole(role.name) }))}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}

/**
 * A custom role under a new name. Everyone on it moves with it and its
 * permissions stay; built-in roles keep their names, since the system refers
 * to them.
 */
function RenameRoleModal({
  open,
  role,
  onClose,
  onRenamed,
}: {
  open: boolean;
  role: AccessRole | null;
  onClose: () => void;
  onRenamed: (name: string) => void;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm<{ name: string }>();
  const renameMut = useMutation({
    mutationFn: (name: string) => renameAccessRole(role!.name, name),
    onSuccess: (renamed) => {
      void message.success(`Renamed to ${formatRole(renamed.name)}`);
      form.resetFields();
      onRenamed(renamed.name);
    },
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not rename the role")),
  });
  const holders = (role?.activeUsers ?? 0) + (role?.inactiveUsers ?? 0);

  return (
    <Modal
      title={role ? `Rename ${formatRole(role.name)}` : "Rename role"}
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      okText="Rename"
      confirmLoading={renameMut.isPending}
      destroyOnHidden
      afterOpenChange={(visible) => {
        if (visible && role) form.setFieldsValue({ name: role.name });
      }}
    >
      <Form form={form} layout="vertical" requiredMark={false} onFinish={(values) => renameMut.mutate(values.name)}>
        <Form.Item
          name="name"
          label="New name"
          extra="Capital letters, digits and underscores — e.g. CITY_MANAGER."
          normalize={(value?: string) => value?.toUpperCase().replace(/\s+/g, "_")}
          rules={[
            { required: true, message: "Give the role a name" },
            { pattern: /^[A-Z][A-Z0-9_]{1,49}$/, message: "2–50 characters, starting with a letter" },
          ]}
        >
          <Input autoComplete="off" />
        </Form.Item>
      </Form>
      <Text type="secondary" style={{ fontSize: 12 }}>
        {holders} {holders === 1 ? "person" : "people"} on this role move to the new name, and its permissions stay as
        they are.
      </Text>
    </Modal>
  );
}
