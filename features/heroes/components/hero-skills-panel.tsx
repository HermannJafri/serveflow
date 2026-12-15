"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Empty, Input, Skeleton, Tag, Tooltip, Typography } from "antd";
import { CheckOutlined, SearchOutlined } from "@ant-design/icons";
import type { HeroSkill, ServiceOption } from "../types";
import { getHeroSkills, listServicesForHeroWork, setHeroSkills } from "../services/heroes-service";

const { Text } = Typography;

const ALL = "__all__";
const SELECTED = "__selected__";
const UNGROUPED = "Other services";

/**
 * Services grouped the way the catalogue presents them — by service group, the
 * section the customer app shows them under — not by the internal category,
 * which most services were never given.
 */
function groupServices(services: ServiceOption[]) {
  const map = new Map<string, ServiceOption[]>();
  for (const service of services) {
    const key = service.serviceGroup?.name ?? UNGROUPED;
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(service);
  }
  return [...map.entries()]
    .map(([name, items]) => ({ name, services: [...items].sort((a, b) => a.name.localeCompare(b.name)) }))
    .sort((a, b) => (a.name === UNGROUPED ? 1 : b.name === UNGROUPED ? -1 : a.name.localeCompare(b.name)));
}

/**
 * What a hero can be sent to do. Pick services one at a time or a whole group
 * at once; nothing is saved until Save, and the bar at the bottom says what
 * will change.
 */
export function HeroSkillsPanel({ heroId }: { heroId: number }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const { data: skills = [], isLoading: loadingSkills } = useQuery({ queryKey: ["hero-skills", heroId], queryFn: () => getHeroSkills(heroId) });
  const { data: services = [], isLoading: loadingServices } = useQuery({ queryKey: ["skill-services"], queryFn: listServicesForHeroWork });

  const current = useMemo(() => (skills as HeroSkill[]).map((skill) => skill.serviceId), [skills]);
  const [draft, setDraft] = useState<number[] | null>(null);
  const [group, setGroup] = useState<string>(ALL);
  const [search, setSearch] = useState("");
  const chosen = draft ?? current;
  const chosenSet = useMemo(() => new Set(chosen), [chosen]);

  // Services off sale are offered too. They used to be hidden on the idea that
  // a retired service cannot be booked — but package visits are booked against
  // the plan the customer bought, sold or not, and automatic assignment then
  // found no hero "trained" on it, with no way to add the skill from here.
  const bookable = services as ServiceOption[];
  const groups = useMemo(() => groupServices(bookable), [bookable]);

  const save = useMutation({
    mutationFn: (ids: number[]) => setHeroSkills(heroId, ids),
    onSuccess: () => {
      void message.success("Skills saved");
      setDraft(null);
      void qc.invalidateQueries({ queryKey: ["hero-skills", heroId] });
      void qc.invalidateQueries({ queryKey: ["hero-profile-status", heroId] });
    },
    onError: () => void message.error("Could not save skills"),
  });

  if (loadingSkills || loadingServices) return <Skeleton active paragraph={{ rows: 8 }} />;

  const query = search.trim().toLowerCase();
  const inView = (() => {
    let list: ServiceOption[];
    if (group === SELECTED) list = bookable.filter((service) => chosenSet.has(service.id));
    else if (group === ALL) list = bookable;
    else list = groups.find((g) => g.name === group)?.services ?? [];
    return query ? list.filter((service) => service.name.toLowerCase().includes(query)) : list;
  })();
  const inViewIds = inView.map((service) => service.id);
  const allInViewChosen = inViewIds.length > 0 && inViewIds.every((id) => chosenSet.has(id));

  const toggle = (ids: number[], on: boolean) => {
    const next = new Set(chosen);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    setDraft([...next]);
  };

  const added = chosen.filter((id) => !current.includes(id)).length;
  const removed = current.filter((id) => !chosenSet.has(id)).length;
  const dirty = added > 0 || removed > 0;
  const groupOfId = new Map(bookable.map((service) => [service.id, service.serviceGroup?.name ?? UNGROUPED]));

  const navItem = (key: string, label: string, count: number, total?: number) => (
    <button
      key={key}
      type="button"
      className={`hx-skill-group${group === key ? " hx-skill-group--on" : ""}`}
      onClick={() => setGroup(key)}
    >
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
      <span className={`hx-skill-count${total != null && total > 0 && count === total ? " hx-skill-count--full" : ""}`}>
        {total != null ? `${count}/${total}` : count}
      </span>
    </button>
  );

  return (
    <div>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 14 }}>
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="Search services"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ maxWidth: 320 }}
        />
        <Text type="secondary" style={{ fontSize: 12.5 }}>
          <Text strong>{chosen.length}</Text> of {bookable.length} services
        </Text>
      </div>

      <div className="hx-skills">
        <nav className="hx-skill-groups">
          {navItem(ALL, "All services", chosen.filter((id) => groupOfId.has(id)).length, bookable.length)}
          {navItem(SELECTED, "Selected", chosen.length)}
          <div style={{ height: 1, background: "var(--jf-border-subtle)", margin: "6px 4px" }} />
          {groups.map((g) => navItem(g.name, g.name, g.services.filter((service) => chosenSet.has(service.id)).length, g.services.length))}
        </nav>

        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <Text strong>
              {group === ALL ? "All services" : group === SELECTED ? "Selected services" : group}
              <Text type="secondary" style={{ fontWeight: 400 }}> · {inView.length}</Text>
            </Text>
            {inView.length > 0 && group !== SELECTED ? (
              <Button size="small" onClick={() => toggle(inViewIds, !allInViewChosen)}>
                {allInViewChosen ? "Clear these" : "Select these"}
              </Button>
            ) : null}
          </div>

          {inView.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={query ? `No service matches "${search}"` : group === SELECTED ? "No skills selected yet" : "No services here"}
            />
          ) : (
            <div className="hx-skill-list">
              {inView.map((service) => {
                const on = chosenSet.has(service.id);
                return (
                  <button
                    key={service.id}
                    type="button"
                    className={`hx-skill${on ? " hx-skill--on" : ""}`}
                    onClick={() => toggle([service.id], !on)}
                    aria-pressed={on}
                  >
                    <span className="hx-skill-check"><CheckOutlined /></span>
                    <span className="hx-skill-name">{service.name}</span>
                    {service.isActive === false ? (
                      <Tooltip title="No longer sold, but customers who already bought it still get visits for it.">
                        <Tag style={{ margin: 0 }}>Not on sale</Tag>
                      </Tooltip>
                    ) : null}
                    {(service.workerCount ?? 1) > 1 ? <Tag color="blue" style={{ margin: 0 }}>{service.workerCount} people</Tag> : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {dirty ? (
        <div className="hx-savebar">
          <Text>
            Unsaved changes:
            {added > 0 ? <Text strong style={{ color: "var(--jf-success)" }}> +{added} added</Text> : null}
            {removed > 0 ? <Text strong style={{ color: "var(--jf-danger)" }}> −{removed} removed</Text> : null}
          </Text>
          <div style={{ display: "flex", gap: 8 }}>
            <Button onClick={() => setDraft(null)}>Discard</Button>
            <Button type="primary" loading={save.isPending} onClick={() => save.mutate(chosen)}>Save skills</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
