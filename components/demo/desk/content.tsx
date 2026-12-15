"use client";
import { useState } from "react";
import Link from "next/link";
import { faqsService, type Faq } from "@/features/faqs/services/faqs-service";
import { socialService, type SocialPost } from "@/features/social/services/social-service";
import { supportService, type SupportThread } from "@/features/support/services/support-service";
import type { ProductStockRow, StockMovement } from "@/features/shop/services/shop-service";
import { css, Heading, Metrics, Panel, ErrorText, useSave, rupees, dayLabel } from "../operations/common";
import { Pending, Field, Records, useDesk } from "./common";
import { submit } from "./api";
export function Content({ social = false }: { social?: boolean }) {
  const [id, show] = useState(-1),
    close = () => show(-1),
    save = useSave<unknown>(close);
  const q = useDesk<(Faq | SocialPost)[]>(social ? "social" : "faqs");
  if (!q.data) return <Pending query={q} />;
  const rows = q.data.map((v) =>
    "question" in v
      ? { id: v.id, title: v.question, body: v.answer, category: v.category, active: v.isActive }
      : { id: v.id, title: v.title, body: v.body, category: v.category, active: v.isPublished },
  );
  const row = rows.find((v) => v.id === id);
  function open(id: number) {
    save.reset();
    show(id);
  }
  return (
    <div className={css.space}>
      <Heading
        title={social ? "Social posts" : "Help and FAQs"}
        sub={
          social
            ? "Demo publishing is local. Media uploads and external notifications are disabled."
            : "Maintain the local help library. Published entries stay in this browser."
        }
        add={social ? "New post" : "New FAQ"}
        onAdd={() => open(0)}
      />
      <Records
        rows={rows}
        match={(v) => v.title + v.body + v.category}
        hint="Search text or category"
        cols={[
          [
            social ? "Post" : "Question",
            (v) => (
              <button className={css.link} onClick={() => open(v.id)}>
                {v.title}
              </button>
            ),
          ],
          ["Category", (v) => v.category || "General"],
          [social ? "Text" : "Answer", (v) => v.body],
          ["Visibility", (v) => (v.active ? "Published locally" : "Draft")],
        ]}
      />
      {id >= 0 && (
        <Panel title={social ? "Social post" : "Help entry"} close={close}>
          <form
            className={css.form}
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget),
                title = String(d.get("title")),
                body = String(d.get("body")),
                category = String(d.get("category")),
                active = d.get("active") === "yes";
              const post = { title, body, isPublished: active, category: category as SocialPost["category"] },
                faq = { question: title, answer: body, category, isActive: active };
              save.mutate(async () =>
                social
                  ? id
                    ? socialService.update(id, post)
                    : socialService.create(post)
                  : id
                    ? faqsService.update(id, faq)
                    : faqsService.create(faq),
              );
            }}
          >
            <Field label={social ? "Title" : "Question"} name="title" value={row?.title} />
            {social ? (
              <label>
                Category
                <select name="category" defaultValue={row?.category ?? "HIGHLIGHT"}>
                  <option value="HIGHLIGHT">Highlight</option>
                  <option value="CELEBRATION">Celebration</option>
                </select>
              </label>
            ) : (
              <Field label="Category" name="category" value={row?.category ?? "General"} />
            )}
            <label>
              {social ? "Text" : "Answer"}
              <textarea rows={5} required name="body" defaultValue={row?.body ?? ""} />
            </label>
            <label>
              Visibility
              <select name="active" defaultValue={row?.active ? "yes" : "no"}>
                <option value="no">Draft</option>
                <option value="yes">Published locally</option>
              </select>
            </label>
            <ErrorText error={save.error} />
            <button className={css.primary} disabled={save.isPending}>
              Save changes
            </button>
            {id > 0 && (
              <button
                className={css.action}
                type="button"
                disabled={save.isPending}
                onClick={() => {
                  if (confirm("Remove this local entry?"))
                    save.mutate(() => (social ? socialService.remove(id) : faqsService.remove(id)));
                }}
              >
                Remove entry
              </button>
            )}
          </form>
        </Panel>
      )}
    </div>
  );
}
export function Support() {
  const [id, view] = useState(0),
    [status, filter] = useState("");
  const close = () => view(0),
    save = useSave<unknown>(close),
    seen = useSave<unknown>(() => {});
  const q = useDesk<SupportThread[]>("support/threads");
  if (!q.data) return <Pending query={q} />;
  const row = q.data.find((v) => v.id === id);
  return (
    <div className={css.space}>
      <Heading title="Support inbox" sub="Simulated conversations. Replies stay in this browser." />
      <Metrics
        values={[
          ["Open", q.data.filter((t) => !t.closedAt).length],
          ["Awaiting reply", q.data.filter((t) => t.awaitingReply).length],
          ["Closed", q.data.filter((t) => t.closedAt).length],
        ]}
      />
      <Records
        rows={q.data.filter((t) => !status || t.status === status)}
        match={(t) => [t.customer?.name, t.ticketNo, t.subject, t.lastMessage].join(" ")}
        hint="Ticket, customer or message"
        tools={
          <select aria-label="Ticket status" value={status} onChange={(e) => filter(e.target.value)}>
            <option value="">All tickets</option>
            <option value="OPEN">Open</option>
            <option value="CLOSED">Closed</option>
          </select>
        }
        cols={[
          [
            "Ticket",
            (v) => (
              <button
                className={css.link}
                onClick={() => {
                  save.reset();
                  view(v.id);
                  if (v.unreadByAdmin) seen.mutate(() => supportService.markRead(v.id));
                }}
              >
                {v.ticketNo} · {v.subject}
              </button>
            ),
          ],
          ["Customer", (v) => v.customer?.name],
          ["Latest message", (v) => v.lastMessage],
          ["Status", (v) => (v.awaitingReply ? "Awaiting reply" : v.status)],
        ]}
      />
      {row && (
        <Panel title={row.subject ?? "Conversation"} close={close}>
          <div className={css.space}>
            <Link href={"/customers?id=" + row.customerId}>{row.customer?.name}</Link>
            {row.messages?.map((m) => (
              <section key={m.id} className={css.section}>
                <small>
                  {m.senderType} · {dayLabel(m.createdAt)}
                </small>
                <p>{m.text}</p>
              </section>
            ))}
            <ErrorText error={save.error ?? seen.error} />
            {!row.closedAt && (
              <form
                className={css.form}
                onSubmit={(e) => {
                  e.preventDefault();
                  const text = String(new FormData(e.currentTarget).get("text"));
                  save.mutate(() => supportService.sendMessage(id, text));
                }}
              >
                <label>
                  Reply
                  <textarea required rows={3} name="text" />
                </label>
                <button disabled={save.isPending} className={css.primary}>
                  Save demo reply
                </button>
              </form>
            )}
            <button
              className={css.action}
              disabled={save.isPending}
              onClick={() =>
                save.mutate(() =>
                  row.closedAt ? supportService.reopenThread(id) : supportService.closeThread(id),
                )
              }
            >
              {row.closedAt ? "Reopen ticket" : "Close ticket"}
            </button>
          </div>
        </Panel>
      )}
    </div>
  );
}
export function Shop() {
  const [id, open] = useState(0),
    [hubId, set] = useState("");
  const q = useDesk<(ProductStockRow & { price: string })[]>("shop/stock");
  const close = () => open(0),
    save = useSave(close);
  const history = useDesk<StockMovement[]>(
    "shop/products/" + id + "/stock",
    { hubId: hubId || undefined },
    id > 0,
  );
  if (!q.data) return <Pending query={q} />;
  const s = q.data.find((v) => v.productId === id),
    hubs = q.data[0]?.hubs ?? [];
  const rows = q.data.map((r) => ({
    ...r,
    id: r.productId,
    stock: hubId ? r.hubs.find((h) => h.hubId === Number(hubId))!.quantity : r.total,
  }));
  return (
    <div className={css.space}>
      <Heading
        title="Shop inventory"
        sub="Receive stock and record physical counts. Order fulfilment and salary deductions are unavailable."
      />
      <Metrics
        values={[
          ["Products", rows.length],
          ["Stock on hand", rows.reduce((n, r) => n + r.stock, 0)],
          ["Locations", hubId ? 1 : hubs.length],
        ]}
      />
      <Records
        rows={rows}
        match={(r) => r.name + r.categoryName}
        hint="Product or category"
        tools={
          <select aria-label="Stock location" value={hubId} onChange={(e) => set(e.target.value)}>
            <option value="">All hubs</option>
            {hubs.map((h) => (
              <option key={h.hubId} value={h.hubId}>
                {h.hubName}
              </option>
            ))}
          </select>
        }
        cols={[
          [
            "Product",
            (r) => (
              <button
                className={css.link}
                onClick={() => {
                  save.reset();
                  open(r.id);
                }}
              >
                {r.name}
              </button>
            ),
          ],
          ["Category", (r) => r.categoryName],
          ["Price", (r) => rupees(r.price)],
          ["On hand", (r) => r.stock],
        ]}
      />
      {s && (
        <Panel title={s.name} close={close}>
          <form
            className={css.form}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                hubId = Number(f.get("hubId"));
              save.mutate(() =>
                submit("shop/products/" + id + "/stock", {
                  hubId,
                  quantity: Number(f.get("quantity")),
                  note: f.get("note"),
                  mode: f.get("mode"),
                  previous: s.hubs.find((h) => h.hubId === hubId)?.quantity,
                }),
              );
            }}
          >
            <label>
              Hub
              <select name="hubId" defaultValue={hubId || undefined}>
                {s.hubs
                  .filter((h) => !hubId || h.hubId === Number(hubId))
                  .map((h) => (
                    <option key={h.hubId} value={h.hubId}>
                      {h.hubName} · {h.quantity} on hand
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Movement
              <select name="mode">
                <option value="adjust">Receive stock</option>
                <option value="set">Set physical count</option>
              </select>
            </label>
            <Field name="quantity" label="Units" type="number" />
            <Field name="note" label="Reason" />
            <ErrorText error={save.error ?? history.error} />
            <button className={css.primary} disabled={save.isPending}>
              Update stock
            </button>
            <h3>Stock history</h3>
            {history.data?.map((m) => (
              <section key={m.id}>
                <strong>
                  {m.hub?.name} · {m.delta > 0 ? "+" : ""}
                  {m.delta}
                </strong>
                <p>
                  {m.note} · {m.balanceAfter} on hand
                </p>
                <small>
                  {dayLabel(m.createdAt)} · {m.createdBy?.name}
                </small>
              </section>
            ))}
          </form>
        </Panel>
      )}
    </div>
  );
}
