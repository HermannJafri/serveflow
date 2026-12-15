import { useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Button,
  Empty,
  Popconfirm,
  Space,
  Tag,
  Tooltip,
  Typography,
  type TableProps,
} from "antd";
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  EditOutlined,
  EyeOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { SOURCE_LABELS } from "../constants";
import type { Hero } from "../types";
import { listHeroes, rejectHero, verifyHero } from "../services/heroes-service";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { HeroApplicationDetailsModal } from "./hero-application-details-modal";
import { HeroFormDrawer } from "./hero-form-drawer";
import { ReasonModal } from "./reason-modal";
import { HeroAvatar } from "./hero-ui";

const { Text } = Typography;

export function VerificationTab() {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [rejectTarget, setRejectTarget] = useState<Hero | null>(null);
  const [detailHero, setDetailHero] = useState<Hero | null>(null);
  const [editHero, setEditHero] = useState<Hero | undefined>();
  const [editOpen, setEditOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["heroes", "verification"],
    queryFn: () => listHeroes({ status: "PENDING_APPROVAL", limit: 100 }),
    refetchInterval: 15_000,      // auto-refresh every 15 s
    refetchIntervalInBackground: false,
  });

  const verifyMutation = useMutation({
    mutationFn: verifyHero,
    onSuccess: () => {
      void message.success("Hero verified");
      void queryClient.invalidateQueries({ queryKey: ["heroes"] });
    },
    // Refused while the hero's profile misses something; the server lists it.
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not verify this hero"), 8),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => rejectHero(id, reason),
    onSuccess: () => {
      void message.success("Hero rejected");
      setRejectTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["heroes"] });
    },
  });

  const heroes = data?.heroes ?? [];

  const columns: TableProps<Hero>["columns"] = [
    {
      title: "Hero",
      render: (_, hero) => (
        <div className="hx-person">
          <HeroAvatar hero={hero} size={38} />
          <div style={{ minWidth: 0 }}>
            <div className="hx-person-name">{hero.name ?? "No name yet"}</div>
            <div className="hx-person-sub">{hero.phone} · #{hero.id}</div>
          </div>
        </div>
      ),
    },
    {
      title: "Location",
      render: (_, hero) => (
        <div>
          <div>{hero.city?.name ?? <Text type="secondary">—</Text>}</div>
          {hero.hub ? <div className="hx-person-sub">{hero.hub.name}</div> : null}
        </div>
      ),
    },
    {
      title: "Source",
      dataIndex: "onboardingSource",
      render: (source: string | undefined) =>
        source ? <Tag>{SOURCE_LABELS[source] ?? source}</Tag> : "-",
    },
    {
      title: "Referred By",
      render: (_, hero) =>
        hero.referredByHero ? (
          <Text style={{ fontSize: 12 }}>
            {hero.referredByHero.name ?? hero.referredByHero.phone}
          </Text>
        ) : (
          <Text type="secondary" style={{ fontSize: 12 }}>Direct</Text>
        ),
    },
    {
      title: "Waiting",
      dataIndex: "createdAt",
      render: (createdAt: string) => {
        const days = dayjs().diff(dayjs(createdAt), "day");
        return (
          <div>
            <Text strong style={{ color: days > 2 ? "#dc2626" : days > 0 ? "#d97706" : undefined }}>
              {days === 0 ? "Today" : `${days} day${days === 1 ? "" : "s"}`}
            </Text>
            <div className="hx-person-sub">{dayjs(createdAt).format("DD MMM YYYY")}</div>
          </div>
        );
      },
    },
    {
      title: "Actions",
      render: (_, hero) => (
        <Space>
          <Button size="small" icon={<EyeOutlined />} onClick={() => setDetailHero(hero)}>Review</Button>
          <Tooltip title="Edit / Add Details">
            <Button
              size="small"
              icon={<EditOutlined />}
              onClick={() => { setEditHero(hero); setEditOpen(true); }}
            />
          </Tooltip>
          <Popconfirm
            title="Verify this hero?"
            onConfirm={() => verifyMutation.mutate(hero.id)}
            okText="Verify"
            okButtonProps={{ type: "primary" }}
          >
            <Button
              size="small"
              type="primary"
              icon={<CheckCircleOutlined />}
              loading={verifyMutation.isPending}
            >
              Verify
            </Button>
          </Popconfirm>
          <Button
            size="small"
            danger
            icon={<CloseCircleOutlined />}
            onClick={() => setRejectTarget(hero)}
          >
            Reject
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <>
      {heroes.length === 0 && !isLoading ? (
        <Empty description="No pending verifications" style={{ marginTop: 60 }} />
      ) : (
        <DataTable
          rowKey="id"
          dataSource={heroes}
          columns={columns}
          loading={isLoading}
          pagination={false}
          size="middle"
          onRow={(hero) => ({
            onClick: (event) => {
              // Buttons in the row do their own thing.
              if ((event.target as HTMLElement).closest("button, .ant-popover")) return;
              setDetailHero(hero);
            },
            style: { cursor: "pointer" },
          })}
        />
      )}

      <ReasonModal
        open={Boolean(rejectTarget)}
        title="Reject Hero"
        actionLabel="Reject"
        loading={rejectMutation.isPending}
        onCancel={() => setRejectTarget(null)}
        onConfirm={(reason) => {
          if (rejectTarget) {
            rejectMutation.mutate({ id: rejectTarget.id, reason });
          }
        }}
      />

      <HeroApplicationDetailsModal
        hero={detailHero}
        onClose={() => setDetailHero(null)}
        onVerified={() => setDetailHero(null)}
        onRejected={() => setDetailHero(null)}
        onEdit={() => {
          if (detailHero) {
            setEditHero(detailHero);
            setEditOpen(true);
          }
        }}
      />

      <HeroFormDrawer
        open={editOpen}
        hero={editHero}
        onClose={() => setEditOpen(false)}
        onSaved={() => setEditOpen(false)}
      />
    </>
  );
}
