import type { AccessMe } from "@/features/access/services/access-service";
import type { LocalRequest } from "./router";
import type { SupportMessage } from "@/features/support/services/support-service";
import type { Faq } from "@/features/faqs/services/faqs-service";
import type { SocialPost } from "@/features/social/services/social-service";
import { authorize, inScope } from "./session";
import { invalid } from "./errors";
import { commitDesk } from "./packages";
import { conflict, required, unavailable, unsupported } from "./shared";
export function contentSeed(day: string, customers: { id: number }[]) {
  const createdAt = day + "T09:00:00+05:30";
  const faqs: Faq[] = [
    {
      id: 1,
      category: "Bookings",
      question: "How do I change a visit date?",
      answer: "Open the booking and use Reschedule to choose a future appointment.",
      isActive: true,
      sortOrder: 1,
      createdAt,
    },
    {
      id: 2,
      category: "Packages",
      question: "When is a visit used?",
      answer:
        "Scheduled visits are reserved until completion. Cancelling the booking releases the reservation.",
      isActive: true,
      sortOrder: 2,
      createdAt,
    },
  ];
  const posts: SocialPost[] = [
    {
      id: 1,
      title: "Service team spotlight",
      body: "Meet the teams helping customers with home cleaning and repairs.",
      heroName: null,
      heroId: null,
      imageUrl: null,
      videoUrl: null,
      isPublished: false,
      mediaType: "IMAGE",
      category: "HIGHLIGHT",
      createdAt,
    },
  ];
  const threads = customers.slice(0, 10).map((c, i) => {
    const subject = ["Rescheduling a service", "Request for invoice", "Package visit balance"][i % 3];
    const message: SupportMessage = {
      id: 1,
      threadId: i + 1,
      senderType: "CUSTOMER",
      senderAdminId: null,
      text: [
        "Can I move my visit to a later slot?",
        "Where can I find my completed service invoice?",
        "How do I check my remaining visits?",
      ][i % 3],
      isRead: false,
      createdAt,
    };
    return { id: i + 1, customerId: c.id, subject, closedAt: null as string | null, messages: [message] };
  });
  return { faqs, posts, threads };
}
export function support(r: LocalRequest, a: AccessMe) {
  const { db, path, method, body, params } = r;
  authorize(a, "/support");
  const rows = db.threads.flatMap((t) => {
    const c = db.customers.find((c) => c.id === t.customerId)!;
    if (!inScope(a, c.hubId)) return [];
    const last = t.messages.at(-1)!;
    return [
      {
        ...t,
        ticketNo: "SF-T" + t.id,
        participantType: "CUSTOMER",
        heroId: null,
        hero: null,
        customer: { id: c.id, name: c.name, phone: c.phone, profilePhotoUrl: null },
        createdAt: t.messages[0].createdAt,
        lastMessageAt: last.createdAt,
        lastMessage: last.text,
        status: t.closedAt ? "CLOSED" : "OPEN",
        unreadByAdmin: t.messages.filter((m) => !m.isRead && m.senderType !== "ADMIN").length,
        unreadByHero: 0,
        unreadByCustomer: t.messages.filter((m) => m.senderType === "ADMIN" && !m.isRead).length,
        awaitingReply: !t.closedAt && last.senderType !== "ADMIN",
      },
    ];
  });
  if (path === "/support/unread-count" && method === "GET")
    return {
      pending: rows.filter((v) => v.awaitingReply).length,
      unread: rows.reduce((n, v) => n + v.unreadByAdmin, 0),
    };
  if (path === "/support/threads" && method === "GET")
    return rows.filter((v) => !params.has("status") || params.get("status") === v.status);
  const match = path.match(/^\/support\/threads\/(\d+)(?:\/(messages|read|close|reopen))?$/);
  if (!match) return unsupported();
  const row = rows.find((v) => v.id === Number(match[1])) ?? unavailable();
  if (!match[2] && method === "GET") return row;
  const t = db.threads.find((v) => v.id === row.id)!;
  const at = new Date().toISOString();
  if (match[2] === "messages" && method === "POST") {
    if (t.closedAt) conflict("Reopen this thread first.");
    const msg: SupportMessage = {
      threadId: t.id,
      id: t.messages.length + 1,
      text: required(body.text, "text"),
      senderType: "ADMIN",
      senderAdminId: a.userId,
      createdAt: at,
      isRead: false,
    };
    t.messages.push(msg);
    r.changed();
    r.notify("support:message:new", { id: t.id });
    return msg;
  }
  if (method !== "PATCH") return unsupported();
  if (match[2] === "read") {
    for (const m of t.messages) if (m.senderType !== "ADMIN") m.isRead = true;
  } else if (match[2] === "close" || match[2] === "reopen") {
    if (!!t.closedAt === (match[2] === "close")) conflict("The status has already changed.");
    t.closedAt = t.closedAt ? null : at;
  } else return unsupported();
  r.changed();
  r.notify("support:thread:updated", { id: t.id });
  return { id: t.id, closedAt: t.closedAt };
}
export function content(r: LocalRequest, a: AccessMe) {
  const { path, method, db } = r;
  const match = path.match(/^\/(social|faqs)(?:\/(\d+))?$/);
  if (!match) return unsupported();
  const faq = match[1] === "faqs",
    id = Number(match[2]);
  authorize(a, faq ? "/faqs" : "/social");
  const list = faq ? db.faqs : db.posts;
  if (method === "GET" && !id) return list.slice().reverse();
  if (!(id ? ["PATCH", "DELETE"].includes(method) : method === "POST")) return unsupported();
  const index = list.findIndex((v) => v.id === id);
  if (id && index < 0) unavailable();
  if (method === "DELETE") {
    const [v] = list.splice(index, 1);
    commitDesk(r, id);
    return { id: v.id };
  }
  const b = r.body instanceof FormData ? Object.fromEntries(r.body) : r.body;
  if (b.image || b.video) return unsupported();
  const key = id || Math.max(0, ...list.map((v) => v.id)) + 1;
  const createdAt = new Date().toISOString();
  if (faq) {
    const old = db.faqs[index];
    if (b.isActive !== undefined && typeof b.isActive !== "boolean")
      invalid("isActive", "Choose visibility.");
    const item: Faq = {
      id: key,
      createdAt: old?.createdAt ?? createdAt,
      category: String(b.category ?? old?.category ?? ""),
      question: required(b.question ?? old?.question, "question"),
      answer: required(b.answer ?? old?.answer, "answer"),
      sortOrder: Number(b.sortOrder ?? old?.sortOrder ?? key),
      isActive: b.isActive ?? old?.isActive ?? true,
    };
    if (!Number.isInteger(item.sortOrder)) invalid("sortOrder", "Enter a whole number.");
    if (old) Object.assign(old, item);
    else db.faqs.push(item);
    commitDesk(r, key);
    return item;
  }
  const old = db.posts[index],
    toggle = b.title === "" && old;
  const category = toggle ? old.category : (b.category ?? old?.category);
  if (category !== "HIGHLIGHT" && category !== "CELEBRATION") invalid("category", "Choose a post category.");
  const post: SocialPost = {
    id: key,
    createdAt: old?.createdAt ?? createdAt,
    title: required(toggle ? old.title : (b.title ?? old?.title), "title"),
    category,
    body: String(b.body ?? old?.body ?? ""),
    isPublished: String(b.isPublished ?? old?.isPublished ?? false) === "true",
    heroId: null,
    heroName: null,
    imageUrl: null,
    videoUrl: null,
    mediaType: "IMAGE",
  };
  if (old) Object.assign(old, post);
  else db.posts.push(post);
  commitDesk(r, key);
  return post;
}
