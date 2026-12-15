import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Avatar,
  Button,
  Descriptions,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
  type TableProps,
} from "antd";
import { EditOutlined, EnvironmentOutlined, KeyOutlined, PlusOutlined, SafetyCertificateOutlined, SearchOutlined, UserOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { TypewriterSearchInput } from "@/components/search/typewriter-search-input";
import { ROLE_COLORS } from "@/constants/roles";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { formatRole } from "@/lib/utils/format";
import { isSwitchedOn } from "@/lib/utils/usable-options";
import { useAuthStore } from "@/stores/auth-store";
import type { Role } from "@/types";
import { EmployeeDrawer } from "./employee-drawer";
import { ResetPasswordDrawer } from "./reset-password-drawer";
import { EmployeeCertificatesModal } from "./employee-certificates-modal";
import type { Employee, EmployeeFormValues } from "../types";
import {
  createEmployee,
  listEmployeeCities,
  listEmployeeHubs,
  listEmployees,
  listRoles,
  resetEmployeePassword,
  setEmployeeCheckInAnywhere,
  toggleEmployee,
  updateEmployee,
} from "../services/employees-service";

const { Text } = Typography;

function formatDateValue(value?: Dayjs | null) {
  if (value === null) {
    return null;
  }

  return value ? value.format("YYYY-MM-DD") : undefined;
}

function formatDisplayDate(value?: string | null) {
  return value ? dayjs(value).format("DD MMM YYYY") : "-";
}

function renderOptionalText(value?: string | null) {
  const trimmedValue = value?.trim();
  return trimmedValue ? trimmedValue : <Text type="secondary">-</Text>;
}

function nullableString(value?: string | null) {
  const trimmedValue = value?.trim();
  return trimmedValue ? trimmedValue : null;
}

export function EmployeesTab({ onCountChange }: { onCountChange?: (count: number) => void } = {}) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((state) => state.user);
  const currentRole = (currentUser?.role ?? "OPERATIONS") as Role;

  const { data: allRoles = [] } = useQuery({ queryKey: ["roles"], queryFn: listRoles });
  // Roles the current user may assign (built-in + custom), mirroring backend rules.
  const creatableRoles = allRoles
    .map((r) => r.name)
    .filter((name) => {
      if (currentRole === "SUPER_ADMIN") return true;
      if (currentRole === "ADMIN") return name !== "SUPER_ADMIN" && name !== "ADMIN";
      return false;
    });

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string | undefined>();
  const [cityFilter, setCityFilter] = useState<number | undefined>();
  // Active by default: the people working today are who this screen is for.
  // Former staff are one click away under Inactive.
  const [statusFilter, setStatusFilter] = useState<boolean | undefined>(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [passwordDrawerOpen, setPasswordDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [passwordTarget, setPasswordTarget] = useState<Employee | null>(null);
  const [certificatesFor, setCertificatesFor] = useState<Employee | null>(null);

  const { data: cities = [] } = useQuery({
    queryKey: ["employee-cities"],
    queryFn: listEmployeeCities,
  });
  const { data: hubs = [] } = useQuery({
    queryKey: ["employee-hubs"],
    queryFn: listEmployeeHubs,
  });
  const { data, isLoading } = useQuery({
    queryKey: ["employees", page, pageSize, roleFilter, cityFilter, search, statusFilter],
    queryFn: () =>
      listEmployees({
        page,
        limit: pageSize,
        role: roleFilter,
        cityId: cityFilter,
        search: search || undefined,
        isActive: statusFilter,
      }),
  });

  // Headcounts for the status switch: the table's filters minus status, one
  // row each, so a number always matches what clicking it shows.
  const countFilters = { role: roleFilter, cityId: cityFilter, search: search || undefined };
  const { data: activeCount } = useQuery({
    queryKey: ["employees", "count", "active", countFilters],
    queryFn: () => listEmployees({ page: 1, limit: 1, ...countFilters, isActive: true }).then((r) => r.total),
  });
  const { data: inactiveCount } = useQuery({
    queryKey: ["employees", "count", "inactive", countFilters],
    queryFn: () => listEmployees({ page: 1, limit: 1, ...countFilters, isActive: false }).then((r) => r.total),
  });
  const totalCount = activeCount != null && inactiveCount != null ? activeCount + inactiveCount : undefined;

  useEffect(() => {
    if (data) onCountChange?.(data.total);
  }, [data, onCountChange]);

  const invalidateEmployees = () => {
    void queryClient.invalidateQueries({ queryKey: ["employees"] });
  };

  const saveMutation = useMutation({
    mutationFn: (values: EmployeeFormValues) => {
      const payload = {
        ...values,
        profilePhotoUrl: nullableString(values.profilePhotoUrl),
        cityIds: values.cityIds ?? [],
        hubIds: values.hubIds ?? [],
        dateOfBirth: formatDateValue(values.dateOfBirth),
        joiningDate: formatDateValue(values.joiningDate),
        endDate: formatDateValue(values.endDate),
      };

      return editing ? updateEmployee(editing.id, payload) : createEmployee(payload);
    },
    onSuccess: () => {
      void message.success(editing ? "Employee updated" : "Employee created");
      setDrawerOpen(false);
      setEditing(null);
      invalidateEmployees();
    },
    onError: (error) => {
      void message.error(getApiErrorMessage(error, "Something went wrong"));
    },
  });

  const toggleMutation = useMutation({
    mutationFn: toggleEmployee,
    onSuccess: invalidateEmployees,
    onError: () => {
      void message.error("Toggle failed");
    },
  });

  // As for heroes: attendance without travelling to the hub, for this one person.
  const checkInAnywhereMutation = useMutation({
    mutationFn: ({ id, allowed }: { id: number; allowed: boolean }) => setEmployeeCheckInAnywhere(id, allowed),
    onSuccess: (_data, variables) => {
      void message.success(
        variables.allowed ? "Employee can now check in from anywhere" : "Hub distance required again",
      );
      invalidateEmployees();
    },
    onError: (error) => {
      void message.error(getApiErrorMessage(error, "Could not change check-in"));
    },
  });

  const passwordMutation = useMutation({
    mutationFn: ({ id, password }: { id: number; password: string }) =>
      resetEmployeePassword(id, password),
    onSuccess: () => {
      void message.success("Password reset successfully");
      setPasswordDrawerOpen(false);
      setPasswordTarget(null);
    },
    onError: () => {
      void message.error("Reset failed");
    },
  });

  const openCreate = () => {
    setEditing(null);
    setDrawerOpen(true);
  };

  const openEdit = (employee: Employee) => {
    setEditing(employee);
    setDrawerOpen(true);
  };

  const openResetPassword = (employee: Employee) => {
    setPasswordTarget(employee);
    setPasswordDrawerOpen(true);
  };

  const columns: TableProps<Employee>["columns"] = [
    {
      title: "ID",
      dataIndex: "id",
      width: 60,
      render: (id: number) => <Text type="secondary" style={{ fontSize: 12, fontFamily: "monospace" }}>#{id}</Text>,
    },
    {
      title: "Name",
      width: 220,
      render: (_, employee) => (
        <Space>
          <Avatar icon={<UserOutlined />} src={employee.avatarUrl ?? employee.profilePhotoUrl ?? undefined} />
          <div>
            <Space size={4}>
              <Text strong>{employee.name}</Text>
              {employee.mustResetPassword && (
                <Tag color="gold" style={{ fontSize: 10, marginInlineStart: 2 }}>
                  Imported
                </Tag>
              )}
            </Space>
            <br />
            <Text type="secondary" style={{ fontSize: 12 }}>
              @{employee.username}
            </Text>
          </div>
        </Space>
      ),
    },
    {
      title: "Role",
      dataIndex: "role",
      width: 130,
      render: (role: string) => <Tag color={ROLE_COLORS[role] ?? "purple"}>{formatRole(role)}</Tag>,
    },
    {
      title: "City",
      width: 150,
      render: (_, employee) => {
        // Switched-off cities and hubs stay on the record but are not shown.
        const cities = (employee.cityScopes?.map((scope) => scope.city) ?? (employee.city ? [employee.city] : [])).filter(isSwitchedOn);
        return cities.length ? <Space size={[2, 2]} wrap>{cities.map((city) => <Tag key={city.id}>{city.name}</Tag>)}</Space> : <Text type="secondary">-</Text>;
      },
    },
    {
      title: "Working Hub",
      width: 170,
      render: (_, employee) => {
        const assigned = employee.hubScopes?.map((scope) => scope.hub) ?? (employee.hub ? [employee.hub] : []);
        const hubs = assigned.filter(isSwitchedOn);
        if (hubs.length) return <Space size={[2, 2]} wrap>{hubs.map((hub) => <Tag key={hub.id} color="purple">{hub.name}</Tag>)}</Space>;
        return <Text type="secondary" style={{ fontSize: 12 }}>{assigned.length ? "No active hub" : "No hub · can log in anywhere"}</Text>;
      },
    },
    {
      title: "Mobile No",
      dataIndex: "phone",
      width: 140,
      render: (phone: Employee["phone"]) => renderOptionalText(phone),
    },
    {
      title: "Email",
      dataIndex: "email",
      width: 220,
      render: (email: Employee["email"]) => renderOptionalText(email),
    },
    {
      title: "Active",
      dataIndex: "isActive",
      width: 80,
      render: (isActive: boolean, employee) =>
        employee.username === "superadmin" ? (
          <Switch checked={isActive} size="small" disabled />
        ) : (
          <Popconfirm title="Toggle?" onConfirm={() => toggleMutation.mutate(employee.id)}>
            <Switch checked={isActive} size="small" />
          </Popconfirm>
        ),
    },
    {
      title: "",
      width: 165,
      render: (_, employee) => (
        <Space size={0}>
          <Button type="text" icon={<EditOutlined />} onClick={() => openEdit(employee)} />
          {/* Without a hub there is no attendance to take, so nothing to waive.
              Super admin only, and the server enforces the same: switching it
              off mid-shift leaves the person unable to close a day they were
              let into, which the sweep then records as a half day. */}
          {currentRole === "SUPER_ADMIN" && (employee.hubScopes?.length || employee.hubId) && (
            <Tooltip
              title={
                employee.canCheckInAnywhere
                  ? "Can check in from anywhere — click to require the hub distance"
                  : "Allow check-in from anywhere"
              }
            >
              <Button
                type={employee.canCheckInAnywhere ? "primary" : "text"}
                icon={<EnvironmentOutlined />}
                loading={checkInAnywhereMutation.isPending && checkInAnywhereMutation.variables?.id === employee.id}
                onClick={() =>
                  checkInAnywhereMutation.mutate({ id: employee.id, allowed: !employee.canCheckInAnywhere })
                }
              />
            </Tooltip>
          )}
          <Button
            type="text"
            icon={<KeyOutlined />}
            onClick={() => openResetPassword(employee)}
            title="Reset password"
          />
          <Tooltip title="Certificates">
            <Button type="text" icon={<SafetyCertificateOutlined />} onClick={() => setCertificatesFor(employee)} />
          </Tooltip>
        </Space>
      ),
    },
  ];

  return (
    <>
      <div className="toolbar-row">
        <div className="toolbar-filters">
          <TypewriterSearchInput
            prefix={<SearchOutlined />}
            phrases={["Search by name...", "Search by mobile...", "Search by email..."]}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            style={{ width: 260 }}
          />
          <Select
            allowClear
            placeholder="Role"
            style={{ width: 150 }}
            options={allRoles.map((role) => ({ value: role.name, label: formatRole(role.name) }))}
            value={roleFilter}
            onChange={(value) => {
              setRoleFilter(value);
              setPage(1);
            }}
          />
          <Select
            allowClear
            placeholder="City"
            style={{ width: 160 }}
            options={cities.filter(isSwitchedOn).map((city) => ({ value: city.id, label: city.name }))}
            value={cityFilter}
            onChange={(value) => {
              setCityFilter(value);
              setPage(1);
            }}
          />
          {/* Status with its headcount: how many work here, and how many did. */}
          <Segmented
            value={statusFilter === undefined ? "all" : statusFilter ? "active" : "inactive"}
            onChange={(value) => {
              setStatusFilter(value === "all" ? undefined : value === "active");
              setPage(1);
            }}
            options={[
              { value: "active", label: `Active${activeCount != null ? ` (${activeCount})` : ""}` },
              { value: "inactive", label: `Inactive${inactiveCount != null ? ` (${inactiveCount})` : ""}` },
              { value: "all", label: `All${totalCount != null ? ` (${totalCount})` : ""}` },
            ]}
          />
        </div>
        {creatableRoles.length > 0 && (
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            Add Employee
          </Button>
        )}
      </div>

      <Table
        rowKey="id"
        dataSource={data?.employees ?? []}
        loading={isLoading}
        size="small"
        pagination={{
          current: page,
          pageSize,
          total: data?.total ?? 0,
          showSizeChanger: true,
          pageSizeOptions: [20, 50, 100],
          showTotal: (total) => `${total} employees`,
          onChange: (nextPage, nextPageSize) => {
            setPage(nextPage);
            if (nextPageSize !== pageSize) setPageSize(nextPageSize);
          },
        }}
        expandable={{
          expandedRowRender: (employee) => (
            <Descriptions size="small" column={3}>
              <Descriptions.Item label="Date of Birth">{formatDisplayDate(employee.dateOfBirth)}</Descriptions.Item>
              <Descriptions.Item label="Joined Date">{formatDisplayDate(employee.joiningDate)}</Descriptions.Item>
              <Descriptions.Item label="End Date">{formatDisplayDate(employee.endDate)}</Descriptions.Item>
            </Descriptions>
          ),
        }}
        columns={columns}
        scroll={{ x: 1100, y: "calc(100vh - 320px)" }}
        sticky
      />

      <EmployeeDrawer
        open={drawerOpen}
        editing={editing}
        cities={cities}
        hubs={hubs}
        creatableRoles={creatableRoles}
        saving={saveMutation.isPending}
        onClose={() => {
          setDrawerOpen(false);
          setEditing(null);
        }}
        onSubmit={(values) => saveMutation.mutate(values)}
      />

      <EmployeeCertificatesModal employee={certificatesFor} onClose={() => setCertificatesFor(null)} />

      <ResetPasswordDrawer
        open={passwordDrawerOpen}
        employee={passwordTarget}
        loading={passwordMutation.isPending}
        onClose={() => {
          setPasswordDrawerOpen(false);
          setPasswordTarget(null);
        }}
        onSubmit={(password) => {
          if (passwordTarget) {
            passwordMutation.mutate({ id: passwordTarget.id, password });
          }
        }}
      />
    </>
  );
}
