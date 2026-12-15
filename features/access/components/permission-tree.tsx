"use client";

import { useMemo, useState, type Key, type ReactNode } from "react";
import { Button, Empty, Input, Segmented, Tag, Tooltip, Tree, type TreeDataNode } from "antd";
import { LockOutlined, SearchOutlined, StopOutlined } from "@ant-design/icons";
import type { AccessNode, AccessNodeKind } from "../services/access-service";

/**
 * The access catalogue as a checkable tree: sidebar group → screen → tab →
 * tab inside a tab → action. Ticking a screen ticks everything under it.
 *
 * A screen whose only children are actions (Employees, say) needs its own
 * "open" right apart from those actions, so it gets an extra first leaf —
 * "Open this screen" — standing for the screen itself.
 */

const OPEN_SUFFIX = "::open";

type KindFilter = "all" | "view" | "action" | "widget";

interface CatalogModel {
  byKey: Map<string, AccessNode>;
  children: Map<string, AccessNode[]>;
  roots: AccessNode[];
  /** Grantable keys that also have children: a folder with an "Open" leaf. */
  folderGrants: Set<string>;
  /** Every leaf key under a node, for the "3/12" counts. */
  leavesUnder: Map<string, string[]>;
  allLeaves: string[];
}

export function buildCatalogModel(catalog: AccessNode[]): CatalogModel {
  const byKey = new Map(catalog.map((node) => [node.key, node]));
  const children = new Map<string, AccessNode[]>();
  for (const node of catalog) {
    if (!node.parentKey) continue;
    const list = children.get(node.parentKey) ?? [];
    list.push(node);
    children.set(node.parentKey, list);
  }
  const folderGrants = new Set(catalog.filter((node) => node.grantable && (children.get(node.key)?.length ?? 0) > 0).map((node) => node.key));
  const leavesUnder = new Map<string, string[]>();
  const collect = (node: AccessNode): string[] => {
    const kids = children.get(node.key) ?? [];
    const own = kids.length === 0 ? (node.grantable ? [node.key] : []) : folderGrants.has(node.key) ? [node.key + OPEN_SUFFIX] : [];
    const all = [...own, ...kids.flatMap(collect)];
    leavesUnder.set(node.key, all);
    return all;
  };
  const roots = catalog.filter((node) => !node.parentKey);
  const allLeaves = roots.flatMap(collect);
  return { byKey, children, roots, folderGrants, leavesUnder, allLeaves };
}

function grantOf(leafKey: string): string {
  return leafKey.endsWith(OPEN_SUFFIX) ? leafKey.slice(0, -OPEN_SUFFIX.length) : leafKey;
}

function kindMatches(kind: AccessNodeKind, filter: KindFilter): boolean {
  if (filter === "all") return true;
  if (filter === "view") return kind === "page" || kind === "tab";
  return kind === filter;
}

const KIND_LABEL: Record<AccessNodeKind, string> = {
  module: "Section",
  page: "Screen",
  tab: "Tab",
  action: "Action",
  widget: "Home block",
};

/** Whether a set of grants opens a key, the same rule the server applies. */
export function isKeyOpen(model: CatalogModel, granted: ReadonlySet<string>, key: string): boolean {
  if (granted.has(key)) return true;
  const node = model.byKey.get(key);
  if (!node || node.kind === "action") return false;
  return (model.leavesUnder.get(key) ?? []).some((leaf) => {
    const grant = grantOf(leaf);
    return grant !== key && model.byKey.get(grant)?.kind !== "action" && granted.has(grant);
  });
}

/** "Opens 12 screens · 30 tabs · 9 actions · 4 Home blocks". */
export function summarizeGrants(model: CatalogModel, keys: Iterable<string>) {
  const granted = new Set(keys);
  let screens = 0;
  let tabs = 0;
  let actions = 0;
  let widgets = 0;
  for (const node of model.byKey.values()) {
    if (node.kind === "page" && node.key !== "/" && isKeyOpen(model, granted, node.key)) screens += 1;
    if (!granted.has(node.key)) continue;
    if (node.kind === "tab") tabs += 1;
    if (node.kind === "action") actions += 1;
    if (node.kind === "widget") widgets += 1;
  }
  return { screens, tabs, actions, widgets };
}

interface PermissionTreeProps {
  catalog: AccessNode[];
  /** The granted keys. */
  value: readonly string[];
  /** Omit for a read-only tree. */
  onChange?: (next: string[]) => void;
  /** What the person's role gives them: leaves that differ are marked Added / Removed. */
  baseline?: ReadonlySet<string>;
  /** Keys the signed-in admin does not hold, and so cannot give or take away. */
  lockedKeys?: ReadonlySet<string>;
  height?: number;
}

export function PermissionTree({ catalog, value, onChange, baseline, lockedKeys, height = 520 }: PermissionTreeProps) {
  const model = useMemo(() => buildCatalogModel(catalog), [catalog]);
  const granted = useMemo(() => new Set(value), [value]);
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<KindFilter>("all");
  const [expanded, setExpanded] = useState<Key[]>(() => model.roots.map((root) => root.key));
  const readOnly = !onChange;
  const query = search.trim().toLowerCase();

  const { treeData, visibleLeaves, searchExpanded } = useMemo(() => {
    const visible = new Set<string>();
    const opened: string[] = [];
    const textMatch = (node: AccessNode) =>
      !query ||
      node.label.toLowerCase().includes(query) ||
      (node.description ?? "").toLowerCase().includes(query) ||
      node.key.toLowerCase().includes(query);

    const leafNode = (leafKey: string, label: string, node: AccessNode, isOpenLeaf: boolean): TreeDataNode => {
      const grant = grantOf(leafKey);
      const locked = lockedKeys?.has(grant) ?? false;
      const isGranted = granted.has(grant);
      const marker = baseline
        ? isGranted && !baseline.has(grant)
          ? "added"
          : !isGranted && baseline.has(grant)
            ? "removed"
            : null
        : null;
      return {
        key: leafKey,
        isLeaf: true,
        disableCheckbox: readOnly || locked,
        title: (
          <NodeTitle
            label={label}
            kind={isOpenLeaf ? null : node.kind}
            description={isOpenLeaf ? undefined : node.description}
            sensitive={!isOpenLeaf && node.sensitive}
            marker={marker}
            locked={locked && !readOnly}
          />
        ),
      };
    };

    const build = (node: AccessNode, ancestorMatched: boolean): TreeDataNode | null => {
      const kids = model.children.get(node.key) ?? [];
      const matched = ancestorMatched || textMatch(node);
      if (kids.length === 0) {
        if (!node.grantable || !matched || !kindMatches(node.kind, kind)) return null;
        visible.add(node.key);
        return leafNode(node.key, node.label, node, false);
      }
      const childNodes: TreeDataNode[] = [];
      if (model.folderGrants.has(node.key) && matched && kindMatches(node.kind, kind)) {
        const openKey = node.key + OPEN_SUFFIX;
        visible.add(openKey);
        childNodes.push(leafNode(openKey, node.kind === "tab" ? "Open this tab" : "Open this screen", node, true));
      }
      for (const kid of kids) {
        const built = build(kid, matched);
        if (built) childNodes.push(built);
      }
      if (childNodes.length === 0) return null;
      if (query) opened.push(node.key);
      const leaves = model.leavesUnder.get(node.key) ?? [];
      return {
        key: node.key,
        children: childNodes,
        title: (
          <NodeTitle
            label={node.label}
            kind={node.kind}
            description={node.kind === "module" ? undefined : node.description}
            sensitive={node.sensitive}
            count={{ granted: leaves.filter((leaf) => granted.has(grantOf(leaf))).length, total: leaves.length }}
            container
          />
        ),
      };
    };

    const data = model.roots.map((root) => build(root, false)).filter((node): node is TreeDataNode => node != null);
    return { treeData: data, visibleLeaves: visible, searchExpanded: opened };
  }, [baseline, granted, kind, lockedKeys, model, query, readOnly]);

  const checkedKeys = useMemo(
    () => [...visibleLeaves].filter((leaf) => granted.has(grantOf(leaf))),
    [granted, visibleLeaves],
  );

  const writeLeaves = (checkedLeaves: Set<string>) => {
    if (!onChange) return;
    const next = new Set(granted);
    for (const leaf of visibleLeaves) {
      const grant = grantOf(leaf);
      if (lockedKeys?.has(grant)) continue;
      if (checkedLeaves.has(leaf)) next.add(grant);
      else next.delete(grant);
    }
    onChange([...next]);
  };

  const handleCheck = (checked: Key[] | { checked: Key[]; halfChecked: Key[] }) => {
    const keys = Array.isArray(checked) ? checked : checked.checked;
    writeLeaves(new Set(keys.map(String)));
  };

  const grantedLeaves = model.allLeaves.filter((leaf) => granted.has(grantOf(leaf))).length;
  const shownLeaves = [...visibleLeaves];

  return (
    <div className="access-tree">
      <div className="access-tree-toolbar">
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="Search screens, tabs and actions"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="access-tree-search"
        />
        <Segmented<KindFilter>
          value={kind}
          onChange={setKind}
          options={[
            { label: "Everything", value: "all" },
            { label: "Screens & tabs", value: "view" },
            { label: "Actions", value: "action" },
            { label: "Home", value: "widget" },
          ]}
        />
      </div>
      <div className="access-tree-subbar">
        <span className="access-muted">
          {grantedLeaves} of {model.allLeaves.length} granted
          {query || kind !== "all" ? ` · ${shownLeaves.length} shown` : ""}
        </span>
        <span className="access-tree-actions">
          <Button size="small" type="text" onClick={() => setExpanded(treeData.flatMap(function keys(node): Key[] {
            return node.children ? [node.key, ...node.children.flatMap(keys)] : [];
          }))}>
            Expand all
          </Button>
          <Button size="small" type="text" onClick={() => setExpanded([])}>Collapse</Button>
          {!readOnly ? (
            <>
              <Button size="small" onClick={() => writeLeaves(new Set(shownLeaves))}>Select shown</Button>
              <Button size="small" onClick={() => writeLeaves(new Set())}>Clear shown</Button>
            </>
          ) : null}
        </span>
      </div>
      {treeData.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nothing matches" />
      ) : (
        <Tree
          className="access-tree-body"
          checkable
          selectable={false}
          blockNode
          height={height}
          treeData={treeData}
          checkedKeys={checkedKeys}
          onCheck={handleCheck}
          expandedKeys={query ? [...new Set([...expanded, ...searchExpanded])] : expanded}
          onExpand={(keys) => setExpanded(keys)}
        />
      )}
    </div>
  );
}

function NodeTitle({
  label,
  kind,
  description,
  sensitive,
  marker,
  locked,
  count,
  container,
}: {
  label: string;
  kind: AccessNodeKind | null;
  description?: string;
  sensitive?: boolean;
  marker?: "added" | "removed" | null;
  locked?: boolean;
  count?: { granted: number; total: number };
  container?: boolean;
}): ReactNode {
  return (
    <span className={`access-node${kind === "module" ? " is-module" : ""}`}>
      <span className="access-node-main">
        <span className={container ? "access-node-label is-container" : "access-node-label"}>{label}</span>
        {kind && kind !== "module" ? <span className={`access-kind access-kind-${kind}`}>{KIND_LABEL[kind]}</span> : null}
        {sensitive ? (
          <Tooltip title="Sensitive: money, personal data, or can't be undone">
            <LockOutlined className="access-node-sensitive" />
          </Tooltip>
        ) : null}
        {marker === "added" ? <Tag color="success" className="access-diff">Added for them</Tag> : null}
        {marker === "removed" ? <Tag color="error" className="access-diff">Removed for them</Tag> : null}
        {locked ? (
          <Tooltip title="You can only give or take away access you hold yourself">
            <StopOutlined className="access-node-locked" />
          </Tooltip>
        ) : null}
        {count ? (
          <span className={count.granted === 0 ? "access-count" : count.granted === count.total ? "access-count is-full" : "access-count is-part"}>
            {count.granted}/{count.total}
          </span>
        ) : null}
      </span>
      {description ? <span className="access-node-desc">{description}</span> : null}
    </span>
  );
}
