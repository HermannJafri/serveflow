"use client";

import { useEffect, useRef, useState } from "react";
import {
  App, Avatar, Badge, Button, Card, Empty, Image, Input, List, Space, Spin, Tabs, Tag, Typography,
} from "antd";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { CheckOutlined, EnvironmentOutlined, SendOutlined, UndoOutlined, UserOutlined } from "@ant-design/icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { getDashboardSocket } from "@/services/socket/dashboard-socket";
import { useAllowedTabs } from "@/features/access/hooks/use-access";
import { supportService, type SupportThread } from "../services/support-service";

dayjs.extend(relativeTime);

const { Text } = Typography;

export function SupportView() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<"OPEN" | "CLOSED">("OPEN");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const tabItems = [
    { key: "OPEN", label: <ActiveTabLabel /> },
    { key: "CLOSED", label: "Closed Tickets" },
  ];
  const allowedTabs = useAllowedTabs("/support", tabItems);

  // Live socket invalidation
  useEffect(() => {
    const socket = getDashboardSocket();
    const onUpdate = () => {
      qc.invalidateQueries({ queryKey: ["support-threads"] });
      qc.invalidateQueries({ queryKey: ["support-unread"] });
      if (selectedId) qc.invalidateQueries({ queryKey: ["support-thread", selectedId] });
    };
    const onDeleted = (payload?: { threadId?: number; id?: number }) => {
      const deletedId = payload?.threadId ?? payload?.id;
      qc.invalidateQueries({ queryKey: ["support-threads"] });
      qc.invalidateQueries({ queryKey: ["support-unread"] });
      if (deletedId) qc.removeQueries({ queryKey: ["support-thread", deletedId] });
      if (selectedId && deletedId === selectedId) setSelectedId(null);
    };
    socket.on("support:message:new", onUpdate);
    socket.on("support:thread:updated", onUpdate);
    socket.on("support:thread:deleted", onDeleted);
    return () => {
      socket.off("support:message:new", onUpdate);
      socket.off("support:thread:updated", onUpdate);
      socket.off("support:thread:deleted", onDeleted);
    };
  }, [qc, selectedId]);

  const firstTab = allowedTabs[0];
  if (firstTab && !allowedTabs.some((item) => item.key === tab)) {
    setTab(firstTab.key as "OPEN" | "CLOSED");
    setSelectedId(null);
  }

  return (
    <div style={{ padding: "0 4px" }}>
      {allowedTabs.length > 0 ? (
        <Tabs
          activeKey={tab}
          onChange={(k) => { setTab(k as "OPEN" | "CLOSED"); setSelectedId(null); }}
          items={allowedTabs}
          style={{ marginBottom: 4 }}
        />
      ) : null}

      <div style={{ display: "flex", gap: 16, height: "calc(100vh - 240px)" }}>
        <Card size="small" style={{ width: 340, padding: 0, overflow: "hidden", display: "flex", flexDirection: "column" }}
          styles={{ body: { padding: 0, flex: 1, overflowY: "auto" } }}
        >
          {allowedTabs.length > 0
            ? <ThreadList status={tab} selectedId={selectedId} onSelect={setSelectedId} />
            : <Empty style={{ padding: 24 }} description="No support tabs allowed" />}
        </Card>

        <Card size="small" style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", minWidth: 0 }}
          styles={{ body: { padding: 0, flex: 1, display: "flex", flexDirection: "column", minHeight: 0 } }}
        >
          {selectedId ? (
            <ChatPane threadId={selectedId} />
          ) : (
            <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Empty description={tab === "OPEN" ? "Select an active ticket" : "Select a closed ticket"} />
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

// ── Tab label with badge for active count ────────────────────────────────────

function ActiveTabLabel() {
  const { data = { unread: 0 } } = useQuery({
    queryKey: ["support-unread"],
    queryFn: () => supportService.unreadCount(),
    refetchInterval: 30_000,
  });
  return (
    <Space>
      <span>Active Tickets</span>
      {data.unread > 0 && <Badge count={data.unread} size="small" style={{ background: "#ef4444" }} />}
    </Space>
  );
}

// ── Threads list per tab ─────────────────────────────────────────────────────

function ThreadList({ status, selectedId, onSelect }: { status: "OPEN" | "CLOSED"; selectedId: number | null; onSelect: (id: number) => void }) {
  const { data: threads = [], isLoading } = useQuery({
    queryKey: ["support-threads", status],
    queryFn: () => supportService.listThreads(status),
    refetchInterval: 30_000,
  });

  return (
    <List
      loading={isLoading}
      dataSource={threads}
      locale={{ emptyText: <Empty description={status === "OPEN" ? "No active tickets" : "No closed tickets"} /> }}
      renderItem={(t) => (
        <List.Item
          onClick={() => onSelect(t.id)}
          style={{
            padding: "12px 14px", cursor: "pointer",
            background: selectedId === t.id ? "rgba(128,59,163,0.08)" : undefined,
            borderLeft: selectedId === t.id ? "3px solid #803ba3" : "3px solid transparent",
          }}
        >
          <List.Item.Meta
            avatar={<Avatar src={participantPhoto(t) ?? undefined} icon={<UserOutlined />} />}
            title={
              <Space style={{ width: "100%", justifyContent: "space-between" }}>
                <Space size={6}>
                  <Text strong style={{ fontSize: 13 }}>{participantName(t)}</Text>
                  <Tag style={{ marginInlineEnd: 0, fontSize: 10 }} color={t.customerId ? "blue" : "geekblue"}>
                    {t.customerId ? "Customer" : "Hero"}
                  </Tag>
                  <Tag style={{ marginInlineEnd: 0, fontSize: 10 }} color={status === "OPEN" ? "purple" : "default"}>
                    {t.ticketNo ?? `#${t.id}`}
                  </Tag>
                </Space>
                <Space size={4}>
                  {t.unreadByAdmin > 0 ? (
                    <Badge count={t.unreadByAdmin} />
                  ) : (
                    // Read but not answered. Without this the thread looks
                    // handled — the count is gone the moment somebody opens
                    // it — and a customer waits on a ticket everybody
                    // believes is dealt with.
                    t.awaitingReply && <Badge dot title="Waiting for a reply" />
                  )}
                  <Text type="secondary" style={{ fontSize: 11 }}>{dayjs(t.lastMessageAt).fromNow(true)}</Text>
                </Space>
              </Space>
            }
            description={
              <>
                {t.subject && <Text type="secondary" style={{ fontSize: 11, fontWeight: 500 }}>{t.subject}<br /></Text>}
                <Text type="secondary" ellipsis style={{ fontSize: 12 }}>{t.lastMessage ?? "—"}</Text>
              </>
            }
          />
        </List.Item>
      )}
    />
  );
}

// ── Chat pane with typing indicator ──────────────────────────────────────────

function ChatPane({ threadId }: { threadId: number }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [draft, setDraft] = useState("");
  const [theyAreTyping, setTheyAreTyping] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopTypingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingEmitRef = useRef<number>(0);
  const isTypingRef = useRef<boolean>(false);

  const { data: thread, isLoading, isError, error, refetch } = useQuery<SupportThread>({
    queryKey: ["support-thread", threadId],
    queryFn: () => supportService.getThread(threadId),
    refetchInterval: 10_000,
  });

  // Mark as read whenever thread loads with unread
  useEffect(() => {
    if (thread && thread.unreadByAdmin > 0) {
      void supportService.markRead(threadId).then(() => {
        qc.invalidateQueries({ queryKey: ["support-threads"] });
        qc.invalidateQueries({ queryKey: ["support-unread"] });
      });
    }
  }, [thread, threadId, qc]);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [thread?.messages?.length, theyAreTyping]);

  // ── Typing event handling ──────────────────────────────────────────────
  useEffect(() => {
    const socket = getDashboardSocket();
    interface TypingPayload { threadId: number; senderType: "HERO" | "CUSTOMER" | "ADMIN"; isTyping: boolean }
    const onTyping = (data: TypingPayload) => {
      if (data.threadId !== threadId || data.senderType === "ADMIN") return;
      setTheyAreTyping(!!data.isTyping);
      // Safety: hide after 5s of no further events
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      if (data.isTyping) {
        typingTimeoutRef.current = setTimeout(() => setTheyAreTyping(false), 5000);
      }
    };
    socket.on("support:typing", onTyping);
    return () => {
      socket.off("support:typing", onTyping);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    };
  }, [threadId]);

  function emitTyping(typing: boolean) {
    if (isTypingRef.current === typing) return;
    isTypingRef.current = typing;
    getDashboardSocket().emit("support:typing", { threadId, isTyping: typing });
  }

  function handleDraftChange(v: string) {
    setDraft(v);
    const now = Date.now();
    // Throttle "isTyping: true" emissions (max every 2s)
    if (now - lastTypingEmitRef.current > 2000) {
      lastTypingEmitRef.current = now;
      emitTyping(true);
    }
    // Debounce stop-typing: after 2s of no edits, emit false
    if (stopTypingTimerRef.current) clearTimeout(stopTypingTimerRef.current);
    stopTypingTimerRef.current = setTimeout(() => emitTyping(false), 2000);
  }

  const sendMut = useMutation({
    mutationFn: (text: string) => supportService.sendMessage(threadId, text),
    onSuccess: () => {
      setDraft("");
      emitTyping(false);
      qc.invalidateQueries({ queryKey: ["support-thread", threadId] });
      qc.invalidateQueries({ queryKey: ["support-threads"] });
    },
    onError: () => message.error("Failed to send"),
  });

  const closeMut = useMutation({
    mutationFn: () => supportService.closeThread(threadId),
    onSuccess: () => {
      message.success("Ticket closed");
      qc.invalidateQueries({ queryKey: ["support-thread", threadId] });
      qc.invalidateQueries({ queryKey: ["support-threads"] });
    },
  });

  const reopenMut = useMutation({
    mutationFn: () => supportService.reopenThread(threadId),
    onSuccess: () => {
      message.success("Ticket reopened");
      qc.invalidateQueries({ queryKey: ["support-thread", threadId] });
      qc.invalidateQueries({ queryKey: ["support-threads"] });
    },
  });

  function send() {
    const text = draft.trim();
    if (!text) return;
    sendMut.mutate(text);
  }

  // A ticket that will not load used to render nothing at all: a blank white
  // card, no header, no messages, and no reply box — which reads as "the
  // textbox is missing" rather than "this did not load". An agent reported
  // exactly that and there was nothing on screen to say why.
  if (isLoading) {
    return (
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Spin />
      </div>
    );
  }
  if (isError || !thread) {
    const status = (error as { response?: { status?: number } })?.response?.status;
    return (
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            <div style={{ textAlign: "center" }}>
              <div style={{ fontWeight: 500, marginBottom: 4 }}>
                {status === 403
                  ? "This ticket is outside your regions"
                  : status === 404
                    ? "This ticket no longer exists"
                    : "This ticket could not be loaded"}
              </div>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {status === 403
                  ? "It belongs to a customer or hero in another region, so it cannot be opened or replied to."
                  : getApiErrorMessage(error, "Try again, or reload the page.")}
              </Text>
            </div>
          }
        >
          {status !== 403 && status !== 404 && (
            <Button size="small" onClick={() => void refetch()}>Try again</Button>
          )}
        </Empty>
      </div>
    );
  }
  const isClosed = thread.status === "CLOSED";

  return (
    <>
      {/* Header */}
      <div style={{ padding: 14, borderBottom: "1px solid var(--jf-border-subtle)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Space>
          <Avatar src={participantPhoto(thread) ?? undefined} icon={<UserOutlined />} />
          <div>
            <Space size={6}>
              <Text strong>{participantName(thread)}</Text>
              <Tag color={thread.customerId ? "blue" : "geekblue"} style={{ marginInlineEnd: 0 }}>
                {thread.customerId ? "Customer" : "Hero"}
              </Tag>
              <Tag color={isClosed ? "default" : "purple"} style={{ marginInlineEnd: 0 }}>
                {thread.ticketNo ?? `#${thread.id}`}
              </Tag>
            </Space>
            <div>
              <Text type="secondary" style={{ fontSize: 12 }}>{participantPhone(thread)}</Text>
              {thread.subject && (
                <Text type="secondary" style={{ fontSize: 12, marginLeft: 10 }}>· {thread.subject}</Text>
              )}
            </div>
            {thread.booking && (
              <div>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  <EnvironmentOutlined /> Booking {thread.booking.bookingNo}
                  {thread.booking.city ? ` · ${thread.booking.city.name}` : ""}
                </Text>
              </div>
            )}
          </div>
        </Space>
        <Space>
          {isClosed ? (
            <Button icon={<UndoOutlined />} onClick={() => reopenMut.mutate()} loading={reopenMut.isPending}>Reopen</Button>
          ) : (
            <Button icon={<CheckOutlined />} onClick={() => closeMut.mutate()} loading={closeMut.isPending}>
              Mark Resolved
            </Button>
          )}
        </Space>
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          padding: 16,
          background: "var(--ant-color-bg-layout)",
        }}
      >
        {(thread.messages ?? []).map((m) => (
          <div key={m.id}
            style={{
              display: "flex",
              justifyContent: m.senderType === "ADMIN" ? "flex-end" : "flex-start",
              marginBottom: 10,
            }}
          >
            <div style={{
              maxWidth: "70%",
              padding: "8px 12px",
              borderRadius: 12,
              background: m.senderType === "ADMIN"
                ? "#803ba3"
                : "var(--ant-color-bg-container)",
              color: m.senderType === "ADMIN"
                ? "#fff"
                : "var(--ant-color-text)",
              border: m.senderType === "ADMIN" ? "none" : "1px solid #eee",
              fontSize: 13.5,
              lineHeight: 1.45,
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}>
              {/* A screenshot the customer sent; click to open it full size. */}
              {m.imageUrl ? (
                <div style={{ marginBottom: m.text ? 6 : 0 }}>
                  <Image
                    src={m.imageUrl}
                    alt="Picture sent by the customer"
                    width={240}
                    style={{ borderRadius: 8, objectFit: "cover", maxHeight: 320 }}
                  />
                </div>
              ) : null}
              {m.text}
              <div style={{ fontSize: 10, opacity: 0.7, marginTop: 4, textAlign: "right" }}>
                {dayjs(m.createdAt).format("HH:mm")}
              </div>
            </div>
          </div>
        ))}

        {/* Typing indicator */}
        {theyAreTyping && (
          <div style={{ display: "flex", justifyContent: "flex-start", marginBottom: 10 }}>
            <div style={{
              padding: "10px 14px",
              borderRadius: 12,
              background: "var(--ant-color-bg-container)",
              border: "1px solid var(--jf-border)",
            }}>
              <TypingDots />
            </div>
          </div>
        )}

        {isClosed && (
          <div style={{ textAlign: "center", padding: "12px 0" }}>
            <Tag color="default">This ticket was closed {thread.closedAt ? dayjs(thread.closedAt).fromNow() : ""}</Tag>
          </div>
        )}
      </div>

      {/* Composer */}
      <div style={{ borderTop: "1px solid var(--jf-border-subtle)", padding: 10 }}>
        <Space.Compact style={{ width: "100%" }}>
          <Input.TextArea
            placeholder={isClosed ? "Reopen the ticket to reply" : "Type a reply..."}
            value={draft}
            onChange={(e) => handleDraftChange(e.target.value)}
            onPressEnter={(e) => { if (!e.shiftKey) { e.preventDefault(); send(); } }}
            autoSize={{ minRows: 1, maxRows: 4 }}
            disabled={isClosed}
          />
          <Button type="primary" icon={<SendOutlined />} onClick={send}
            loading={sendMut.isPending} disabled={isClosed || !draft.trim()}
          >Send</Button>
        </Space.Compact>
      </div>
    </>
  );
}

// ── Bouncing-dots typing indicator ───────────────────────────────────────────

function participantName(thread: SupportThread) {
  const person = thread.customer ?? thread.hero;
  return person?.name ?? person?.phone ?? "Unknown";
}

function participantPhone(thread: SupportThread) {
  return (thread.customer ?? thread.hero)?.phone ?? "";
}

function participantPhoto(thread: SupportThread) {
  return (thread.customer ?? thread.hero)?.profilePhotoUrl ?? null;
}

function TypingDots() {
  return (
    <span aria-label="typing" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
      <Dot delay="0s" />
      <Dot delay="0.18s" />
      <Dot delay="0.36s" />
      <style>{`
        @keyframes typing-bounce {
          0%, 60%, 100% { transform: translateY(0); opacity: 0.35; }
          30%           { transform: translateY(-4px); opacity: 1; }
        }
      `}</style>
    </span>
  );
}

function Dot({ delay }: { delay: string }) {
  return (
    <span
      style={{
        display: "inline-block",
        width: 6, height: 6,
        background: "var(--jf-primary)",
        borderRadius: "50%",
        animation: "typing-bounce 1.1s infinite",
        animationDelay: delay,
      }}
    />
  );
}
