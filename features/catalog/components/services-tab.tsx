"use client";

import { PRODUCT_NAME } from "@/constants/product";
import {
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Image from "next/image";
import dayjs from "dayjs";
import { DataTable } from "@/components/shared/data-table";
import {
  App,
  Button,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Switch,
  Tag,
  Tooltip,
  Typography,
  type TableProps,
} from "antd";
import {
  AppstoreOutlined,
  CalculatorOutlined,
  DeleteOutlined,
  EditOutlined,
  FileImageOutlined,
  PercentageOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { toSlug } from "@/lib/utils/slug";
import { ImageUploadField } from "@/components/media/image-upload-field";
import { ServiceZonesEditor } from "./service-zones-editor";
import type {
  Service,
  ServiceDetailContent,
  ServiceFormValues,
  ServiceVariant,
  ServiceVariantFormValues,
} from "../types";
import {
  createService,
  createVariant,
  deleteService,
  deleteVariant,
  listCategories,
  listGroups,
  listServices,
  listVariants,
  toggleService,
  toggleVariant,
  updateService,
  updateVariant,
  uploadCatalogImage,
} from "../services/catalog-service";

const { Text, Paragraph } = Typography;

type ServiceTaxMode = "NONE" | "PERCENTAGE" | "FIXED";

const SERVICES_CSS = `
.svc-toolbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 10px; }
.svc-toolbar-left { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.svc-subbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px;
  margin-bottom: 12px; padding: 8px 12px; border-radius: 10px; border: 1px solid var(--jf-border);
  background: color-mix(in srgb, var(--jf-primary) 3%, transparent); }
.svc-cell { display: flex; gap: 12px; align-items: flex-start; min-width: 300px; }
.svc-thumb { flex: none; width: 44px; height: 44px; border-radius: 10px; overflow: hidden; display: grid; place-items: center;
  background: color-mix(in srgb, var(--jf-primary) 10%, transparent); color: var(--jf-primary); font-size: 18px; }
.svc-thumb img { width: 100%; height: 100%; object-fit: cover; }
.svc-meta { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.svc-name { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.svc-sub { display: flex; flex-wrap: wrap; gap: 2px 10px; font-size: 12px; color: var(--jf-text-secondary); }
.svc-sub span + span::before { content: "·"; margin-right: 10px; opacity: .6; }
.svc-missing { color: var(--jf-warning); }
.svc-desc { font-size: 12px; max-width: 460px; }
.svc-mini-tag { margin-inline-end: 0; font-size: 11px; line-height: 18px; padding: 0 6px; }
.svc-price { display: flex; flex-direction: column; line-height: 1.3; }
.svc-row-off td { opacity: .62; }
.svc-form { display: block; }
.svc-section { border: 1px solid var(--jf-border); border-radius: 12px; padding: 14px 16px 4px; margin-bottom: 14px; }
.svc-section > header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; margin-bottom: 12px; }
.svc-section > header .ant-typography-secondary { font-size: 12px; }
.svc-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 16px; }
.svc-grid-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.svc-grid-media { grid-template-columns: 220px minmax(0, 1fr); }
.svc-zone-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr); gap: 16px; padding-bottom: 8px; }
.svc-zone-fields { display: flex; flex-direction: column; gap: 10px; }
.svc-circle-list { display: flex; flex-direction: column; gap: 4px; margin-top: 4px; }
.svc-circle { display: flex; align-items: center; gap: 8px; padding: 5px 8px; border-radius: 8px; border: 1px solid var(--jf-border); cursor: pointer; }
.svc-circle.is-on { border-color: #803ba3; background: color-mix(in srgb, #803ba3 10%, transparent); }
.svc-circle-no { flex: none; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; font-size: 11px; font-weight: 700; background: #803ba3; color: #fff; }
@media (max-width: 760px) {
  .svc-grid, .svc-grid-3, .svc-grid-media, .svc-zone-grid { grid-template-columns: minmax(0, 1fr); }
}
`;

const EXCLUDED_BULLETS = [
  "Glass/paint stain/sticker removal",
  "Cleaning of terrace & inaccessible areas",
  "Wet wiping of walls & ceiling",
] as const;

const TOP_CLEANER_LABELS = [
  "Trained for 100+ hours",
  "Average 4.8+ ratings",
  "Served 100K+ homes",
  `Verified by ${PRODUCT_NAME}`,
] as const;

type DetailArrayKey =
  | "includedLabels"
  | "excludedBullets"
  | "beforeAfterLabels"
  | "requirementLabels"
  | "equipmentLabels"
  | "topCleanersLabels"
  | "includedImageUrls"
  | "beforeAfterImageUrls"
  | "requirementImageUrls"
  | "equipmentImageUrls";

function emptyDetailContent(): ServiceDetailContent {
  return {
    includedTitle: "What is included",
    includedSubtitle: "Deep cleaning of all major areas you select",
    includedLabels: [],
    excludedTitle: "What is excluded?",
    excludedBullets: [...EXCLUDED_BULLETS],
    beforeAfterTitle: "See the difference yourself",
    beforeAfterLabels: [],
    requirementTitle: "What we will need from you",
    requirementLabels: [],
    equipmentTitle: "Equipment Used",
    equipmentSubtitle: "Professional tools used during the service",
    equipmentLabels: [],
    topCleanersTitle: "Top cleaners",
    topCleanersLabels: [...TOP_CLEANER_LABELS],
    includedImageUrls: [],
    beforeAfterImageUrls: [],
    requirementImageUrls: [],
    equipmentImageUrls: [],
    topCleanerImageUrl: "",
  };
}

function normalizeDetailContent(
  value?: ServiceDetailContent | null,
): ServiceDetailContent {
  const next = emptyDetailContent();
  const included = compactImagePair(
    value?.includedLabels,
    value?.includedImageUrls,
  );
  const beforeAfter = compactImagePair(
    value?.beforeAfterLabels,
    value?.beforeAfterImageUrls,
  );
  const requirement = compactImagePair(
    value?.requirementLabels,
    value?.requirementImageUrls,
  );
  const equipment = compactImagePair(
    value?.equipmentLabels,
    value?.equipmentImageUrls,
  );
  return {
    includedTitle: value?.includedTitle ?? next.includedTitle,
    includedSubtitle: value?.includedSubtitle ?? next.includedSubtitle,
    includedLabels: included.labels,
    excludedTitle: value?.excludedTitle ?? next.excludedTitle,
    // Unlike the fixed slot counts these sections used to have, the customer
    // app renders every item present (no fixed slot count) — so none of
    // these clamp to a fixed length anymore.
    excludedBullets:
      value?.excludedBullets && value.excludedBullets.length > 0
        ? value.excludedBullets.map((bullet) => bullet ?? "")
        : [...next.excludedBullets!],
    beforeAfterTitle: value?.beforeAfterTitle ?? next.beforeAfterTitle,
    beforeAfterLabels: beforeAfter.labels,
    requirementTitle: value?.requirementTitle ?? next.requirementTitle,
    requirementLabels: requirement.labels,
    equipmentTitle: value?.equipmentTitle ?? next.equipmentTitle,
    equipmentSubtitle: value?.equipmentSubtitle ?? next.equipmentSubtitle,
    equipmentLabels: equipment.labels,
    topCleanersTitle: value?.topCleanersTitle ?? next.topCleanersTitle,
    topCleanersLabels: fillDetailArray(
      next.topCleanersLabels!,
      value?.topCleanersLabels,
    ),
    includedImageUrls: included.images,
    beforeAfterImageUrls: beforeAfter.images,
    requirementImageUrls: requirement.images,
    equipmentImageUrls: equipment.images,
    topCleanerImageUrl: value?.topCleanerImageUrl ?? "",
  };
}

function fillDetailArray(
  target: string[],
  source?: (string | null | undefined)[],
) {
  return target.map((_, index) => source?.[index] ?? "");
}

// Keep label/image pairs aligned and drop legacy empty slots. New slots are
// created explicitly from the Add Slot control.
function compactImagePair(
  labels: (string | null | undefined)[] | undefined,
  images: (string | null | undefined)[] | undefined,
): { labels: string[]; images: string[] } {
  const length = Math.max(labels?.length ?? 0, images?.length ?? 0);
  const pairs = Array.from({ length }, (_, index) => ({
    label: labels?.[index]?.trim() ?? "",
    image: images?.[index]?.trim() ?? "",
  })).filter((pair) => pair.image.length > 0);
  return {
    labels: pairs.map((pair) => pair.label),
    images: pairs.map((pair) => pair.image),
  };
}

function updateArrayAt(
  values: string[] | undefined,
  index: number,
  nextValue: string,
) {
  const next = [...(values ?? [])];
  next[index] = nextValue;
  return next;
}

function cleanDetailContent(value: ServiceDetailContent): ServiceDetailContent {
  const cleanList = (items?: (string | null | undefined)[]) =>
    (items ?? []).map((item) => item?.trim() ?? "");
  const cleanText = (item?: string | null) => item?.trim() ?? "";
  const cleanPair = (
    labels?: (string | null | undefined)[],
    images?: (string | null | undefined)[],
    fallbackLabel = "Detail",
  ) => {
    const pair = compactImagePair(labels, images);
    return {
      labels: pair.labels.map(
        (label, index) => label || `${fallbackLabel} ${index + 1}`,
      ),
      images: pair.images,
    };
  };
  const included = cleanPair(
    value.includedLabels,
    value.includedImageUrls,
    "Included item",
  );
  const beforeAfter = cleanPair(
    value.beforeAfterLabels,
    value.beforeAfterImageUrls,
    "Before / after",
  );
  const requirements = cleanPair(
    value.requirementLabels,
    value.requirementImageUrls,
    "Requirement",
  );
  const equipment = cleanPair(
    value.equipmentLabels,
    value.equipmentImageUrls,
    "Equipment",
  );

  return {
    includedTitle: cleanText(value.includedTitle),
    includedSubtitle: cleanText(value.includedSubtitle),
    includedLabels: included.labels,
    excludedTitle: cleanText(value.excludedTitle),
    excludedBullets: cleanList(value.excludedBullets).filter(
      (bullet) => bullet.length > 0,
    ),
    beforeAfterTitle: cleanText(value.beforeAfterTitle),
    beforeAfterLabels: beforeAfter.labels,
    requirementTitle: cleanText(value.requirementTitle),
    requirementLabels: requirements.labels,
    equipmentTitle: cleanText(value.equipmentTitle),
    equipmentSubtitle: cleanText(value.equipmentSubtitle),
    equipmentLabels: equipment.labels,
    topCleanersTitle: cleanText(value.topCleanersTitle),
    topCleanersLabels: cleanList(value.topCleanersLabels),
    includedImageUrls: included.images,
    beforeAfterImageUrls: beforeAfter.images,
    requirementImageUrls: requirements.images,
    equipmentImageUrls: equipment.images,
    topCleanerImageUrl: value.topCleanerImageUrl?.trim() ?? "",
  };
}

function toServiceFormValues(
  service: Service,
  overrides: Partial<ServiceFormValues> = {},
): ServiceFormValues {
  return {
    name: service.name,
    slug: service.slug,
    tags: service.tags,
    description: service.description,
    price: service.price ? Number(service.price) : null,
    mrp: service.mrp ? Number(service.mrp) : null,
    taxMode: service.taxMode ?? "NONE",
    taxValue: service.taxValue ? Number(service.taxValue) : 0,
    imageUrl: service.imageUrl,
    detailImageUrl: service.detailImageUrl,
    detailContent: normalizeDetailContent(service.detailContent),
    duration: service.duration,
    workerCount: service.workerCount,
    allowsCustomQuote: service.allowsCustomQuote ?? false,
    categoryId: service.category?.id ?? null,
    serviceGroupId: service.serviceGroup?.id ?? null,
    isFeatured: service.isFeatured,
    sortOrder: service.sortOrder,
    ...overrides,
  };
}

function normalizeNullableText(value?: string | null) {
  if (typeof value !== "string") return value ?? null;
  const next = value.trim();
  return next.length > 0 ? next : null;
}

function normalizeServiceFormValues(
  values: ServiceFormValues,
): ServiceFormValues {
  const taxMode = values.taxMode ?? "NONE";
  return {
    ...values,
    taxMode,
    taxValue: taxMode === "NONE" ? 0 : values.taxValue ?? 0,
    imageUrl: normalizeNullableText(values.imageUrl),
    detailImageUrl: normalizeNullableText(values.detailImageUrl),
    description: normalizeNullableText(values.description),
    tags: values.tags?.filter((tag) => tag.trim().length > 0) ?? [],
  };
}

/** What a change of a service's worker count did to bookings already made (backend service-worker-sync). */
interface WorkerCountSync {
  updated: Array<{ id: number; bookingNo: string; status: string; from: number; to: number; slotStartAt: string | null }>;
  short: Array<{ id: number; bookingNo: string; slotStartAt: string | null; heroesNeeded: number; heroPool: number; heroesLocked: number }>;
}

function showWorkerCountSync(modal: ReturnType<typeof App.useApp>["modal"], sync: WorkerCountSync) {
  const when = (at: string | null) => (at ? dayjs(at).format("DD MMM, HH:mm") : "no slot");
  (sync.short.length > 0 ? modal.warning : modal.info)({
    title: `${sync.updated.length} booking${sync.updated.length === 1 ? "" : "s"} now need the new number of heroes`,
    width: 560,
    content: (
      <div>
        <p style={{ marginBottom: 8 }}>
          Bookings for this service that have not started take the new figure. Their price stays what the customer was quoted.
        </p>
        {sync.short.length > 0 ? (
          <>
            <p style={{ marginBottom: 4, fontWeight: 600 }}>Not enough heroes on that slot — move these or find a team:</p>
            <ul style={{ paddingLeft: 18, marginBottom: 8 }}>
              {sync.short.map((row) => (
                <li key={row.id}>
                  {row.bookingNo} · {when(row.slotStartAt)} · needs {row.heroesNeeded}, {row.heroesLocked} booked against {row.heroPool} heroes
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <ul style={{ paddingLeft: 18, maxHeight: 220, overflow: "auto" }}>
          {sync.updated.map((row) => (
            <li key={row.id}>{row.bookingNo} · {when(row.slotStartAt)} · {row.from} → {row.to} heroes</li>
          ))}
        </ul>
      </div>
    ),
  });
}

export function ServicesTab() {
  const { message, modal } = App.useApp();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<number[]>([]);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [mediaService, setMediaService] = useState<Service | null>(null);
  const [packagesService, setPackagesService] = useState<Service | null>(null);
  const [searchText, setSearchText] = useState("");
  const [groupFilter, setGroupFilter] = useState<number | null>(null);
  // The Categories tab counts services per category but there was no way to
  // open one and see them. A category holding forty-one services when the rest
  // hold single figures is either a real catalogue or a dumping ground, and
  // until this existed nobody could tell which.
  const [categoryFilter, setCategoryFilter] = useState<number | null>(null);
  // Held here rather than left to the table, so narrowing the list always
  // starts from the top. Antd keeps the page you were on when the rows change,
  // so filtering to sixteen services while sitting on page two showed six of
  // them and looked as though the filter had lost the rest.
  const [page, setPage] = useState(1);
  // Opens on the services the app is selling; switched-off ones a click away.
  const [statusFilter, setStatusFilter] = useState<"ACTIVE" | "INACTIVE" | "ALL">("ACTIVE");
  const [serviceTaxMode, setServiceTaxMode] = useState<ServiceTaxMode>("NONE");
  const [serviceTaxValue, setServiceTaxValue] = useState<number>(0);
  const [detailDraft, setDetailDraft] =
    useState<ServiceDetailContent>(emptyDetailContent());
  const [form] = Form.useForm<ServiceFormValues>();

  const { data: allGroups = [] } = useQuery({
    queryKey: ["groups", "all"],
    queryFn: () => listGroups(),
  });

  const { data: allCategories = [] } = useQuery({
    queryKey: ["categories", "all"],
    queryFn: () => listCategories(),
  });

  const { data: services = [], isLoading } = useQuery({
    queryKey: ["services"],
    queryFn: () => listServices(),
  });

  // A shared tax default applies only when every fetched service agrees.
  const [taxSource, setTaxSource] = useState<typeof services>();
  if (services.length && taxSource !== services) {
    setTaxSource(services);
    const first = services[0];
    const firstMode = (first.taxMode ?? "NONE") as ServiceTaxMode;
    const firstValue = Number(first.taxValue ?? 0);
    const allMatch = services.every(
      (service) =>
        (service.taxMode ?? "NONE") === firstMode &&
        Number(service.taxValue ?? 0) === firstValue,
    );
    if (allMatch) {
      setServiceTaxMode(firstMode);
      setServiceTaxValue(firstMode === "NONE" ? 0 : firstValue);
    }
  }

  const invalidateServices = () => {
    void queryClient.invalidateQueries({ queryKey: ["services"] });
    void queryClient.invalidateQueries({ queryKey: ["services-in-group"] });
  };

  const saveMutation = useMutation({
    mutationFn: (values: ServiceFormValues) =>
      editing
        ? updateService(editing.id, normalizeServiceFormValues(values))
        : createService(normalizeServiceFormValues(values)),
    onSuccess: (response) => {
      void message.success(editing ? "Service updated" : "Service created");
      setOpen(false);
      setEditing(null);
      form.resetFields();
      invalidateServices();
      // A new number of heroes reaches bookings that have not started yet.
      const sync = (response as { data?: { data?: { workerCountSync?: WorkerCountSync | null } } })?.data?.data?.workerCountSync;
      if (sync && sync.updated.length > 0) showWorkerCountSync(modal, sync);
    },
    onError: (error) => {
      void message.error(
        getApiErrorMessage(
          error,
          "Failed to save service. Please check the form and try again.",
        ),
      );
    },
  });

  const detailSaveMutation = useMutation({
    mutationFn: async () => {
      if (!mediaService) return null;
      return updateService(
        mediaService.id,
        toServiceFormValues(mediaService, {
          detailContent: cleanDetailContent(detailDraft),
        }),
      );
    },
    onSuccess: () => {
      void message.success("Service detail media updated");
      setMediaOpen(false);
      setMediaService(null);
      invalidateServices();
    },
    onError: () => {
      void message.error("Could not save detail media");
    },
  });

  const toggleMutation = useMutation({
    mutationFn: toggleService,
    onSuccess: invalidateServices,
    onError: () => void message.error("Toggle failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteService(id),
    onSuccess: () => {
      void message.success("Service deleted");
      setSelectedKeys((keys) =>
        keys.filter((id) => id !== deleteMutation.variables),
      );
      invalidateServices();
    },
    onError: () => void message.error("Delete failed"),
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: async (ids: number[]) => {
      await Promise.all(ids.map((id) => deleteService(id)));
    },
    onSuccess: () => {
      void message.success(`Deleted ${selectedKeys.length} service(s)`);
      setSelectedKeys([]);
      invalidateServices();
    },
    onError: () => void message.error("Bulk delete failed"),
  });

  const applyServiceTaxMutation = useMutation({
    mutationFn: async () => {
      const taxMode = serviceTaxMode;
      const taxValue = taxMode === "NONE" ? 0 : serviceTaxValue;
      await Promise.all(
        services.map((service) =>
          updateService(
            service.id,
            toServiceFormValues(service, { taxMode, taxValue }),
          ),
        ),
      );
      return services.length;
    },
    onSuccess: (count) => {
      void message.success(`Applied service tax to ${count} service(s)`);
      invalidateServices();
    },
    onError: () => void message.error("Could not apply service tax"),
  });

  const groupOptions = useMemo(() => {
    const groupById = new Map(allGroups.map((group) => [group.id, group]));
    return allGroups.map((group) => {
      const parent = group.parentId ? groupById.get(group.parentId) : null;
      const grandparent = parent?.parentId
        ? groupById.get(parent.parentId)
        : null;
      const parts = [grandparent?.name, parent?.name, group.name].filter(
        Boolean,
      );
      return { value: group.id, label: parts.join(" › ") };
    });
  }, [allGroups]);

  const filteredServices = useMemo(() => {
    const groupById = new Map(allGroups.map((group) => [group.id, group]));
    const normalizedSearch = searchText.trim().toLocaleLowerCase();

    const belongsToSelectedGroup = (service: Service) => {
      if (groupFilter == null) return true;
      let groupId = service.serviceGroup?.id ?? null;
      while (groupId != null) {
        if (groupId === groupFilter) return true;
        groupId = groupById.get(groupId)?.parentId ?? null;
      }
      return false;
    };

    return services.filter((service) => {
      if (statusFilter === "ACTIVE" && !service.isActive) return false;
      if (statusFilter === "INACTIVE" && service.isActive) return false;
      if (!belongsToSelectedGroup(service)) return false;
      if (categoryFilter != null && service.category?.id !== categoryFilter) return false;
      if (!normalizedSearch) return true;
      return [
        service.name,
        service.slug,
        service.description,
        service.serviceGroup?.name,
        ...service.tags,
      ].some((value) => value?.toLocaleLowerCase().includes(normalizedSearch));
    });
  }, [allGroups, groupFilter, categoryFilter, searchText, services, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({
      isFeatured: false,
      sortOrder: 0,
      taxMode: serviceTaxMode,
      taxValue: serviceTaxMode === "NONE" ? 0 : serviceTaxValue,
      detailContent: emptyDetailContent(),
    });
    setOpen(true);
  };

  const openEdit = (service: Service) => {
    setEditing(service);
    form.setFieldsValue(toServiceFormValues(service));
    setOpen(true);
  };

  const openDetailMedia = (service: Service) => {
    setMediaService(service);
    setDetailDraft(normalizeDetailContent(service.detailContent));
    setMediaOpen(true);
  };

  const copyDetailContentFrom = (sourceServiceId: number) => {
    const source = services.find((s) => s.id === sourceServiceId);
    if (!source) return;
    modal.confirm({
      title: `Copy detail media from "${source.name}"?`,
      content:
        "This replaces every title, label, and image below with a copy of that service's content. Nothing is saved until you click Save Detail Media — review and adjust first.",
      okText: "Copy content",
      onOk: () => {
        setDetailDraft(normalizeDetailContent(source.detailContent));
        void message.success(`Copied detail media from "${source.name}"`);
      },
    });
  };

  const updateDetailArray = (
    key: DetailArrayKey,
    index: number,
    nextValue: string,
  ) => {
    setDetailDraft((current) => ({
      ...current,
      [key]: updateArrayAt(
        (current[key] as string[] | undefined) ?? [],
        index,
        nextValue,
      ),
    }));
  };

  const addDetailArrayItem = (key: DetailArrayKey) => {
    setDetailDraft((current) => ({
      ...current,
      [key]: [...((current[key] as string[] | undefined) ?? []), ""],
    }));
  };

  const removeDetailArrayItem = (key: DetailArrayKey, index: number) => {
    setDetailDraft((current) => ({
      ...current,
      [key]: ((current[key] as string[] | undefined) ?? []).filter(
        (_, i) => i !== index,
      ),
    }));
  };

  // Image-grid sections (included/before-after/requirements/equipment) pair a
  // label with an image at the same index — these two keys must always grow
  // and shrink together so a slot's label and image never drift out of sync.
  const addImageSlot = (
    labelsKey: DetailArrayKey,
    imagesKey: DetailArrayKey,
  ) => {
    setDetailDraft((current) => ({
      ...current,
      [labelsKey]: [
        ...((current[labelsKey] as string[] | undefined) ?? []),
        "",
      ],
      [imagesKey]: [
        ...((current[imagesKey] as string[] | undefined) ?? []),
        "",
      ],
    }));
  };

  const removeImageSlot = (
    labelsKey: DetailArrayKey,
    imagesKey: DetailArrayKey,
    index: number,
  ) => {
    setDetailDraft((current) => ({
      ...current,
      [labelsKey]: ((current[labelsKey] as string[] | undefined) ?? []).filter(
        (_, i) => i !== index,
      ),
      [imagesKey]: ((current[imagesKey] as string[] | undefined) ?? []).filter(
        (_, i) => i !== index,
      ),
    }));
  };

  const updateDetailField = (
    key: keyof ServiceDetailContent,
    nextValue: string,
  ) => {
    setDetailDraft((current) => ({
      ...current,
      [key]: nextValue,
    }));
  };

  const groupPathById = useMemo(
    () => new Map(groupOptions.map((option) => [option.value, option.label])),
    [groupOptions],
  );
  const statusCounts = useMemo(
    () => ({
      ACTIVE: services.filter((s) => s.isActive).length,
      INACTIVE: services.filter((s) => !s.isActive).length,
      ALL: services.length,
    }),
    [services],
  );
  const watchedGroupId = Form.useWatch("serviceGroupId", form) as number | null | undefined;
  const watchedPrice = Form.useWatch("price", form) as number | null | undefined;
  const watchedMrp = Form.useWatch("mrp", form) as number | null | undefined;
  const discountPct =
    watchedPrice && watchedMrp && watchedMrp > watchedPrice
      ? Math.round(((watchedMrp - watchedPrice) / watchedMrp) * 100)
      : null;

  const columns: TableProps<Service>["columns"] = [
    {
      title: "Service",
      key: "service",
      render: (_, service) => {
        const path = service.serviceGroup ? groupPathById.get(service.serviceGroup.id) ?? service.serviceGroup.name : null;
        return (
          <div className="svc-cell">
            <div className="svc-thumb">
              {service.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={service.imageUrl} alt="" loading="lazy" />
              ) : (
                <AppstoreOutlined />
              )}
            </div>
            <div className="svc-meta">
              <div className="svc-name">
                <Text strong>{service.name}</Text>
                {service.isFeatured ? <Tag color="gold" className="svc-mini-tag">Featured</Tag> : null}
                {service.allowsCustomQuote ? <Tag color="blue" className="svc-mini-tag">Quoted</Tag> : null}
              </div>
              <div className="svc-sub">
                <span>#{service.id}</span>
                {path ? <span>{path}</span> : <span className="svc-missing">No group</span>}
                {service.category ? <span>{service.category.name}</span> : <span className="svc-missing">No category</span>}
              </div>
              {service.description ? (
                <Text type="secondary" className="svc-desc" ellipsis={{ tooltip: service.description }}>
                  {service.description}
                </Text>
              ) : null}
            </div>
          </div>
        );
      },
    },
    {
      title: "Price",
      key: "price",
      width: 130,
      render: (_, service) => {
        const price = service.price ? Number(service.price) : null;
        const mrp = service.mrp ? Number(service.mrp) : null;
        const off = price && mrp && mrp > price ? Math.round(((mrp - price) / mrp) * 100) : null;
        return price == null ? (
          <Text type="secondary">{service.allowsCustomQuote ? "Per job" : "—"}</Text>
        ) : (
          <div className="svc-price">
            <Text strong>₹{price.toLocaleString("en-IN")}</Text>
            {mrp && mrp > price ? (
              <span>
                <Text delete type="secondary" style={{ fontSize: 11 }}>₹{mrp.toLocaleString("en-IN")}</Text>
                {off ? <Text type="success" style={{ fontSize: 11, marginLeft: 4 }}>{off}% off</Text> : null}
              </span>
            ) : null}
          </div>
        );
      },
    },
    {
      title: "Work",
      key: "work",
      width: 120,
      render: (_, service) =>
        service.duration || service.workerCount ? (
          <div className="svc-price">
            <Text>{service.duration ? `${service.duration} min` : "—"}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {service.workerCount ? `${service.workerCount} hero${service.workerCount === 1 ? "" : "es"}` : ""}
            </Text>
          </div>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: "Search tags",
      key: "tags",
      width: 200,
      render: (_, service) =>
        service.tags.length === 0 ? (
          <Text type="secondary">—</Text>
        ) : (
          <Space size={[4, 4]} wrap>
            {service.tags.slice(0, 2).map((tag) => (
              <Tag key={`${service.id}-${tag}`} className="svc-mini-tag">{tag}</Tag>
            ))}
            {service.tags.length > 2 ? (
              <Tooltip title={service.tags.slice(2).join(", ")}>
                <Tag className="svc-mini-tag">+{service.tags.length - 2}</Tag>
              </Tooltip>
            ) : null}
          </Space>
        ),
    },
    {
      title: "Status",
      dataIndex: "isActive",
      width: 110,
      render: (isActive: boolean, service) => (
        <Popconfirm
          title={isActive ? "Take this service off the app?" : "Put this service back on the app?"}
          okText={isActive ? "Turn off" : "Turn on"}
          onConfirm={() => toggleMutation.mutate(service.id)}
        >
          <Space size={6} style={{ cursor: "pointer" }} onClick={(e) => e.stopPropagation()}>
            <Switch checked={isActive} size="small" />
            <Text type={isActive ? "success" : "secondary"} style={{ fontSize: 12 }}>{isActive ? "Live" : "Off"}</Text>
          </Space>
        </Popconfirm>
      ),
    },
    {
      title: "",
      key: "actions",
      width: 150,
      align: "right",
      render: (_, service) => (
        <Space size={2} onClick={(e) => e.stopPropagation()}>
          <Tooltip title="Edit service">
            <Button type="text" size="small" icon={<EditOutlined />} onClick={() => openEdit(service)} />
          </Tooltip>
          <Tooltip title="App view screen media">
            <Button type="text" size="small" icon={<FileImageOutlined />} onClick={() => openDetailMedia(service)} />
          </Tooltip>
          <Tooltip title="Options and packages">
            <Button type="text" size="small" icon={<AppstoreOutlined />} onClick={() => setPackagesService(service)} />
          </Tooltip>
          <Popconfirm
            title={`Delete "${service.name}"?`}
            description="This cannot be undone."
            okText="Delete"
            okButtonProps={{ danger: true }}
            onConfirm={() => deleteMutation.mutate(service.id)}
          >
            <Button
              type="text"
              size="small"
              danger
              icon={<DeleteOutlined />}
              loading={deleteMutation.isPending && deleteMutation.variables === service.id}
            />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <>
      <style>{SERVICES_CSS}</style>

      <div className="svc-toolbar">
        <div className="svc-toolbar-left">
          <Segmented<"ACTIVE" | "INACTIVE" | "ALL">
            value={statusFilter}
            onChange={(value) => {
              setStatusFilter(value);
              setPage(1);
            }}
            options={[
              { value: "ACTIVE", label: `Active (${statusCounts.ACTIVE})` },
              { value: "INACTIVE", label: `Inactive (${statusCounts.INACTIVE})` },
              { value: "ALL", label: `All (${statusCounts.ALL})` },
            ]}
          />
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Search name, slug or tag"
            value={searchText}
            onChange={(event) => {
              setSearchText(event.target.value);
              setPage(1);
            }}
            style={{ width: 240 }}
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="All service groups"
            value={groupFilter}
            options={groupOptions}
            onChange={(value: number | undefined) => {
              setGroupFilter(value ?? null);
              setPage(1);
            }}
            style={{ width: 230 }}
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="All categories"
            value={categoryFilter}
            options={allCategories.map((category) => ({ value: category.id, label: category.name }))}
            onChange={(value: number | undefined) => {
              setCategoryFilter(value ?? null);
              setPage(1);
            }}
            style={{ width: 200 }}
          />
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          Add service
        </Button>
      </div>

      <div className="svc-subbar">
        <Space size={8} wrap>
          <Text type="secondary">
            {filteredServices.length} of {services.length} services · double-click a row to edit
          </Text>
          {selectedKeys.length > 0 ? (
            <Popconfirm
              title={`Delete ${selectedKeys.length} service(s)?`}
              description="This cannot be undone."
              okText="Delete all"
              okButtonProps={{ danger: true }}
              onConfirm={() => bulkDeleteMutation.mutate(selectedKeys)}
            >
              <Button size="small" danger icon={<DeleteOutlined />} loading={bulkDeleteMutation.isPending}>
                Delete selected ({selectedKeys.length})
              </Button>
            </Popconfirm>
          ) : null}
        </Space>
        <Space size={8} wrap>
          <Text type="secondary" style={{ fontSize: 12 }}>GST for every service</Text>
          <Select
            size="small"
            value={serviceTaxMode}
            onChange={(value: ServiceTaxMode) => {
              setServiceTaxMode(value);
              if (value === "NONE") setServiceTaxValue(0);
            }}
            options={[
              { value: "NONE", label: "No tax" },
              { value: "PERCENTAGE", label: "Percentage" },
              { value: "FIXED", label: "Fixed amount" },
            ]}
            style={{ width: 130 }}
          />
          <InputNumber
            size="small"
            value={serviceTaxValue}
            onChange={(value) => setServiceTaxValue(Number(value ?? 0))}
            min={0}
            max={serviceTaxMode === "PERCENTAGE" ? 100 : undefined}
            step={serviceTaxMode === "PERCENTAGE" ? 0.5 : 1}
            precision={serviceTaxMode === "PERCENTAGE" ? 2 : 0}
            disabled={serviceTaxMode === "NONE"}
            prefix={serviceTaxMode === "PERCENTAGE" ? <PercentageOutlined /> : <CalculatorOutlined />}
            suffix={serviceTaxMode === "PERCENTAGE" ? "%" : "₹"}
            style={{ width: 120 }}
          />
          <Popconfirm
            title={`Apply this tax to all ${services.length} services?`}
            description="Customer billing will use this tax for every service after save."
            okText="Apply"
            onConfirm={() => applyServiceTaxMutation.mutate()}
            disabled={services.length === 0}
          >
            <Button size="small" loading={applyServiceTaxMutation.isPending} disabled={services.length === 0}>
              Apply to all
            </Button>
          </Popconfirm>
        </Space>
      </div>

      <DataTable
        rowKey="id"
        dataSource={filteredServices}
        loading={isLoading}
        size="middle"
        columns={columns}
        scroll={{ x: 1000 }}
        rowClassName={(record) => (record.isActive ? "" : "svc-row-off")}
        rowSelection={{
          selectedRowKeys: selectedKeys,
          onChange: (keys) => setSelectedKeys(keys as number[]),
        }}
        onRow={(record) => ({
          onDoubleClick: () => openEdit(record),
          style: { cursor: "pointer" },
        })}
        pagination={{
          current: page,
          onChange: setPage,
          pageSize: 20,
          showSizeChanger: false,
          showTotal: (total) => `${total} service${total === 1 ? "" : "s"}`,
        }}
      />

      <Drawer
        title={editing ? `Edit · ${editing.name}` : "Add service"}
        open={open}
        size={960}
        destroyOnHidden
        onClose={() => {
          setOpen(false);
          setEditing(null);
          form.resetFields();
        }}
        extra={
          <Button type="primary" loading={saveMutation.isPending} onClick={() => form.submit()}>
            {editing ? "Save changes" : "Create service"}
          </Button>
        }
      >
        <Form
          form={form}
          className="svc-form"
          layout="vertical"
          requiredMark="optional"
          onFinish={(values) => saveMutation.mutate(values)}
        >
          <Form.Item name="taxMode" hidden>
            <Input />
          </Form.Item>
          <Form.Item name="taxValue" hidden>
            <InputNumber />
          </Form.Item>

          <section className="svc-section">
            <header>
              <Text strong>Basics</Text>
              <Text type="secondary">Where the service sits and what it is called</Text>
            </header>
            <div className="svc-grid">
              <Form.Item
                name="serviceGroupId"
                label="Service group"
                rules={[{ required: true, message: "Select a service group" }]}
                extra="The customer-app section it appears in."
              >
                <Select
                  options={groupOptions}
                  placeholder="Select group"
                  allowClear
                  showSearch
                  filterOption={(input, option) =>
                    String(option?.label ?? "").toLowerCase().includes(input.toLowerCase())
                  }
                />
              </Form.Item>
              {/* Assigning a hero filters candidates by the booked service's
                  category, so a wrong one narrows who can be sent. */}
              <Form.Item
                name="categoryId"
                label="Category"
                rules={[{ required: true, message: "Select a category" }]}
                extra="Matches heroes to the job by their skills."
              >
                <Select
                  options={allCategories.map((category) => ({ value: category.id, label: category.name }))}
                  placeholder="Select category"
                  showSearch
                  filterOption={(input, option) =>
                    String(option?.label ?? "").toLowerCase().includes(input.toLowerCase())
                  }
                />
              </Form.Item>
              <Form.Item name="name" label="Service name" rules={[{ required: true, message: "Name is required" }]}>
                <Input
                  placeholder="e.g. AC Deep Cleaning"
                  onChange={(event) => {
                    if (!editing) form.setFieldValue("slug", toSlug(event.target.value));
                  }}
                />
              </Form.Item>
              <Form.Item
                name="slug"
                label="Slug"
                rules={[
                  { required: true },
                  { pattern: /^[a-z0-9-]+$/, message: "Lowercase, numbers, hyphens only" },
                ]}
                extra="Unique internal URL key."
              >
                <Input placeholder="e.g. ac-deep-cleaning" />
              </Form.Item>
            </div>
          </section>

          <section className="svc-section">
            <header>
              <Text strong>Price</Text>
              <Text type="secondary">
                What the customer pays{discountPct ? ` · shown as ${discountPct}% off` : ""}
              </Text>
            </header>
            <div className="svc-grid svc-grid-3">
              <Form.Item name="price" label="Price (₹)">
                <InputNumber style={{ width: "100%" }} min={0} step={10} placeholder="e.g. 499" prefix="₹" />
              </Form.Item>
              <Form.Item name="mrp" label="MRP (₹)" extra="Shown crossed out in the app.">
                <InputNumber style={{ width: "100%" }} min={0} step={10} placeholder="e.g. 699" prefix="₹" />
              </Form.Item>
              <Form.Item name="isFeatured" label="Featured" valuePropName="checked" initialValue={false} extra="Highlighted in the app.">
                <Switch />
              </Form.Item>
            </div>
          </section>

          <section className="svc-section">
            <header>
              <Text strong>Work</Text>
              <Text type="secondary">How long one unit takes, and how many heroes it needs</Text>
            </header>
            <div className="svc-grid svc-grid-3">
              <Form.Item name="duration" label="Duration">
                <InputNumber style={{ width: "100%" }} min={1} placeholder="e.g. 120" suffix="min" />
              </Form.Item>
              <Form.Item name="workerCount" label="Heroes needed">
                <InputNumber style={{ width: "100%" }} min={1} placeholder="e.g. 2" />
              </Form.Item>
              <Form.Item name="sortOrder" label="Sort order" initialValue={0} extra="Lower shows first.">
                <InputNumber style={{ width: "100%" }} min={0} />
              </Form.Item>
            </div>
            <Form.Item
              name="allowsCustomQuote"
              label="Quoted per job"
              valuePropName="checked"
              extra="No fixed price or duration — the office types the hours and the figure on each booking. Not offered in the customer app."
            >
              <Switch />
            </Form.Item>
          </section>

          <section className="svc-section">
            <header>
              <Text strong>In the app</Text>
              <Text type="secondary">The card, the words and what search finds</Text>
            </header>
            <div className="svc-grid svc-grid-media">
              <Form.Item name="imageUrl" label="Card image" extra="Square 1:1, shown on the service card.">
                <ImageUploadField
                  onUpload={(file) => uploadCatalogImage(file, "catalog/services")}
                  helperText="PNG, SVG, JPG or WEBP, uploaded as-is."
                  recommendedRatio="1:1"
                  recommendedSize="1024 x 1024 or larger"
                  previewWidth={180}
                  previewHeight={180}
                  emptyLabel="Card image preview"
                />
              </Form.Item>
              <div>
                <Form.Item name="description" label="Description">
                  <Input.TextArea rows={5} placeholder="What does this service include?" showCount maxLength={1000} />
                </Form.Item>
                <Form.Item name="tags" label="Search tags" extra="Words customers would type. Press Enter or comma after each.">
                  <Select mode="tags" tokenSeparators={[","]} placeholder="e.g. split ac, cooling" open={false} />
                </Form.Item>
              </div>
            </div>
          </section>
        </Form>

        <section className="svc-section">
          <header>
            <Text strong>Service zones</Text>
            <Text type="secondary">
              Radius + heroes for the whole group{watchedGroupId ? ` · ${groupPathById.get(watchedGroupId) ?? ""}` : ""} · saved separately
            </Text>
          </header>
          <ServiceZonesEditor
            groupId={watchedGroupId ?? null}
            groupName={watchedGroupId ? groupPathById.get(watchedGroupId) : undefined}
          />
        </section>
      </Drawer>

      <Modal
        title={
          mediaService
            ? `${mediaService.name} · View Screen Media`
            : "View Screen Media"
        }
        open={mediaOpen}
        width={1380}
        destroyOnClose
        onCancel={() => {
          setMediaOpen(false);
          setMediaService(null);
        }}
        footer={null}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(340px, 430px) minmax(0, 1fr)",
            gap: 24,
            alignItems: "start",
            maxHeight: "78vh",
            overflow: "hidden",
          }}
        >
          <div style={{ position: "sticky", top: 0 }}>
            <ServiceDetailPhonePreview detailContent={detailDraft} />
          </div>

          <div
            style={{ maxHeight: "76vh", overflowY: "auto", paddingRight: 10 }}
          >
            <div
              style={{
                position: "sticky",
                top: 0,
                zIndex: 2,
                marginBottom: 16,
                paddingBottom: 14,
                background: "var(--dashboard-surface, #1d1d35)",
              }}
            >
              <Space
                style={{
                  width: "100%",
                  justifyContent: "space-between",
                  padding: "14px 16px",
                  borderRadius: 16,
                  border: "1px solid color-mix(in srgb, var(--jf-primary) 14%, transparent)",
                  background: "color-mix(in srgb, var(--jf-primary) 8%, transparent)",
                }}
              >
                <div>
                  <Text strong style={{ display: "block", color: "var(--jf-text)" }}>
                    Save customer View screen media
                  </Text>
                  <Text type="secondary">
                    Upload section images and save from here. The preview on the
                    left updates live.
                  </Text>
                </div>
                <Button
                  type="primary"
                  loading={detailSaveMutation.isPending}
                  onClick={() => detailSaveMutation.mutate()}
                >
                  Save Detail Media
                </Button>
              </Space>
            </div>

            <Paragraph type="secondary" style={{ marginBottom: 8 }}>
              Upload the images that appear in the customer app when someone
              taps View. Every title, label, and image below is editable — an
              empty slot is simply skipped in the app rather than shown as a
              blank placeholder, so only fill in what&apos;s relevant to this
              specific service.
            </Paragraph>

            <Space
              align="center"
              style={{
                width: "100%",
                marginBottom: 16,
                padding: "10px 14px",
                borderRadius: 12,
                border: "1px dashed color-mix(in srgb, var(--jf-primary) 30%, transparent)",
              }}
            >
              <Text type="secondary" style={{ fontSize: 13 }}>
                Already set this up for a similar service?
              </Text>
              <Select<number>
                showSearch
                placeholder="Copy content from another service…"
                style={{ width: 280 }}
                value={undefined}
                options={services
                  .filter((s) => s.id !== mediaService?.id)
                  .map((s) => ({ value: s.id, label: s.name }))}
                filterOption={(input, option) =>
                  String(option?.label ?? "")
                    .toLowerCase()
                    .includes(input.toLowerCase())
                }
                onChange={(value) => copyDetailContentFrom(value)}
              />
            </Space>

            <DetailUploadSection
              title={detailDraft.includedTitle || "What is included"}
              description="Shown as two wide cards per row. The complete image is fitted without cropping."
              recommendedRatio="16:10"
              recommendedSize="1600 x 1000"
              previewAspectRatio="16 / 10"
              labels={detailDraft.includedLabels ?? []}
              values={detailDraft.includedImageUrls}
              titleValue={detailDraft.includedTitle ?? ""}
              subtitleValue={detailDraft.includedSubtitle ?? ""}
              onTitleChange={(value) =>
                updateDetailField("includedTitle", value)
              }
              onSubtitleChange={(value) =>
                updateDetailField("includedSubtitle", value)
              }
              onLabelChange={(index, value) =>
                updateDetailArray("includedLabels", index, value)
              }
              onChange={(index, value) =>
                updateDetailArray("includedImageUrls", index, value)
              }
              onAddSlot={() =>
                addImageSlot("includedLabels", "includedImageUrls")
              }
              onRemoveSlot={(index) =>
                removeImageSlot("includedLabels", "includedImageUrls", index)
              }
              folder="catalog/services/details/included"
            />

            <div
              style={{
                marginTop: 20,
                padding: 18,
                borderRadius: 20,
                border: "1px solid color-mix(in srgb, var(--jf-primary) 18%, transparent)",
                background:
                  "linear-gradient(180deg, color-mix(in srgb, var(--jf-primary) 6%, transparent), transparent)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 12,
                  alignItems: "flex-start",
                  marginBottom: 16,
                }}
              >
                <div>
                  <Text
                    strong
                    style={{ display: "block", marginBottom: 4, fontSize: 16 }}
                  >
                    {detailDraft.excludedTitle || "What is excluded?"}
                  </Text>
                  <Text type="secondary">
                    These bullet lines appear right after What is included on
                    the mobile View screen. The customer app shows exactly as
                    many bullets as you add here — add or remove freely.
                  </Text>
                </div>
                <Tag color="purple">
                  {(detailDraft.excludedBullets ?? []).length} bullet
                  {(detailDraft.excludedBullets ?? []).length === 1 ? "" : "s"}
                </Tag>
              </div>
              <div
                style={{
                  display: "grid",
                  gap: 10,
                  maxWidth: 620,
                  marginBottom: 12,
                }}
              >
                <Input
                  value={detailDraft.excludedTitle ?? ""}
                  placeholder="Section title"
                  onChange={(event) =>
                    updateDetailField("excludedTitle", event.target.value)
                  }
                />
              </div>
              <div style={{ display: "grid", gap: 10, maxWidth: 620 }}>
                {(detailDraft.excludedBullets ?? []).map((bullet, index) => (
                  <Space.Compact
                    key={`excluded-bullet-${index}`}
                    style={{ width: "100%" }}
                  >
                    <Input
                      value={bullet}
                      placeholder={`Excluded bullet ${index + 1}`}
                      onChange={(event) =>
                        updateDetailArray(
                          "excludedBullets",
                          index,
                          event.target.value,
                        )
                      }
                    />
                    <Button
                      icon={<DeleteOutlined />}
                      onClick={() =>
                        removeDetailArrayItem("excludedBullets", index)
                      }
                    />
                  </Space.Compact>
                ))}
                <Button
                  type="dashed"
                  icon={<PlusOutlined />}
                  onClick={() => addDetailArrayItem("excludedBullets")}
                >
                  Add bullet
                </Button>
              </div>
            </div>

            <DetailUploadSection
              title={detailDraft.beforeAfterTitle || "Before / After"}
              description="These images fill the difference section. Each slot's label is shown as a badge on the image in the customer app — edit it to match this service (e.g. 'Outdoor unit difference' for AC, not 'Kitchen difference')."
              recommendedRatio="6:5"
              recommendedSize="1200 x 1000"
              previewAspectRatio="6 / 5"
              labels={detailDraft.beforeAfterLabels ?? []}
              values={detailDraft.beforeAfterImageUrls}
              titleValue={detailDraft.beforeAfterTitle ?? ""}
              onTitleChange={(value) =>
                updateDetailField("beforeAfterTitle", value)
              }
              onLabelChange={(index, value) =>
                updateDetailArray("beforeAfterLabels", index, value)
              }
              onChange={(index, value) =>
                updateDetailArray("beforeAfterImageUrls", index, value)
              }
              onAddSlot={() =>
                addImageSlot("beforeAfterLabels", "beforeAfterImageUrls")
              }
              onRemoveSlot={(index) =>
                removeImageSlot(
                  "beforeAfterLabels",
                  "beforeAfterImageUrls",
                  index,
                )
              }
              folder="catalog/services/details/before-after"
            />

            <DetailUploadSection
              title={
                detailDraft.requirementTitle || "What we will need from you"
              }
              description="Shown as two large cards per row so the image and label remain easy to read."
              recommendedRatio="1:1"
              recommendedSize="1024 x 1024"
              previewAspectRatio="1 / 1"
              labels={detailDraft.requirementLabels ?? []}
              values={detailDraft.requirementImageUrls}
              titleValue={detailDraft.requirementTitle ?? ""}
              onTitleChange={(value) =>
                updateDetailField("requirementTitle", value)
              }
              onLabelChange={(index, value) =>
                updateDetailArray("requirementLabels", index, value)
              }
              onChange={(index, value) =>
                updateDetailArray("requirementImageUrls", index, value)
              }
              onAddSlot={() =>
                addImageSlot("requirementLabels", "requirementImageUrls")
              }
              onRemoveSlot={(index) =>
                removeImageSlot(
                  "requirementLabels",
                  "requirementImageUrls",
                  index,
                )
              }
              folder="catalog/services/details/requirements"
            />

            <DetailUploadSection
              title={detailDraft.equipmentTitle || "Equipment used"}
              description="These cards are shown in the equipment section."
              recommendedRatio="1:1"
              recommendedSize="1024 x 1024"
              previewAspectRatio="1 / 1"
              labels={detailDraft.equipmentLabels ?? []}
              values={detailDraft.equipmentImageUrls}
              titleValue={detailDraft.equipmentTitle ?? ""}
              subtitleValue={detailDraft.equipmentSubtitle ?? ""}
              onTitleChange={(value) =>
                updateDetailField("equipmentTitle", value)
              }
              onSubtitleChange={(value) =>
                updateDetailField("equipmentSubtitle", value)
              }
              onLabelChange={(index, value) =>
                updateDetailArray("equipmentLabels", index, value)
              }
              onChange={(index, value) =>
                updateDetailArray("equipmentImageUrls", index, value)
              }
              onAddSlot={() =>
                addImageSlot("equipmentLabels", "equipmentImageUrls")
              }
              onRemoveSlot={(index) =>
                removeImageSlot("equipmentLabels", "equipmentImageUrls", index)
              }
              folder="catalog/services/details/equipment"
            />

            <div
              style={{
                marginTop: 20,
                padding: 18,
                borderRadius: 20,
                border: "1px solid color-mix(in srgb, var(--jf-primary) 18%, transparent)",
                background:
                  "linear-gradient(180deg, color-mix(in srgb, var(--jf-primary) 6%, transparent), transparent)",
              }}
            >
              <Text
                strong
                style={{ display: "block", marginBottom: 4, fontSize: 16 }}
              >
                {detailDraft.topCleanersTitle || "Top Cleaners Image"}
              </Text>
              <div
                style={{
                  display: "grid",
                  gap: 10,
                  maxWidth: 620,
                  marginBottom: 16,
                }}
              >
                <Input
                  value={detailDraft.topCleanersTitle ?? ""}
                  placeholder="Top cleaners section title"
                  onChange={(event) =>
                    updateDetailField("topCleanersTitle", event.target.value)
                  }
                />
              </div>
              <Text
                type="secondary"
                style={{ display: "block", marginBottom: 16 }}
              >
                Upload the complete Top cleaners artwork. The separate four
                statistic cards are no longer shown in the customer app.
              </Text>
              <div style={{ maxWidth: 420 }}>
                <ServiceMediaSlotPreview
                  imageUrl={detailDraft.topCleanerImageUrl ?? ""}
                  label="Top cleaner image"
                  aspectRatio="2 / 1"
                />
                <div style={{ marginTop: 12 }}>
                  <ImageUploadField
                    value={detailDraft.topCleanerImageUrl ?? ""}
                    compact
                    onChange={(value) =>
                      setDetailDraft((current) => ({
                        ...current,
                        topCleanerImageUrl: value ?? "",
                      }))
                    }
                    onUpload={(file) =>
                      uploadCatalogImage(
                        file,
                        "catalog/services/details/top-cleaners",
                      )
                    }
                    helperText="Customer app expects a wide 2:1 image. Leave blank to hide this section."
                    recommendedRatio="2:1"
                    recommendedSize="1600 x 800"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </Modal>

      <PackagesModal
        service={packagesService}
        onClose={() => setPackagesService(null)}
      />
    </>
  );
}

function DetailUploadSection({
  title,
  description,
  labels,
  values,
  titleValue,
  subtitleValue,
  onTitleChange,
  onSubtitleChange,
  onLabelChange,
  onChange,
  onAddSlot,
  onRemoveSlot,
  folder,
  recommendedRatio,
  recommendedSize,
  previewAspectRatio = "16 / 10",
}: {
  title: string;
  description: string;
  labels: readonly string[];
  values?: (string | null)[];
  titleValue?: string;
  subtitleValue?: string;
  onTitleChange?: (value: string) => void;
  onSubtitleChange?: (value: string) => void;
  onLabelChange?: (index: number, value: string) => void;
  onChange: (index: number, value: string) => void;
  onAddSlot?: () => void;
  onRemoveSlot?: (index: number) => void;
  folder: string;
  recommendedRatio: string;
  recommendedSize: string;
  previewAspectRatio?: string;
}) {
  return (
    <div
      style={{
        marginTop: 20,
        padding: 18,
        borderRadius: 20,
        border: "1px solid color-mix(in srgb, var(--jf-primary) 18%, transparent)",
        background:
          "linear-gradient(180deg, color-mix(in srgb, var(--jf-primary) 6%, transparent), transparent)",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: 12,
          alignItems: "flex-start",
          marginBottom: 16,
        }}
      >
        <div>
          <Text
            strong
            style={{ display: "block", marginBottom: 4, fontSize: 16 }}
          >
            {title}
          </Text>
          <Text type="secondary">
            {description} Customer app expects {recommendedRatio}
            {recommendedSize ? ` (${recommendedSize})` : ""}. Add as many slots
            as this service needs — empty ones are skipped in the app.
          </Text>
        </div>
        <Tag color="purple">
          {labels.length} slot{labels.length === 1 ? "" : "s"}
        </Tag>
      </div>
      {(onTitleChange || onSubtitleChange) && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: 12,
            marginBottom: 16,
          }}
        >
          {onTitleChange && (
            <Input
              value={titleValue}
              placeholder="Section title"
              onChange={(event) => onTitleChange(event.target.value)}
            />
          )}
          {onSubtitleChange && (
            <Input
              value={subtitleValue}
              placeholder="Section subtitle"
              onChange={(event) => onSubtitleChange(event.target.value)}
            />
          )}
        </div>
      )}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          gap: 16,
        }}
      >
        {labels.map((label, index) => (
          <div
            key={`${title}-slot-${index}`}
            style={{
              padding: 14,
              borderRadius: 18,
              border: "1px solid color-mix(in srgb, var(--jf-primary) 16%, transparent)",
              background: "color-mix(in srgb, var(--jf-surface) 88%, transparent)",
              boxShadow: "0 10px 24px rgba(15,23,42,0.05)",
            }}
          >
            <Space direction="vertical" size={12} style={{ width: "100%" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <Tag color="geekblue" style={{ marginBottom: 0 }}>
                  Slot {index + 1}
                </Tag>
                {onRemoveSlot && (
                  <Tooltip title="Remove this slot">
                    <Button
                      type="text"
                      danger
                      size="small"
                      icon={<DeleteOutlined />}
                      onClick={() => onRemoveSlot(index)}
                    />
                  </Tooltip>
                )}
              </div>
              {onLabelChange ? (
                <Input
                  value={label}
                  placeholder={`Label ${index + 1}`}
                  onChange={(event) => onLabelChange(index, event.target.value)}
                />
              ) : (
                <Text
                  strong
                  style={{ display: "block", fontSize: 14, lineHeight: 1.35 }}
                >
                  {label}
                </Text>
              )}
              <ServiceMediaSlotPreview
                imageUrl={values?.[index] ?? ""}
                label={label}
                aspectRatio={previewAspectRatio}
              />
              <ImageUploadField
                compact
                value={values?.[index] ?? ""}
                onChange={(value) => onChange(index, value ?? "")}
                onUpload={(file) => uploadCatalogImage(file, folder)}
                helperText="Empty slot is skipped in the app — no placeholder shown."
                recommendedRatio={recommendedRatio}
                recommendedSize={recommendedSize}
              />
            </Space>
          </div>
        ))}
        {onAddSlot && (
          <button
            type="button"
            onClick={onAddSlot}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              minHeight: 220,
              padding: 14,
              borderRadius: 18,
              border: "1px dashed color-mix(in srgb, var(--jf-primary) 40%, transparent)",
              background: "color-mix(in srgb, var(--jf-primary) 4%, transparent)",
              color: "var(--jf-primary-text)",
              cursor: "pointer",
            }}
          >
            <PlusOutlined style={{ fontSize: 20 }} />
            <Text style={{ color: "var(--jf-primary-text)", fontWeight: 600 }}>Add Slot</Text>
          </button>
        )}
      </div>
    </div>
  );
}

function ServiceMediaSlotPreview({
  imageUrl,
  label,
  aspectRatio = "16 / 10",
}: {
  imageUrl?: string | null;
  label: string;
  aspectRatio?: string;
}) {
  const src = imageUrl?.trim();
  return (
    <div
      style={{
        borderRadius: 16,
        overflow: "hidden",
        border: "1px solid rgba(124,58,237,0.14)",
        background: "#f6f3ff",
      }}
    >
      {src ? (
        <Image
          unoptimized
          width={320}
          height={200}
          src={src}
          alt={label}
          style={{
            width: "100%",
            aspectRatio,
            height: "auto",
            objectFit: "contain",
            display: "block",
            background: "#f3f4f6",
          }}
        />
      ) : (
        <div
          style={{
            aspectRatio,
            display: "grid",
            placeItems: "center",
            background: "#d1d5db",
            color: "#6b7280",
            textAlign: "center",
            padding: 16,
            fontWeight: 600,
          }}
        >
          {label}
        </div>
      )}
      <div
        style={{
          padding: "10px 12px",
          background: "#fff",
          color: "#111827",
          fontWeight: 600,
          fontSize: 13,
          lineHeight: 1.35,
        }}
      >
        {label}
      </div>
    </div>
  );
}

function ServiceDetailPhonePreview({
  detailContent,
}: {
  detailContent: ServiceDetailContent;
}) {
  return (
    <div
      style={{
        padding: 16,
        borderRadius: 28,
        background: "#111827",
        boxShadow: "0 20px 40px rgba(15, 23, 42, 0.22)",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 388,
          margin: "0 auto",
          borderRadius: 24,
          overflow: "hidden",
          background: "#f8f5ff",
          border: "8px solid #0f172a",
        }}
      >
        <div style={{ height: 22, background: "#0f172a" }} />
        <div
          style={{
            maxHeight: "66vh",
            overflowY: "auto",
            padding: 14,
            scrollbarWidth: "thin",
          }}
        >
          <PreviewHeader
            title={detailContent.includedTitle || "What is included"}
            subtitle={
              detailContent.includedSubtitle ||
              "Deep cleaning of all major areas you select"
            }
          />
          <PreviewGrid
            labels={detailContent.includedLabels ?? []}
            values={detailContent.includedImageUrls}
            columns={2}
          />

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr",
              gap: 10,
              marginTop: 14,
            }}
          >
            <PreviewCard
              title={detailContent.excludedTitle || "What is excluded?"}
            >
              {(detailContent.excludedBullets ?? [...EXCLUDED_BULLETS]).map(
                (item, index) => (
                  <div
                    key={`excluded-preview-${index}`}
                    style={{
                      display: "flex",
                      gap: 8,
                      fontSize: 11,
                      color: "#6b7280",
                      marginBottom: 8,
                    }}
                  >
                    <span style={{ color: "#ef4444", fontWeight: 700 }}>×</span>
                    <span>{item}</span>
                  </div>
                ),
              )}
            </PreviewCard>
            <PreviewCard
              title={
                detailContent.beforeAfterTitle || "See the difference yourself"
              }
            >
              <PreviewGrid
                labels={detailContent.beforeAfterLabels ?? []}
                values={detailContent.beforeAfterImageUrls}
                columns={2}
                compact
              />
            </PreviewCard>
          </div>

          <PreviewHeader
            title={
              detailContent.requirementTitle || "What we will need from you"
            }
            style={{ marginTop: 14 }}
          />
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              gap: 10,
            }}
          >
            {(detailContent.requirementLabels ?? []).map((label, index) => {
              const imageUrl =
                detailContent.requirementImageUrls?.[index]?.trim() ?? "";
              return imageUrl ? (
                <PreviewSmallCard
                  key={`requirement-preview-${index}`}
                  label={label}
                  imageUrl={imageUrl}
                />
              ) : null;
            })}
          </div>

          <PreviewHeader
            title={detailContent.equipmentTitle || "Equipment Used"}
            subtitle={
              detailContent.equipmentSubtitle ||
              "Professional tools used during the service"
            }
            style={{ marginTop: 14 }}
          />
          <PreviewGrid
            labels={detailContent.equipmentLabels ?? []}
            values={detailContent.equipmentImageUrls}
            columns={2}
            compact
          />

          <PreviewHeader
            title={detailContent.topCleanersTitle || "Top cleaners"}
            style={{ marginTop: 14 }}
          />
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr",
              gap: 10,
            }}
          >
            {detailContent.topCleanerImageUrl?.trim() ? (
              <PreviewImageBlock
                imageUrl={detailContent.topCleanerImageUrl}
                label="Top cleaner image"
                height={126}
              />
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function PreviewHeader({
  title,
  subtitle,
  style,
}: {
  title: string;
  subtitle?: string;
  style?: CSSProperties;
}) {
  return (
    <div style={{ marginBottom: 10, ...style }}>
      <div
        style={{
          fontWeight: 700,
          fontSize: 15,
          lineHeight: 1.25,
          color: "#111827",
          overflowWrap: "anywhere",
        }}
      >
        {title}
      </div>
      {subtitle ? (
        <div
          style={{
            marginTop: 3,
            color: "#6b7280",
            fontSize: 10,
            lineHeight: 1.35,
            overflowWrap: "anywhere",
          }}
        >
          {subtitle}
        </div>
      ) : null}
    </div>
  );
}

function PreviewCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div
      style={{
        padding: 12,
        borderRadius: 16,
        background: "#ffffff",
        border: "1px solid #eee7ff",
        minWidth: 0,
      }}
    >
      <div
        style={{
          fontWeight: 700,
          fontSize: 13,
          lineHeight: 1.25,
          marginBottom: 10,
          color: "#111827",
          overflowWrap: "anywhere",
        }}
      >
        {title}
      </div>
      {children}
    </div>
  );
}

function PreviewGrid({
  labels,
  values,
  columns,
  compact = false,
}: {
  labels: readonly string[];
  values?: (string | null)[];
  columns: number;
  compact?: boolean;
}) {
  const visibleItems = labels
    .map((label, index) => ({
      label,
      imageUrl: values?.[index]?.trim() ?? "",
      index,
    }))
    .filter((item) => item.imageUrl.length > 0);

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        gap: compact ? 8 : 10,
      }}
    >
      {visibleItems.map(({ label, imageUrl, index }) => (
        <div
          key={`preview-grid-${index}`}
          style={{
            padding: 6,
            borderRadius: 12,
            background: "#ffffff",
            border: "1px solid #eee7ff",
            minWidth: 0,
          }}
        >
          <PreviewImageBlock
            imageUrl={imageUrl}
            label={label}
            height={compact ? 64 : 72}
          />
          <div
            style={{
              marginTop: 6,
              color: "#111827",
              fontSize: 9,
              fontWeight: 600,
              lineHeight: 1.35,
              minHeight: 30,
              overflowWrap: "anywhere",
            }}
          >
            {label}
          </div>
        </div>
      ))}
    </div>
  );
}

function PreviewSmallCard({
  label,
  imageUrl,
}: {
  label: string;
  imageUrl?: string;
}) {
  return (
    <div
      style={{
        padding: 8,
        borderRadius: 12,
        background: "#ffffff",
        border: "1px solid #eee7ff",
        textAlign: "center",
        minWidth: 0,
      }}
    >
      <PreviewImageBlock imageUrl={imageUrl ?? ""} label={label} height={82} />
      <div
        style={{
          marginTop: 6,
          fontSize: 9,
          lineHeight: 1.3,
          color: "#111827",
          fontWeight: 600,
          minHeight: 28,
          overflowWrap: "anywhere",
        }}
      >
        {label}
      </div>
    </div>
  );
}

function PreviewImageBlock({
  imageUrl,
  label,
  height,
}: {
  imageUrl?: string;
  label: string;
  height: number;
}) {
  const src = imageUrl?.trim();
  return src ? (
    <Image
      unoptimized
      width={320}
      height={height}
      src={src}
      alt={label}
      style={{
        width: "100%",
        height,
        objectFit: "contain",
        borderRadius: 10,
        display: "block",
        background: "#e5e7eb",
      }}
    />
  ) : (
    <div
      style={{
        width: "100%",
        height,
        borderRadius: 10,
        background: "#d1d5db",
        color: "#6b7280",
        display: "grid",
        placeItems: "center",
        textAlign: "center",
        padding: 8,
        fontSize: 10,
        fontWeight: 600,
      }}
    >
      {label}
    </div>
  );
}

function isPackageRow(v: {
  totalVisits?: number | null;
  validityDays?: number | null;
}) {
  return (v.totalVisits ?? 0) > 1 || (v.validityDays ?? 0) > 1;
}

function PackagesModal({
  service,
  onClose,
}: {
  service: Service | null;
  onClose: () => void;
}) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingVariant, setEditingVariant] = useState<ServiceVariant | null>(
    null,
  );
  const [isPackageMode, setIsPackageMode] = useState(false);
  const [form] = Form.useForm<ServiceVariantFormValues>();
  const pricePerVisitWatch = Form.useWatch("pricePerVisit", form);
  const { data: variants = [], isLoading } = useQuery({
    queryKey: ["variants", service?.id],
    queryFn: () => listVariants(service!.id),
    enabled: Boolean(service),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["variants", service?.id] });
  };

  const saveMutation = useMutation({
    mutationFn: (values: ServiceVariantFormValues) =>
      editingVariant
        ? updateVariant(editingVariant.id, values)
        : createVariant(values),
    onSuccess: () => {
      void message.success(
        editingVariant ? "Service option updated" : "Service option created",
      );
      setDrawerOpen(false);
      setEditingVariant(null);
      form.resetFields();
      invalidate();
    },
    onError: (error: unknown) =>
      void message.error(
        getApiErrorMessage(error, "Failed to save service option"),
      ),
  });

  const toggleMutation = useMutation({
    mutationFn: toggleVariant,
    onSuccess: invalidate,
    onError: () => void message.error("Toggle failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteVariant(id),
    onSuccess: () => {
      void message.success("Service option deleted");
      invalidate();
    },
    onError: () => void message.error("Delete failed"),
  });

  const calcPpv = (
    singlePrice?: number | null,
    totalVisits?: number | null,
  ) => {
    if (singlePrice && totalVisits && totalVisits >= 2) {
      return Math.round((singlePrice / totalVisits) * 100) / 100;
    }
    return null;
  };

  const handleOptionTypeChange = (nextIsPackage: boolean) => {
    setIsPackageMode(nextIsPackage);
    if (nextIsPackage) {
      const totalVisits = form.getFieldValue("totalVisits") ?? 5;
      const validityDays = form.getFieldValue("validityDays") ?? 30;
      const singlePrice = form.getFieldValue("singlePrice");
      form.setFieldsValue({
        totalVisits,
        validityDays,
        pricePerVisit: calcPpv(singlePrice, totalVisits),
      });
    } else {
      // Switching to Single Service Option must not silently keep package
      // fields around — sending totalVisits/validityDays would make the
      // backend treat this row as a package again (isPackageRow > 1 check).
      // Same reasoning extends to the monthly tier fields below: an option
      // that's Single must not carry stale visitsPerMonth/price1Month..
      // price12Month values from a prior Package edit.
      form.setFieldsValue({
        totalVisits: null,
        validityDays: null,
        pricePerVisit: null,
        visitsPerMonth: 1,
        price1Month: null,
        price3Month: null,
        price6Month: null,
        price12Month: null,
      });
    }
  };

  const openCreate = () => {
    setEditingVariant(null);
    setIsPackageMode(false);
    form.resetFields();
    form.setFieldsValue({
      serviceId: service?.id,
      durationMinutes: service?.duration ?? 60,
      sortOrder: 0,
    });
    setDrawerOpen(true);
  };

  const openEdit = (variant: ServiceVariant) => {
    setEditingVariant(variant);
    const singlePrice = variant.singlePrice
      ? Number(variant.singlePrice)
      : null;
    const totalVisits = variant.totalVisits ?? null;
    const validityDays = variant.validityDays ?? null;
    const packageMode = isPackageRow(variant);
    setIsPackageMode(packageMode);
    form.setFieldsValue({
      serviceId: variant.serviceId,
      name: variant.name,
      description: variant.description ?? undefined,
      imageUrl: variant.imageUrl ?? undefined,
      durationMinutes: variant.durationMinutes,
      mrp: variant.mrp ? Number(variant.mrp) : null,
      singlePrice,
      sortOrder: variant.sortOrder,
      totalVisits: packageMode ? (totalVisits ?? undefined) : undefined,
      validityDays: packageMode ? (validityDays ?? undefined) : undefined,
      pricePerVisit: packageMode
        ? (calcPpv(singlePrice, totalVisits) ??
          (variant.pricePerVisit ? Number(variant.pricePerVisit) : null))
        : undefined,
      visitsPerMonth: packageMode ? (variant.visitsPerMonth ?? undefined) : undefined,
      price1Month: packageMode
        ? (variant.price1Month ? Number(variant.price1Month) : undefined)
        : undefined,
      price3Month: packageMode
        ? (variant.price3Month ? Number(variant.price3Month) : undefined)
        : undefined,
      price6Month: packageMode
        ? (variant.price6Month ? Number(variant.price6Month) : undefined)
        : undefined,
      price12Month: packageMode
        ? (variant.price12Month ? Number(variant.price12Month) : undefined)
        : undefined,
    });
    setDrawerOpen(true);
  };

  const pkgColumns: TableProps<ServiceVariant>["columns"] = [
    {
      title: "Service Option",
      render: (_, v) => (
        <Space direction="vertical" size={0}>
          <Space size={6}>
            <Text strong>{v.name}</Text>
            {isPackageRow(v) && <Tag color="purple">Package</Tag>}
          </Space>
          {v.description && (
            <Text type="secondary" style={{ fontSize: 12 }}>
              {v.description}
            </Text>
          )}
        </Space>
      ),
    },
    {
      title: "Visits / Validity",
      width: 150,
      render: (_, v) =>
        isPackageRow(v) ? (
          <Space direction="vertical" size={0}>
            <Text>{v.totalVisits} visits</Text>
            {v.validityDays && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                Valid {v.validityDays} days
              </Text>
            )}
          </Space>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: "Duration",
      dataIndex: "durationMinutes",
      width: 100,
      render: (minutes: number) => `${minutes} min`,
    },
    {
      title: "Price",
      width: 130,
      render: (_, v) => (
        <Space direction="vertical" size={0}>
          {v.singlePrice ? (
            <Text strong>₹{Number(v.singlePrice).toLocaleString("en-IN")}</Text>
          ) : (
            <Text type="secondary">—</Text>
          )}
          {v.mrp && (
            <Text delete type="secondary" style={{ fontSize: 11 }}>
              ₹{Number(v.mrp).toLocaleString("en-IN")}
            </Text>
          )}
        </Space>
      ),
    },
    {
      title: "Per Visit",
      width: 100,
      render: (_, v) =>
        isPackageRow(v) && v.pricePerVisit ? (
          <Text strong style={{ color: "var(--jf-success)" }}>
            ₹{Number(v.pricePerVisit).toLocaleString("en-IN")}
          </Text>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: "Active",
      width: 80,
      render: (_, v) => (
        <Popconfirm
          title="Toggle?"
          onConfirm={() => toggleMutation.mutate(v.id)}
        >
          <Switch checked={v.isActive} size="small" />
        </Popconfirm>
      ),
    },
    {
      title: "",
      width: 100,
      render: (_, v) => (
        <Space size={2}>
          <Button
            type="text"
            size="small"
            icon={<EditOutlined />}
            onClick={() => openEdit(v)}
          />
          <Popconfirm
            title={`Delete "${v.name}"?`}
            description="This cannot be undone."
            okText="Delete"
            okButtonProps={{ danger: true }}
            onConfirm={() => deleteMutation.mutate(v.id)}
          >
            <Button
              type="text"
              size="small"
              danger
              icon={<DeleteOutlined />}
              loading={
                deleteMutation.isPending && deleteMutation.variables === v.id
              }
            />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <>
      <Modal
        title={
          service ? `${service.name} · Service Options` : "Service Options"
        }
        open={Boolean(service)}
        onCancel={onClose}
        width={900}
        destroyOnClose
        footer={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            Add Service Option
          </Button>
        }
      >
        {variants.length === 0 && !isLoading && (
          <div style={{ textAlign: "center", padding: "40px 0" }}>
            <AppstoreOutlined
              style={{
                fontSize: 32,
                color: "var(--jf-text-muted)",
                display: "block",
                marginBottom: 12,
              }}
            />
            <Text type="secondary">
              No service options yet. Add options like 1 Ton AC, Deep Wash, or 5
              Seater Sofa.
            </Text>
          </div>
        )}
        {(variants.length > 0 || isLoading) && (
          <DataTable
            rowKey="id"
            dataSource={variants}
            loading={isLoading}
            size="small"
            columns={pkgColumns}
            pagination={false}
            onRow={(record) => ({
              onDoubleClick: () => openEdit(record),
              style: { cursor: "pointer" },
            })}
          />
        )}
      </Modal>

      <Drawer
        title={editingVariant ? "Edit Service Option" : "Add Service Option"}
        open={drawerOpen}
        width={480}
        destroyOnHidden
        onClose={() => {
          setDrawerOpen(false);
          setEditingVariant(null);
          form.resetFields();
        }}
        extra={
          <Button
            type="primary"
            loading={saveMutation.isPending}
            onClick={() => form.submit()}
          >
            {editingVariant ? "Save Changes" : "Create Option"}
          </Button>
        }
      >
        <Form
          form={form}
          layout="vertical"
          onValuesChange={(changed, all) => {
            if ("singlePrice" in changed || "totalVisits" in changed) {
              form.setFieldValue(
                "pricePerVisit",
                calcPpv(
                  all.singlePrice as number | null,
                  all.totalVisits as number | null,
                ),
              );
            }
          }}
          onFinish={(values) => saveMutation.mutate(values)}
        >
          <Form.Item name="serviceId" hidden>
            <Input />
          </Form.Item>
          <Form.Item name="pricePerVisit" hidden>
            <InputNumber />
          </Form.Item>

          <Form.Item label="Option Type" style={{ marginBottom: 20 }}>
            <Segmented
              block
              value={isPackageMode ? "package" : "single"}
              onChange={(value) => handleOptionTypeChange(value === "package")}
              options={[
                { label: "Single Service Option", value: "single" },
                { label: "Visit Package", value: "package" },
              ]}
            />
          </Form.Item>

          <Form.Item
            name="name"
            label={isPackageMode ? "Package Name" : "Option Name"}
            rules={[{ required: true, message: "Name is required" }]}
          >
            <Input
              placeholder={
                isPackageMode
                  ? "e.g. 5 Visit Package"
                  : "e.g. 1 Ton AC, Deep Wash, 5 Seater Sofa"
              }
            />
          </Form.Item>

          <Space.Compact style={{ width: "100%" }}>
            <Form.Item
              name="durationMinutes"
              label="Duration Minutes"
              style={{ width: "50%", marginRight: 8 }}
              rules={[
                { required: true, message: "Required" },
                { type: "number", min: 1, message: "Minimum 1 minute" },
              ]}
            >
              <InputNumber
                style={{ width: "100%" }}
                min={1}
                precision={0}
                placeholder="e.g. 60"
              />
            </Form.Item>
            <Form.Item
              name="sortOrder"
              label="Sort Order"
              style={{ width: "50%" }}
              initialValue={0}
            >
              <InputNumber
                style={{ width: "100%" }}
                min={0}
                precision={0}
                placeholder="e.g. 0"
              />
            </Form.Item>
          </Space.Compact>

          {isPackageMode && (
            <Space.Compact style={{ width: "100%" }}>
              <Form.Item
                name="totalVisits"
                label="Total Visits"
                style={{ width: "50%", marginRight: 8 }}
                rules={[
                  { required: true, message: "Required" },
                  { type: "number", min: 2, message: "Minimum 2 visits" },
                ]}
              >
                <InputNumber
                  style={{ width: "100%" }}
                  min={2}
                  precision={0}
                  placeholder="e.g. 5"
                />
              </Form.Item>
              <Form.Item
                name="validityDays"
                label="Validity Days"
                style={{ width: "50%" }}
                rules={[
                  { required: true, message: "Required" },
                  { type: "number", min: 1, message: "Minimum 1 day" },
                ]}
                extra="Days the package stays valid"
              >
                <InputNumber
                  style={{ width: "100%" }}
                  min={1}
                  precision={0}
                  placeholder="e.g. 30"
                />
              </Form.Item>
            </Space.Compact>
          )}

          <Space.Compact style={{ width: "100%" }}>
            <Form.Item
              name="singlePrice"
              label={
                isPackageMode ? "Total Package Price (₹)" : "Selling Price (₹)"
              }
              style={{ width: "50%", marginRight: 8 }}
              rules={[
                { required: true, message: "Required" },
                { type: "number", min: 1, message: "Must be greater than 0" },
              ]}
              extra={
                isPackageMode
                  ? "Full amount the customer pays for the whole package"
                  : "Customer-facing price for this option"
              }
            >
              <InputNumber
                style={{ width: "100%" }}
                min={1}
                step={100}
                placeholder="e.g. 6000"
              />
            </Form.Item>
            <Form.Item
              name="mrp"
              label="MRP / Crossed Price (₹)"
              style={{ width: "50%" }}
              extra="Optional — shown crossed-out"
            >
              <InputNumber
                style={{ width: "100%" }}
                min={0}
                step={100}
                placeholder="e.g. 7500"
              />
            </Form.Item>
          </Space.Compact>

          {isPackageMode &&
            (pricePerVisitWatch != null ? (
              <div
                style={{
                  marginBottom: 24,
                  padding: "12px 16px",
                  borderRadius: 12,
                  background: "rgba(22,163,74,0.08)",
                  border: "1px solid rgba(22,163,74,0.2)",
                }}
              >
                <Text strong style={{ color: "var(--jf-success)", fontSize: 16 }}>
                  ₹{(pricePerVisitWatch as number).toLocaleString("en-IN")} per
                  visit
                </Text>
                <Text
                  type="secondary"
                  style={{ display: "block", fontSize: 12, marginTop: 2 }}
                >
                  Auto-calculated: Total Package Price ÷ Total Visits
                </Text>
              </div>
            ) : (
              <div
                style={{
                  marginBottom: 24,
                  padding: "12px 16px",
                  borderRadius: 12,
                  background: "rgba(0,0,0,0.03)",
                  border: "1px dashed var(--jf-border)",
                }}
              >
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Price per visit will auto-calculate once you enter Total
                  Visits (≥ 2) and Total Package Price.
                </Text>
              </div>
            ))}

          {isPackageMode && (
            <>
              <Form.Item
                name="visitsPerMonth"
                label="Visits Per Month"
                extra="Used with the term prices below to work out how many visits a 3/6/12-month tier includes"
              >
                <InputNumber
                  style={{ width: "100%" }}
                  min={1}
                  precision={0}
                  placeholder="e.g. 4"
                />
              </Form.Item>

              <Text
                strong
                style={{ display: "block", marginBottom: 8, fontSize: 13 }}
              >
                Term-Based Pricing (optional)
              </Text>
              <Text
                type="secondary"
                style={{ display: "block", marginBottom: 12, fontSize: 12 }}
              >
                Leave any of these blank if this package isn&apos;t sold at
                that term length. Only fill in the ones you want to offer.
              </Text>
              <Space.Compact style={{ width: "100%", marginBottom: 16 }}>
                <Form.Item
                  name="price1Month"
                  label="1 Month Price (₹)"
                  style={{ width: "50%", marginRight: 8 }}
                >
                  <InputNumber
                    style={{ width: "100%" }}
                    min={0}
                    step={100}
                    placeholder="e.g. 1499"
                  />
                </Form.Item>
                <Form.Item
                  name="price3Month"
                  label="3 Month Price (₹)"
                  style={{ width: "50%" }}
                >
                  <InputNumber
                    style={{ width: "100%" }}
                    min={0}
                    step={100}
                    placeholder="e.g. 4200"
                  />
                </Form.Item>
              </Space.Compact>
              <Space.Compact style={{ width: "100%", marginBottom: 24 }}>
                <Form.Item
                  name="price6Month"
                  label="6 Month Price (₹)"
                  style={{ width: "50%", marginRight: 8 }}
                >
                  <InputNumber
                    style={{ width: "100%" }}
                    min={0}
                    step={100}
                    placeholder="e.g. 8000"
                  />
                </Form.Item>
                <Form.Item
                  name="price12Month"
                  label="12 Month Price (₹)"
                  style={{ width: "50%" }}
                >
                  <InputNumber
                    style={{ width: "100%" }}
                    min={0}
                    step={100}
                    placeholder="e.g. 15000"
                  />
                </Form.Item>
              </Space.Compact>
            </>
          )}

          <Form.Item name="description" label="Description (optional)">
            <Input.TextArea
              rows={2}
              placeholder="Short customer-facing description"
            />
          </Form.Item>

          <Form.Item
            name="imageUrl"
            label={isPackageMode ? "Package Image" : "Option Image"}
            extra="Shown wherever this option is presented in the customer app."
          >
            <ImageUploadField
              helperText="Customer app expects a square 1:1 image."
              onUpload={(file) => uploadCatalogImage(file, "catalog/variants")}
              recommendedRatio="1:1"
              recommendedSize="1024 x 1024"
              previewWidth={180}
              previewHeight={180}
              emptyLabel={isPackageMode ? "Package image" : "Option image"}
            />
          </Form.Item>
        </Form>
      </Drawer>
    </>
  );
}
