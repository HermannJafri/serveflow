"use client";

import { FollowUps } from "../desk/calling";
import { Passes } from "../desk/packages";
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Spin } from "antd";
import { useQuery } from "@tanstack/react-query";
import apiClient from "@/services/api/client";
import { useAccess } from "@/features/access/hooks/use-access";
import { listBookings, assignHeroToBooking } from "@/features/bookings/services/bookings-service";
import { STATUS_LABEL } from "@/features/bookings/components/booking-status-badge";
import type { BookingStatus } from "@/features/bookings/types";
import * as customers from "@/features/customers/services/customers-service";
import * as heroes from "@/features/heroes/services/heroes-service";
import type { Hero } from "@/features/heroes/types";
import type { Customer } from "@/features/customers/types";
import {
  css,
  Heading,
  Grid,
  Search,
  ErrorText,
  Metrics,
  Panel,
  useFilters,
  useSave,
  useCatalog,
  useHubs,
  rupees,
  size,
  dayLabel,
} from "./common";

type LocalHero = Hero & { version: number; serviceIds: number[]; todayJobs: number; working: boolean };
type LocalCustomer = Customer & { version: number; hubId: number };
const getHero = (id: number) => apiClient.get<{ data: LocalHero }>("/heroes/" + id).then((r) => r.data.data);
const duty = (id: number, online: boolean, version: number) =>
  apiClient.patch("/demo/heroes/" + id + "/duty", { online, version });
const dutyText = (h: LocalHero) =>
  !h.isActive ? "Inactive" : h.dutyStatus === "OFFLINE" ? "Off duty" : h.working ? "Working" : "On duty";

export function Directory({ hero = false }: { hero?: boolean }) {
  const params = useSearchParams();
  return <DirectoryBody hero={hero} key={params.toString()} />;
}

function DirectoryBody({ hero }: { hero: boolean }) {
  const { can } = useAccess();
  const params = useSearchParams();
  const { filters, bind, update, reset, page, change } = useFilters();
  const hubs = useHubs();
  const allow = can(hero ? "heroes.create" : "customers.edit");
  const [id, open] = useState(Number(params.get("id")) || 0);
  const [creating, create] = useState(allow && params.has("new"));
  const filter = { ...filters, limit: size, page };
  const clients = useQuery({
    queryKey: ["customers", filter],
    queryFn: () => customers.listCustomers(filter),
    enabled: !hero,
  });
  const team = useQuery({
    queryKey: ["heroes", filter],
    queryFn: () => heroes.listHeroes(filter),
    enabled: hero,
  });
  const stats = useQuery({
    queryKey: ["customers", "stats", filters.hubId],
    queryFn: () => customers.getCustomerStats({ hubId: filters.hubId }),
    enabled: !hero,
  });
  const heroStats = useQuery({
    queryKey: ["heroes", "stats", filters.hubId],
    queryFn: () => heroes.getHeroStats({ hubId: filters.hubId }),
    enabled: hero,
  });
  const add = hero ? "New Hero" : "New customer";
  const pick = (id: number, name?: string) => (
    <button className={css.link} onClick={() => open(id)}>
      {name || "View profile"}
    </button>
  );
  const s = stats.data,
    h = heroStats.data;
  return (
    <div className={css.space}>
      <Heading
        title={hero ? "Hero roster" : "Customer directory"}
        sub={
          hero
            ? "Review duty, skills and assigned work."
            : "Find a customer, check past visits or book a service."
        }
        add={add}
        onAdd={allow ? () => create(true) : undefined}
      />
      <ErrorText error={hubs.error ?? stats.error ?? heroStats.error} />
      {hero && h && (
        <Metrics
          values={[
            ["Heroes", h.total],
            ["Active", h.ACTIVE],
            ["On duty", h.onDuty],
            ["Working", h.working],
          ]}
        />
      )}
      {!hero && s && (
        <Metrics
          values={[
            ["Customers", s.total],
            ["Active", s.active],
            ["Joined this month", s.newThisMonth],
            ["Joined today", s.today.total],
          ]}
        />
      )}
      <div className={css.box}>
        <div className={css.tools}>
          <Search
            value={filters.search ?? ""}
            onChange={(v) => update("search", v)}
            placeholder={hero ? "Find a Hero by name or phone" : "Search name, phone, email or address"}
          />
          <select aria-label="Hub" {...bind("hubId")}>
            <option value="">All hubs</option>
            {hubs.data?.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
          <select aria-label="Account status" {...bind("isActive")}>
            <option value="">All accounts</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
          {hero ? (
            <select aria-label="Working status" {...bind("dutyStatus")}>
              <option value="">All duty states</option>
              <option value="ONLINE">On duty</option>
              <option value="OFFLINE">Off duty</option>
            </select>
          ) : (
            <>
              <label>
                Joined from
                <input type="date" {...bind("joinedFrom")} />
              </label>
              <label>
                To
                <input type="date" {...bind("joinedTo")} />
              </label>
            </>
          )}
          <button onClick={reset}>Clear filters</button>
        </div>
        {hero ? (
          <Grid
            rows={(team.data?.heroes ?? []) as LocalHero[]}
            loading={team.isPending}
            error={team.error}
            retry={team.refetch}
            page={page}
            total={team.data?.total ?? 0}
            change={change}
            cols={[
              [
                "Hero",
                (h) => (
                  <>
                    {pick(h.id, h.name)}
                    <small>{h.phone}</small>
                  </>
                ),
              ],
              ["Hub", (h) => h.hub?.name],
              [
                "Working status",
                (h) => <span className={h.dutyStatus === "ONLINE" ? css.dot : css.muted}>{dutyText(h)}</span>,
              ],
              ["Skills", (h) => h.serviceIds.length + " services"],
              ["Open today", (h) => h.todayJobs],
              ["All bookings", (h) => h.totalBookings],
            ]}
          />
        ) : (
          <Grid
            rows={clients.data?.customers ?? []}
            loading={clients.isPending}
            error={clients.error}
            retry={clients.refetch}
            page={page}
            total={clients.data?.total ?? 0}
            change={change}
            cols={[
              [
                "Customer",
                (c) => (
                  <>
                    {pick(c.id, c.name)}
                    <small>{c.phone}</small>
                  </>
                ),
              ],
              ["City", (c) => c.addresses[0]?.city.name],
              ["Bookings", (c) => c._count.bookings],
              ["Joined", (c) => dayLabel(c.createdAt)],
              [
                "Account",
                (c) => (
                  <span className={c.isActive ? css.dot : css.muted}>
                    {c.isActive ? "Active" : "Inactive"}
                  </span>
                ),
              ],
              [
                "Next visit",
                (c) =>
                  c.isActive && can("bookings.create") ? (
                    <Link href={"/bookings?customerId=" + c.id}>Book service</Link>
                  ) : (
                    "—"
                  ),
              ],
            ]}
          />
        )}
      </div>
      {creating && (
        <Panel title={add} close={() => create(false)}>
          <ProfileForm
            hero={hero}
            saved={(id) => {
              reset();
              create(false);
              open(id);
            }}
          />
        </Panel>
      )}
      {!!id && !creating && <Profile key={id} hero={hero} id={id} close={() => open(0)} />}
    </div>
  );
}

function ProfileForm({
  hero,
  person,
  saved,
}: {
  hero: boolean;
  person?: LocalHero | LocalCustomer;
  saved: (id: number) => void;
}) {
  const hubs = useHubs();
  const catalog = useCatalog();
  const save = useSave<{ id: number }>((result) => saved(result.id));
  const c = person as LocalCustomer | undefined;
  const h = person as LocalHero | undefined;
  return (
    <form
      className={css.form}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const common = {
          name: String(data.get("name")),
          phone: String(data.get("phone")),
          version: person?.version,
          hubId: person?.hubId ?? Number(data.get("hub")),
        };
        if (hero) {
          const payload = { ...common, serviceIds: data.getAll("skill").map(Number) };
          save.mutate(() => (person ? heroes.updateHero(person.id, payload) : heroes.createHero(payload)));
        } else {
          const payload = {
            ...common,
            address: String(data.get("address")),
            notes: String(data.get("notes")),
            email: String(data.get("email")),
          };
          save.mutate(() =>
            person ? customers.updateCustomer(person.id, payload) : customers.createCustomer(payload),
          );
        }
      }}
    >
      <p className={css.muted}>
        Use fictional details only. A phone number beginning with 000 stays non-dialable.
      </p>
      <label>
        Full name
        <input name="name" required maxLength={100} defaultValue={person?.name} />
      </label>
      <label>
        Phone
        <input
          type="tel"
          name="phone"
          required
          placeholder="0001234567"
          maxLength={10}
          defaultValue={person?.phone}
        />
      </label>
      {!person && (
        <label>
          Hub
          <select name="hub" required defaultValue="">
            <option value="">Select a hub</option>
            {hubs.data?.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {hero ? (
        <>
          <h3>Service skills</h3>
          <div className={css.checks}>
            {catalog.data?.map((s) => (
              <label key={s.id} className={css.check}>
                <input
                  name="skill"
                  type="checkbox"
                  value={s.id}
                  defaultChecked={h?.serviceIds.includes(s.id)}
                />
                {s.name}
              </label>
            ))}
          </div>
        </>
      ) : (
        <>
          <label>
            Email
            <input type="email" name="email" defaultValue={c?.email} />
          </label>
          <label>
            Address
            <input name="address" required defaultValue={c?.addresses[0]?.addressLine1} />
          </label>
          <label>
            Notes
            <textarea name="notes" defaultValue={c?.notes} />
          </label>
        </>
      )}
      <ErrorText error={save.error ?? hubs.error ?? catalog.error} />
      <button className={css.primary} disabled={save.isPending}>
        {person ? "Save changes" : hero ? "Create Hero" : "Create customer"}
      </button>
    </form>
  );
}

function Allocate({ hero, done }: { hero: LocalHero; done: () => void }) {
  const [search, setSearch] = useState("");
  const [bookingId, pick] = useState(0);
  const choices = useQuery({
    queryKey: ["bookings", "available", hero.id, search],
    queryFn: () =>
      listBookings({
        eligibleHeroId: hero.id,
        search,
        status: "PENDING_ASSIGNMENT,ON_HOLD,ASSIGNED",
        limit: 100,
      }),
  });
  const save = useSave<unknown>(done);
  const selected = choices.data?.bookings.find((b) => b.id === bookingId);
  return (
    <div className={css.form}>
      <p>Choose a booking that matches {hero.name}’s hub, skills and availability.</p>
      <Search
        placeholder="Search eligible bookings"
        value={search}
        onChange={(v) => {
          setSearch(v);
          pick(0);
        }}
      />
      {choices.isPending ? (
        <Spin />
      ) : choices.data?.total === 0 ? (
        <p>No matching bookings available.</p>
      ) : (
        <label>
          Eligible booking
          <select value={bookingId} onChange={(e) => pick(Number(e.target.value))}>
            <option value={0}>Choose a booking</option>
            {choices.data?.bookings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.bookingNo} · {b.customerName} · {b.items?.[0]?.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {selected && (
        <p>
          {dayLabel(selected.scheduledDate)} at {selected.scheduledFromTime} IST ·{" "}
          {selected.assignedHero?.name ?? "Unassigned"}
        </p>
      )}
      <ErrorText error={choices.error ?? save.error} />
      <button
        className={css.primary}
        disabled={!selected || save.isPending}
        onClick={() =>
          selected && save.mutate(() => assignHeroToBooking(selected.id, hero.id, true, selected.version))
        }
      >
        {selected?.assignedHero ? "Reassign to " : "Assign to "}
        {hero.name}
      </button>
    </div>
  );
}

function Profile({ hero, id, close }: { hero: boolean; id: number; close: () => void }) {
  const { can, isSuperAdmin } = useAccess();
  const [allocating, allocate] = useState(false);
  const [edit, setEdit] = useState<LocalCustomer | LocalHero>();
  const [page, change] = useState(1);
  const client = useQuery({
    queryKey: ["customers", id],
    queryFn: () => customers.getCustomer(id),
    enabled: !hero,
  });
  const visits = useQuery({
    queryKey: ["bookings", "customer", id, page],
    queryFn: () => listBookings({ customerId: id, page, limit: 15 }),
    enabled: !hero,
  });
  const profile = useQuery({ queryKey: ["heroes", id], queryFn: () => getHero(id), enabled: hero });
  const work = useQuery({
    queryKey: ["heroes", id, "work"],
    queryFn: () => heroes.getHeroWork(id),
    enabled: hero,
  });
  const catalog = useCatalog();
  const toggle = useSave<unknown>(() => {});
  const h = profile.data;
  const c = client.data as LocalCustomer | undefined;
  const person = h ?? c;
  const stats = work.data?.stats;
  const action = can(hero ? "heroes.edit" : "customers.edit");
  if (allocating && h && isSuperAdmin)
    return (
      <Panel title="Assign booking" close={() => allocate(false)}>
        <Allocate hero={h} done={() => allocate(false)} />
      </Panel>
    );
  if (edit)
    return (
      <Panel title="Edit profile" close={() => setEdit(undefined)}>
        <ProfileForm hero={hero} person={edit} saved={() => setEdit(undefined)} />
      </Panel>
    );
  return (
    <Panel title={hero ? "Hero profile" : "Customer profile"} close={close}>
      {!hero && (
        <>
          <Passes customerId={id} />
          <FollowUps id={id} />
        </>
      )}
      <ErrorText
        error={client.error ?? profile.error ?? visits.error ?? work.error ?? toggle.error ?? catalog.error}
      />
      {!person && !client.error && !profile.error && <Spin />}
      {person && (
        <>
          <div className={css.line}>
            <div>
              <h2>{person.name}</h2>
              <small>
                {person.phone} · Joined {dayLabel(person.createdAt)}
              </small>
            </div>
            <span className={css.dot}>{h ? dutyText(h) : person.isActive ? "Active" : "Inactive"}</span>
          </div>
          {c && (
            <section className={css.section}>
              <strong>{c.addresses[0].addressLine1}</strong>
              <p>{c.email}</p>
              <p>{c.notes}</p>
            </section>
          )}
          {h && (
            <section className={css.section}>
              <strong>{h.hub?.name}</strong>
              <small>
                {catalog.data
                  ?.filter((s) => h.serviceIds.includes(s.id))
                  .map((s) => s.name)
                  .join(" · ")}
              </small>
            </section>
          )}
          <div className={css.actions}>
            {c && c.isActive && can("bookings.create") && (
              <Link className={css.action} href={"/bookings?customerId=" + id}>
                Book service
              </Link>
            )}
            {h?.isActive && isSuperAdmin && <button onClick={() => allocate(true)}>Assign booking</button>}
            {action && (
              <>
                {h && h.isActive && (
                  <button
                    className={css.primary}
                    disabled={toggle.isPending}
                    onClick={() => toggle.mutate(() => duty(id, h.dutyStatus !== "ONLINE", h.version))}
                  >
                    {h.dutyStatus === "ONLINE" ? "Go off duty" : "Go on duty"}
                  </button>
                )}
                <button onClick={() => setEdit(person)}>Edit profile</button>
                <button
                  disabled={toggle.isPending}
                  onClick={() =>
                    toggle.mutate(async () =>
                      hero
                        ? heroes.toggleHero({ id, version: person.version })
                        : customers.toggleCustomer(id, person.version),
                    )
                  }
                >
                  {person.isActive ? "Deactivate" : "Activate"}
                </button>
              </>
            )}
          </div>
          {stats && (
            <Metrics
              values={[
                ["Completed", stats.completed],
                ["Active", stats.active],
                ["Cancelled", stats.cancelled],
                ["Work share", rupees(stats.completedRevenue)],
              ]}
            />
          )}
          <h3>
            {hero ? "Assigned work" : "Booking history"} · {stats?.totalBookings ?? c?._count.bookings}
          </h3>
          {!hero && visits.isPending && <Spin />}
          {hero && work.isPending && <Spin />}
          <div className={css.section}>
            {c &&
              visits.data?.bookings.map((b) => (
                <div className={css.line} key={b.id}>
                  <div>
                    <Link href={"/bookings?id=" + b.id}>{b.bookingNo}</Link> · {b.items?.[0]?.name}
                    <small>
                      {dayLabel(b.scheduledDate)} · {STATUS_LABEL[b.status]}
                    </small>
                  </div>
                  <strong>{rupees(b.payableTotal)}</strong>
                </div>
              ))}
            {h &&
              work.data?.bookings.map((b) => (
                <div className={css.line} key={b.id}>
                  <div>
                    <Link href={"/bookings?id=" + b.id}>{b.bookingNo}</Link> · {b.customerName}
                    <small>
                      {dayLabel(b.scheduledDate)} · {b.role === "PRIMARY" ? "Lead" : "Assistant"}
                    </small>
                  </div>
                  <span>{STATUS_LABEL[b.status as BookingStatus]}</span>
                </div>
              ))}
            {(visits.data?.total === 0 || stats?.totalBookings === 0) && <p>No bookings yet.</p>}
            {visits.data && visits.data.totalPages > 1 && (
              <div className={css.actions}>
                <button disabled={page === 1} onClick={() => change(page - 1)}>
                  Previous
                </button>
                <button disabled={page >= visits.data.totalPages} onClick={() => change(page + 1)}>
                  Next
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </Panel>
  );
}
