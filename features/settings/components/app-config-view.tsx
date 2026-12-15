"use client";

import { PRODUCT_NAME } from "@/constants/product";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { FormInstance } from "antd";
import type { TextAreaRef } from "antd/es/input/TextArea";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  ColorPicker,
  Empty,
  Form,
  Image,
  Input,
  InputNumber,
  Row,
  Select,
  Space,
  Spin,
  Switch,
  Table,
  Tabs,
  Tag,
  TimePicker,
  Typography,
} from "antd";
import {
  ClockCircleOutlined,
  ContactsOutlined,
  DollarOutlined,
  FileTextOutlined,
  GiftOutlined,
  GlobalOutlined,
  MobileOutlined,
  PhoneOutlined,
  PlusOutlined,
  SaveOutlined,
  SettingOutlined,
  TeamOutlined,
  UploadOutlined,
  UserOutlined,
  DeleteOutlined,
} from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import ReactMarkdown from "react-markdown";
import { useAllowedTabs } from "@/features/access/hooks/use-access";
import { ImageUploadField } from "@/components/media/image-upload-field";
import { MultiSelect } from "@/components/shared/multi-select";
import {
  listSettings,
  saveSettings,
  uploadSettingsImage,
  uploadSettingsMedia,
  type AppSettingRow,
} from "../services/settings-service";
import { listGroups, listActiveCategories, listServices, uploadCatalogAudio } from "@/features/catalog/services/catalog-service";
import type { ServiceGroup, Category, Service } from "@/features/catalog/types";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { useAuthStore } from "@/stores/auth-store";
import { listActiveCities, listActiveHubs } from "@/features/master/services/master-service";
import type { CityRecord, HubRecord } from "@/features/master/types";

const { Title, Text, Paragraph } = Typography;
const { TextArea } = Input;

const WEEKDAYS = [
  { value: "MON", label: "Monday" },
  { value: "TUE", label: "Tuesday" },
  { value: "WED", label: "Wednesday" },
  { value: "THU", label: "Thursday" },
  { value: "FRI", label: "Friday" },
  { value: "SAT", label: "Saturday" },
  { value: "SUN", label: "Sunday" },
];

const CONTENT_CATEGORIES = new Set([
  "content",
  "heroContent",
  "customerContent",
]);
const LONG_CONTENT_FIELDS = new Set([
  "termsAndConditions",
  "privacyPolicy",
  "aboutUs",
]);
const CUSTOMER_SCREEN_TAB_ORDER = [
  "home",
  "blog",
  "profile",
  "terms",
  "privacy",
  "other",
] as const;
const CUSTOMER_HOME_BANNER_LIST_KEY = "customerContent.homeBannerImageUrls";
const CUSTOMER_HOME_SPOTLIGHT_LIST_KEY =
  "customerContent.homeSpotlightImageUrls";
const CUSTOMER_HOME_REVIEW_REELS_KEY = "customerContent.homeReviewReels";
const CUSTOMER_HOME_OFFER_LIST_KEY = "customerContent.homeOfferImageUrls";
const CUSTOMER_HOME_REFERRAL_LIST_KEY = "customerContent.homeReferralImageUrls";
const CUSTOMER_HOME_MOST_BOOKED_KEY = "customerContent.homeMostBookedItems";
const CUSTOMER_HOME_SEARCH_PLACEHOLDERS_KEY =
  "customerContent.homeSearchPlaceholders";
const CUSTOMER_HOME_HEADER_COLOR_KEY = "customerContent.homeHeaderColor";
const CUSTOMER_HOME_SERVICES_TITLE_KEY = "customerContent.homeServicesTitle";
const CUSTOMER_HOME_MOST_BOOKED_TITLE_KEY =
  "customerContent.homeMostBookedTitle";
const CUSTOMER_HOME_SPOTLIGHT_TITLE_KEY =
  "customerContent.homeSpotlightTitle";
const CUSTOMER_HOME_REVIEW_TITLE_KEY = "customerContent.homeReviewTitle";
const CUSTOMER_HOME_OFFERS_TITLE_KEY = "customerContent.homeOffersTitle";
const CUSTOMER_HOME_SECTION_TITLE_KEYS = [
  CUSTOMER_HOME_SERVICES_TITLE_KEY,
  CUSTOMER_HOME_MOST_BOOKED_TITLE_KEY,
  CUSTOMER_HOME_SPOTLIGHT_TITLE_KEY,
  CUSTOMER_HOME_REVIEW_TITLE_KEY,
  CUSTOMER_HOME_OFFERS_TITLE_KEY,
] as const;
const CUSTOMER_BLOG_POSTS_KEY = "customerContent.blogPosts";
const CUSTOMER_ABOUT_SECTIONS_KEY = "customerContent.aboutPageSections";
const CUSTOMER_HOME_BANNER_LEGACY_KEYS = [
  "customerContent.homeBanner1ImageUrl",
  "customerContent.homeBanner2ImageUrl",
  "customerContent.homeBanner3ImageUrl",
] as const;
const CUSTOMER_HOME_MEDIA_KEYS = new Set([
  CUSTOMER_HOME_BANNER_LIST_KEY,
  CUSTOMER_HOME_SPOTLIGHT_LIST_KEY,
  CUSTOMER_HOME_REVIEW_REELS_KEY,
  CUSTOMER_HOME_OFFER_LIST_KEY,
  CUSTOMER_HOME_REFERRAL_LIST_KEY,
  CUSTOMER_HOME_MOST_BOOKED_KEY,
  CUSTOMER_HOME_SEARCH_PLACEHOLDERS_KEY,
  CUSTOMER_BLOG_POSTS_KEY,
  CUSTOMER_ABOUT_SECTIONS_KEY,
]);
const HERO_PAY_SETTING_KEYS = new Set(["heroContent.commissionEnabled"]);

const HERO_TRACKING_SETTING_KEYS = new Set([
  "heroContent.trackingUpdateIntervalSeconds",
]);
// The duty notification's words are edited with every other notification, in
// Admin → Social Posts → Push Notifications → Heroes.
const HERO_TRACKING_TEXT_KEYS = new Set([
  "heroContent.trackingNotificationEnabled",
  "heroContent.trackingNotificationTitle",
  "heroContent.trackingNotificationBody",
  "heroContent.trackingNotificationChannelName",
]);
const SETTING_DESCRIPTIONS: Record<string, string> = {
  "heroApp.minBuildNumber":
    "The build number after the + in the version (1.0.3+1019 → 1019). Heroes on an older build must update before they can take jobs. 0 = no forced update.",
  "customerApp.minBuildNumber":
    "The build number after the + in the version (1.1.5+1012 → 1012). Customers on an older build must update before they can book. 0 = no forced update.",
  "booking.sameDayEnabled":
    "When enabled, today may appear in the next four bookable dates until the configured cutoff time.",
  "booking.bufferMinutes":
    "Minimum gap between consecutive hero bookings. Includes travel + preparation time.",
  "booking.arrivalRadiusMeters":
    "How close a hero must get before the app lets them mark arrived. A phone’s GPS is rarely better than 20–30m, and is worse in a gated society or a tall building — too small a figure leaves a hero standing at the door unable to proceed. Too large lets one be marked arrived from the next street.",
  "booking.autoAssignEnabled":
    "On: every waiting booking is offered to the nearest free hero at the right time — one job at a time per hero, earliest slot first, the next nearest if they decline. Off: nothing new is offered and every booking waits to be assigned by hand. Turn it off if something goes wrong; assigning by hand keeps working either way.",
  "team.dispatchEnabled":
    "On: jobs are offered only to two-hero day teams — to the team's lead, and the partner goes on every job the lead accepts. A hero with no team is offered nothing; heroes switched off for teams (the early-morning car wash) are offered work alone as before. Turn it on only once the hero app that makes teams has reached every hero. Teams are seen and made under Heroes → Hero Team.",
  "booking.autoAssignArriveEarlyMinutes":
    "How many minutes before the slot the hero should be at the door. The offer goes out early enough for this, plus their travel time and the time to answer.",
  "booking.autoAssignAcceptSeconds":
    "How long the booking rings on a hero's phone before it moves on to the next nearest hero.",
  "booking.autoAssignMaxLeadMinutes":
    "However far the hero, a booking is never offered earlier than this before its slot, so a hero is not holding a job hours ahead.",
  "booking.autoAssignLateGraceMinutes":
    "If nobody has taken a booking by its slot, keep trying for this long, then stop and leave it for the office to assign by hand.",
  "booking.autoAssignRetryPauseMinutes":
    "When a hero lets an offer ring out without answering, they are not offered that same booking again for this long — the next nearest hero is tried first, so nobody's phone rings every minute. 0 asks them again straight away. A hero who declines is never offered that booking again. Assigning by hand follows the same pause.",
  "booking.onlinePaymentDiscountEnabled":
    "Takes a fixed amount off when the customer chooses to pay online. Off until you turn it on — this is real money coming off a real booking. Cash bookings are never affected.",
  "booking.onlinePaymentDiscountAmount":
    "How much comes off. Never more than the booking is worth, so a discount larger than the job simply makes it free rather than negative.",
  "booking.onlinePaymentDiscountMinCart":
    "The smallest booking that earns the discount, measured before GST — the price the customer saw against the service. Without one, ₹100 comes off a ₹105 job. Set it to 0 to give the discount on every online booking.",
  "booking.newBookingSoundEnabled":
    "Rings on every dashboard, wherever the person is in it. Browsers only allow it after the page has been clicked once.",
  "support.newMessageSoundEnabled":
    "Rings when a customer or hero writes into Support Chat, wherever the person is in the dashboard. Browsers only allow it after the page has been clicked once.",
  "notifications.bookingRescheduleTitle":
    "Sent to customer when hero accepts a future-date booking",
  "notifications.bookingRescheduleBody":
    "Use plain text. Shown when booking date is tomorrow or later.",
};

const CATEGORY_META: Record<
  string,
  { title: string; icon: React.ReactNode; description: string; summary?: string }
> = {
  content: {
    summary: "Terms, privacy and about text",
    title: "Content",
    icon: <FileTextOutlined />,
    description:
      "Long-form text shown inside the hero app (T&C, Privacy, About).",
  },
  heroContent: {
    summary: "Location sharing, pay and hero app content",
    title: "Hero App",
    icon: <UserOutlined />,
    description:
      "Configure the on-duty tracking notification and content shown in the hero app.",
  },

  customerContent: {
    summary: "Banners, reels and screens in the customer app",
    title: "Customer",
    icon: <TeamOutlined />,
    description:
      "Customer-app content grouped by screen so banners and legal pages are easier to manage.",
  },
  splash: {
    summary: "The opening poster of each app",
    title: "Splash screens",
    icon: <MobileOutlined />,
    description:
      "The animated poster each app opens with. Upload one for the customer app and one for the hero app; leave one empty to keep the poster built into that app.",
  },
  websiteContent: {
    summary: "The wide header for the customer website",
    title: "Website",
    icon: <GlobalOutlined />,
    description:
      "The customer website runs the customer app in a browser, so it already uses the pictures on the Customer tab. Only the home header needs a second version, because a page is far wider than a phone. Everything else is listed below so you can see it needs nothing.",
  },
  support: {
    summary: "Phone numbers and email for help",
    title: "Support",
    icon: <PhoneOutlined />,
    description: "Phone numbers and email shown on the hero Help screen.",
  },
  schedule: {
    summary: "Shift timings and weekly offs",
    title: "Work Schedule",
    icon: <ClockCircleOutlined />,
    description:
      "Daily shift timings and weekly off days that apply to all heroes.",
  },
  lunch: {
    summary: "Lunch length and window",
    title: "Lunch Break",
    icon: <ClockCircleOutlined />,
    description: "How long a hero can take for lunch and the allowed window.",
  },
  booking: {
    summary: "Cutoffs, dispatch, arrival and discounts",
    title: "Booking",
    icon: <ClockCircleOutlined />,
    description: "Business-hours cutoff — customers can't start a new booking after this time.",
  },
  wallet: {
    summary: "Wallet spending and Refer & Earn",
    title: "Wallet & Referral",
    icon: <GiftOutlined />,
    description:
      "The customer wallet, and the Refer & Earn rewards for customers and for heroes. Pick Customer or Hero below.",
  },
  incentives: {
    summary: "Bonus tiers on the hero home",
    title: "Incentives",
    icon: <DollarOutlined />,
    description: "Cycle-based bonus tiers shown on the hero home screen.",
  },
  notifications: {
    summary: "Automatic notifications on or off",
    title: "Notifications",
    icon: <ContactsOutlined />,
    description: "Toggle which automatic notifications go out.",
  },
  app: {
    summary: "Force customers and heroes to update",
    title: "App Updates",
    icon: <MobileOutlined />,
    description:
      "Force an update: a phone running an older build than the one set here opens on an \"Update to continue\" screen with a button to the Play Store. 0 blocks nobody. Raise it only after the new build shows an Update button in the Play Store, and the app picks it up the next time it is opened.",
  },
};

interface AppConfigViewProps {
  /** Restrict to specific categories. Omit to show all. */
  categories?: string[];
  pageTitle?: string;
  pageSubtitle?: string;
  permissionSectionKey?: string;
}

export function AppConfigView({
  categories: only,
  pageTitle,
  pageSubtitle,
  permissionSectionKey,
}: AppConfigViewProps = {}) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["app-settings"],
    queryFn: listSettings,
  });

  const categoryTabs = useMemo(() => {
    const map = new Map<string, AppSettingRow[]>();
    for (const r of rows) {
      if (only && !only.includes(r.category)) continue;
      if (!map.has(r.category)) map.set(r.category, []);
      map.get(r.category)!.push(r);
    }
    // Preserve `only` order if provided
    const keys = only ?? [...map.keys()];
    return keys
      .filter((k) => map.has(k))
      .map((k) => ({ key: k, list: map.get(k)! }));
  }, [rows, only]);
  const allowedCategoryTabs = useAllowedTabs(
    permissionSectionKey,
    categoryTabs,
  );
  const [activeKey, setActiveKey] = useState<string | null>(null);

  const saveMut = useMutation({
    mutationFn: (updates: { key: string; value: string }[]) =>
      saveSettings(updates),
    onSuccess: () => {
      void message.success("Settings saved");
      void qc.invalidateQueries({ queryKey: ["app-settings"] });
    },
    onError: () => void message.error("Failed to save"),
  });

  if (isLoading)
    return (
      <div style={{ textAlign: "center", padding: 80 }}>
        <Spin size="large" />
      </div>
    );
  if (allowedCategoryTabs.length === 0)
    return <Empty description="No settings in this section yet" />;

  const active =
    allowedCategoryTabs.find((c) => c.key === activeKey) ?? allowedCategoryTabs[0]!;
  const showNav = allowedCategoryTabs.length > 1;

  return (
    <div className="st-page">
      {(pageTitle || pageSubtitle) && (
        <div className="st-page-head">
          {pageTitle && <h1>{pageTitle}</h1>}
          {pageSubtitle && <p>{pageSubtitle}</p>}
        </div>
      )}
      <div className="st-layout" style={showNav ? undefined : { gridTemplateColumns: "minmax(0, 1fr)" }}>
        {showNav && (
          <nav className="st-nav" aria-label="Settings sections">
            {allowedCategoryTabs.map((c) => {
              const meta = CATEGORY_META[c.key];
              return (
                <button
                  key={c.key}
                  type="button"
                  className={`st-nav-item${c.key === active.key ? " is-active" : ""}`}
                  aria-current={c.key === active.key ? "page" : undefined}
                  onClick={() => setActiveKey(c.key)}
                >
                  <span className="st-nav-icon">{meta?.icon ?? <SettingOutlined />}</span>
                  <span className="st-nav-text">
                    <span className="st-nav-title">{meta?.title ?? c.key}</span>
                    {meta?.summary && <span className="st-nav-desc">{meta.summary}</span>}
                  </span>
                </button>
              );
            })}
          </nav>
        )}
        <CategorySection
          // Keyed so each section keeps its own form and starts clean.
          key={active.key}
          category={active.key}
          rows={active.list}
          onSave={(updates) => saveMut.mutate(updates)}
          saving={saveMut.isPending}
          saved={saveMut.isSuccess}
        />
      </div>
    </div>
  );
}

// ── Per-category form ──────────────────────────────────────────────────

function CategorySection({
  category,
  rows,
  onSave,
  saving,
  saved,
}: {
  category: string;
  rows: AppSettingRow[];
  onSave: (updates: { key: string; value: string }[]) => void;
  saving: boolean;
  /** The last save went through; the next refetch of rows clears "unsaved". */
  saved?: boolean;
}) {
  const [form] = Form.useForm();
  const [editedRows, setEditedRows] = useState<AppSettingRow[]>();
  const dirty = editedRows === rows;
  const [activeCustomerTab, setActiveCustomerTab] = useState<string>("home");
  const customerTabs = useMemo(() => buildCustomerScreenTabs(rows), [rows]);
  const { data: serviceGroups = [] } = useQuery({
    queryKey: ["catalog-groups", "settings-customer-reels"],
    queryFn: () => listGroups(null),
    enabled: category === "customerContent",
  });
  const { data: customerCities = [] } = useQuery({
    // Customer content is aimed at cities and hubs that are on.
    queryKey: ["settings-customer-cities", "active"],
    queryFn: () => listActiveCities(),
    enabled: category === "customerContent",
  });
  const { data: customerHubs = [] } = useQuery({
    queryKey: ["settings-customer-hubs", "active"],
    queryFn: () => listActiveHubs(),
    enabled: category === "customerContent",
  });

  const loadFromRows = useCallback(() => {
    for (const r of rows) {
      form.setFieldValue([r.key], uiValue(r));
    }
    if (category === "customerContent") {
      form.setFieldValue(
        [CUSTOMER_HOME_BANNER_LIST_KEY],
        getCustomerHomeBannerUrls(rows),
      );
      form.setFieldValue(
        [CUSTOMER_HOME_SPOTLIGHT_LIST_KEY],
        getJsonArraySetting(rows, CUSTOMER_HOME_SPOTLIGHT_LIST_KEY),
      );
      form.setFieldValue(
        [CUSTOMER_HOME_REVIEW_REELS_KEY],
        getJsonArraySetting(rows, CUSTOMER_HOME_REVIEW_REELS_KEY),
      );
      form.setFieldValue(
        [CUSTOMER_HOME_OFFER_LIST_KEY],
        getJsonArraySetting(rows, CUSTOMER_HOME_OFFER_LIST_KEY),
      );
      form.setFieldValue(
        [CUSTOMER_HOME_REFERRAL_LIST_KEY],
        getJsonArraySetting(rows, CUSTOMER_HOME_REFERRAL_LIST_KEY),
      );
      form.setFieldValue(
        [CUSTOMER_HOME_MOST_BOOKED_KEY],
        getJsonArraySetting(rows, CUSTOMER_HOME_MOST_BOOKED_KEY),
      );
      form.setFieldValue(
        [CUSTOMER_HOME_SEARCH_PLACEHOLDERS_KEY],
        getJsonArraySetting(rows, CUSTOMER_HOME_SEARCH_PLACEHOLDERS_KEY),
      );
    }
  }, [category, form, rows]);

  useEffect(loadFromRows, [loadFromRows]);

  const handleFinish = () => {
    const updates: { key: string; value: string }[] = [];
    for (const r of rows) {
      if (isCustomerHomeMediaSettingKey(r.key)) {
        continue;
      }
      const raw = form.getFieldValue([r.key]);
      updates.push({ key: r.key, value: serialize(r, raw) });
    }

    if (category === "customerContent") {
      const bannerItems = normalizeHomeMediaItems(
        form.getFieldValue([CUSTOMER_HOME_BANNER_LIST_KEY]),
      );
      const bannerUrls = bannerItems.map((item) => item.url);
      const bannerRow = rows.find(
        (row) => row.key === CUSTOMER_HOME_BANNER_LIST_KEY,
      );
      if (bannerRow) {
        updates.push({
          key: bannerRow.key,
          value: JSON.stringify(bannerItems),
        });
      }
      for (const [index, key] of CUSTOMER_HOME_BANNER_LEGACY_KEYS.entries()) {
        if (rows.some((row) => row.key === key)) {
          updates.push({ key, value: bannerUrls[index] ?? "" });
        }
      }
      for (const key of [
        CUSTOMER_HOME_SPOTLIGHT_LIST_KEY,
        CUSTOMER_HOME_REVIEW_REELS_KEY,
        CUSTOMER_HOME_OFFER_LIST_KEY,
        CUSTOMER_HOME_REFERRAL_LIST_KEY,
        CUSTOMER_HOME_MOST_BOOKED_KEY,
        CUSTOMER_HOME_SEARCH_PLACEHOLDERS_KEY,
        CUSTOMER_BLOG_POSTS_KEY,
        CUSTOMER_ABOUT_SECTIONS_KEY,
      ]) {
        if (rows.some((row) => row.key === key)) {
          updates.push({
            key,
            value: JSON.stringify(
              sanitizeCustomerListSetting(key, form.getFieldValue([key])),
            ),
          });
        }
      }
    }

    onSave(updates);
  };

  const saveCustomerSection = (keys: string[]) => {
    const updates: { key: string; value: string }[] = [];

    for (const key of keys) {
      if (key === CUSTOMER_HOME_BANNER_LIST_KEY) {
        const bannerItems = normalizeHomeMediaItems(
          form.getFieldValue([CUSTOMER_HOME_BANNER_LIST_KEY]),
        );
        const bannerUrls = bannerItems.map((item) => item.url);
        const bannerRow = rows.find(
          (row) => row.key === CUSTOMER_HOME_BANNER_LIST_KEY,
        );
        if (bannerRow) {
          updates.push({
            key: bannerRow.key,
            value: JSON.stringify(bannerItems),
          });
        }
        for (const [index, legacyKey] of CUSTOMER_HOME_BANNER_LEGACY_KEYS.entries()) {
          if (rows.some((row) => row.key === legacyKey)) {
            updates.push({ key: legacyKey, value: bannerUrls[index] ?? "" });
          }
        }
        continue;
      }

      const row = rows.find((item) => item.key === key);
      if (!row) continue;
      const raw = form.getFieldValue([key]);
      updates.push({
        key,
        value:
          row.type === "JSON"
            ? JSON.stringify(sanitizeCustomerListSetting(key, raw))
            : serialize(row, raw),
      });
    }

    if (updates.length > 0) onSave(updates);
  };

  const activeCustomerScreen =
    category === "customerContent"
      ? (customerTabs.find((tab) => tab.key === activeCustomerTab) ??
        customerTabs[0])
      : null;

  const meta = CATEGORY_META[category];
  // Plain lists of settings get a card of their own; the sections built from
  // their own cards (Hero, Wallet, Website, Customer) bring theirs.
  const plainList = !["customerContent", "heroContent", "websiteContent", "splash", "wallet"].includes(category);

  return (
    <section className="st-panel">
      <header className="st-panel-head">
        <span className="st-panel-icon">{meta?.icon ?? <SettingOutlined />}</span>
        <div>
          <h2 className="st-panel-title">{meta?.title ?? category}</h2>
          {meta?.description && <p className="st-panel-desc">{meta.description}</p>}
        </div>
      </header>
      <Form
        form={form}
        layout="vertical"
        onFinish={handleFinish}
        onValuesChange={() => setEditedRows(rows)}
        requiredMark={false}
      >
        {category === "customerContent" ? (
          <>
            <Tabs
              className="st-subnav"
              activeKey={activeCustomerScreen?.key}
              onChange={setActiveCustomerTab}
              items={customerTabs.map((tab) => ({
                key: tab.key,
                label: tab.label,
              }))}
            />
            {activeCustomerScreen && (
              <>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: 16,
                    marginBottom: 18,
                    flexWrap: "wrap",
                  }}
                >
                  <Paragraph
                    type="secondary"
                    style={{ margin: 0, maxWidth: 760 }}
                  >
                    {activeCustomerScreen.description}
                  </Paragraph>
                  <Button
                    type="primary"
                    htmlType="submit"
                    icon={<SaveOutlined />}
                    loading={saving}
                  >
                    Save {activeCustomerScreen.label}
                  </Button>
                </div>
                {renderCustomerScreenRows(
                  activeCustomerScreen.key,
                  activeCustomerScreen.rows,
                  serviceGroups,
                  customerCities,
                  customerHubs,
                  saveCustomerSection,
                  saving,
                )}
              </>
            )}
          </>
        ) : category === "heroContent" ? (
          <HeroContentSettings rows={rows} />
        ) : category === "websiteContent" ? (
          <WebsiteSettings />
        ) : category === "splash" ? (
          <SplashSettings />
        ) : category === "wallet" ? (
          <WalletSettings rows={rows} form={form} />
        ) : plainList ? (
          <div className="st-group">
            <div className="st-group-body">
              <SettingRows rows={rows} />
            </div>
          </div>
        ) : null}
        {category !== "customerContent" && (
          <div className={`st-savebar${dirty ? " is-dirty" : ""}`}>
            <span className="st-savebar-state">
              <span className="st-savebar-dot" />
              {dirty ? "Unsaved changes" : saved ? "All changes saved" : "No changes"}
            </span>
            <Space>
              <Button disabled={!dirty || saving} onClick={() => { loadFromRows(); setEditedRows(undefined); }}>
                Discard
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                icon={<SaveOutlined />}
                loading={saving}
                disabled={!dirty}
              >
                Save changes
              </Button>
            </Space>
          </div>
        )}
      </Form>
    </section>
  );
}

/** A colour as "#RRGGBB", or empty for "the app's own". */
function SplashColorField({ value, onChange }: { value?: string; onChange?: (value: string) => void }) {
  return (
    <Space>
      <ColorPicker
        value={value || "#470066"}
        disabledAlpha
        showText
        onChangeComplete={(color) => onChange?.(color.toHexString().toUpperCase())}
      />
      {value ? <Button onClick={() => onChange?.("")}>Use the app&apos;s own</Button> : <Text type="secondary">Using the app&apos;s own colour</Text>}
    </Space>
  );
}

/** The poster as it lands on a tall phone, with the colour behind it. */
function SplashPhonePreview({ url, background, empty }: { url?: string; background?: string; empty: string }) {
  return (
    <div
      style={{
        width: 135,
        aspectRatio: "9 / 20",
        borderRadius: 18,
        border: "3px solid var(--jf-border)",
        background: background || "var(--jf-surface-muted)",
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flex: "none",
      }}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="Splash screen preview" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
      ) : (
        <Text type="secondary" style={{ fontSize: 11, textAlign: "center", padding: 8 }}>
          {empty}
        </Text>
      )}
    </div>
  );
}

function SplashCard({
  title,
  mediaKey,
  colorKey,
  scope,
  behaviour,
}: {
  title: string;
  mediaKey: string;
  colorKey: string;
  scope: string;
  behaviour: string;
}) {
  const url = Form.useWatch([mediaKey]) as string | undefined;
  const background = Form.useWatch([colorKey]) as string | undefined;
  return (
    <Card size="small" title={title} style={{ marginBottom: 20, background: "var(--ant-color-fill-quaternary)" }}>
      <div style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "flex-start" }}>
        <SplashPhonePreview url={url} background={background} empty="The poster built into the app" />
        <div style={{ flex: 1, minWidth: 280 }}>
          <Paragraph style={{ marginBottom: 6 }}>
            <Text strong>Size to make it: 720 x 1600 px (ratio 9 : 20).</Text>
          </Paragraph>
          <Paragraph type="secondary" style={{ marginBottom: 14 }}>
            That is a tall phone screen. A 1080 x 2400 poster has the same shape and is sharper. A poster of another
            shape is fitted whole, never cropped, and the colour below fills the space around it. {behaviour}
          </Paragraph>
          <Form.Item name={[mediaKey]} noStyle>
            <ImageUploadField
              onUpload={async (file) => (await uploadSettingsMedia(file, scope)).mediaUrl}
              accept="image/webp,image/png,image/jpeg"
              recommendedRatio="9 : 20"
              recommendedSize="720 x 1600"
              hidePreview
              helperText="Animated WebP (best), or a still PNG or JPG. GIF is not supported. There is no limit on file size."
            />
          </Form.Item>
          <div style={{ marginTop: 14 }}>
            <Text strong style={{ display: "block", marginBottom: 6 }}>
              Background colour
            </Text>
            <Form.Item name={[colorKey]} noStyle>
              <SplashColorField />
            </Form.Item>
          </div>
        </div>
      </div>
    </Card>
  );
}

/**
 * The opening poster of each app.
 *
 * The apps keep a copy on the phone, so a new poster is downloaded the first
 * time the app is opened after it is saved and shown from the next opening.
 */
function SplashSettings() {
  return (
    <>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 20 }}
        message="When a new poster shows up"
        description="A phone downloads the new poster the first time the app is opened after you save, and shows it from the next time the app is opened. Phones on an older version of the app keep the poster built into it. The plain colour a phone shows for a moment before the app starts is part of the app and cannot be changed here."
      />
      <SplashCard
        title="Customer app"
        mediaKey="splash.customerMediaUrl"
        colorKey="splash.customerBackground"
        scope="settings/splash-customer"
        behaviour="The customer app plays it once, then holds the last frame for about a second before the app opens."
      />
      <SplashCard
        title="Hero app"
        mediaKey="splash.heroMediaUrl"
        colorKey="splash.heroBackground"
        scope="settings/splash-hero"
        behaviour="The hero app plays it on a loop for about three seconds before the app opens."
      />
    </>
  );
}

/** Every picture the website shows, and where each one is uploaded. */
const WEBSITE_IMAGE_REFERENCE: {
  section: string;
  where: string;
  ratio: string;
  size: string;
  note: string;
}[] = [
  {
    section: "Home header",
    where: "Website tab (above)",
    ratio: "2.8 : 1",
    size: "2480 x 880",
    note: "The only picture the website needs of its own. It can also be an MP4 or WebM video (muted, on a loop). A page draws the header 1240 wide and 440 tall, so the phone banner is cropped top and bottom.",
  },
  {
    section: "Home header (phone)",
    where: "Customer → Home → Home header media",
    ratio: "9 : 8",
    size: "1600 x 1422",
    note: "Still used by the apps, and by the website whenever the wide header above is left empty.",
  },
  {
    section: "Most booked cards",
    where: "Customer → Home → Most booked services",
    ratio: "16 : 10",
    size: "1600 x 1000",
    note: "Cards. Same shape on a page as on a phone — nothing to re-upload.",
  },
  {
    section: "Spotlight",
    where: "Customer → Home → Spotlight images",
    ratio: "5 : 3",
    size: "1500 x 900",
    note: "Cards. Same shape on a page as on a phone.",
  },
  {
    section: "Offers for You",
    where: "Customer → Home → Offers for You images",
    ratio: "1 : 1",
    size: "1200 x 1200",
    note: "Cards. Same shape on a page as on a phone.",
  },
  {
    section: "Referral banner",
    where: "Customer → Home → Referral images",
    ratio: "2 : 1",
    size: "1600 x 800",
    note: "Sits in a column of its own on a page, at the same 2:1.",
  },
  {
    section: "Customer review reels",
    where: "Customer → Home → Customer review reels",
    ratio: "9 : 16",
    size: "1080 x 1920",
    note: "Video and thumbnail. Played in the same portrait card on a page.",
  },
  {
    section: "Service group banner",
    where: "Catalog → Service groups → Banner Image (website)",
    ratio: "10 : 3",
    size: "2400 x 720",
    note: "The group page's own wide banner. A page allows 360 points of height, so the 5:3 banner beside it loses two thirds of itself to the crop. Left empty, that is what happens.",
  },
  {
    section: "Service category banner",
    where: "Catalog → Categories → Banner Image (website)",
    ratio: "10 : 3",
    size: "2400 x 720",
    note: "Same again, for a category page.",
  },
];

/**
 * The website's own settings.
 *
 * There is one of them, and the table below is most of the point: the usual
 * question is "which pictures does the website need?", and the honest answer
 * is "one, and here is where every other one already lives". Listing the
 * sections that need nothing is what stops the same image being uploaded
 * twice in two shapes.
 */
function WebsiteSettings() {
  return (
    <>
      <Card
        size="small"
        title="Home header (wide)"
        style={{
          marginBottom: 20,
          background: "var(--ant-color-fill-quaternary)",
        }}
      >
        <Paragraph type="secondary" style={{ marginBottom: 14 }}>
          Shown at the top of the customer website on a laptop-wide
          browser window, in place of the phone header. Upload at{" "}
          <Text strong>2480 x 880</Text> (2.8:1) — the page draws it at 1240 x
          440, so that is the retina size. Keep the wordmark and any text in
          the middle third: the location picker and the search bar sit over the
          upper part, and the very edges are trimmed on narrower windows.
        </Paragraph>
        <Paragraph type="secondary" style={{ marginBottom: 14 }}>
          A video works too: MP4 or WebM at the same 2480 x 880, up to 50 MB.
          It plays muted and on a loop, so keep it short — a few seconds that
          loop cleanly — and keep any text still and in the middle third.
        </Paragraph>
        <Paragraph type="secondary" style={{ marginBottom: 14 }}>
          Leave it empty and the website keeps using the Customer tab&apos;s
          header image, cropped top and bottom to fit the page.
        </Paragraph>
        <Form.Item name={["websiteContent.homeHeaderImageUrl"]} noStyle>
          <ImageUploadField
            allowVideo
            onUpload={(file) =>
              uploadSettingsMedia(file, "settings/website-home-header").then(
                (media) => media.mediaUrl,
              )
            }
            recommendedRatio="2.8 : 1"
            recommendedSize="2480 x 880 (image) · 1920 x 686 (video)"
            previewWidth={420}
            previewHeight={149}
            emptyLabel="No wide header yet"
          />
        </Form.Item>
      </Card>

      <Card size="small" title="Where every website picture comes from">
        <Table
          size="small"
          pagination={false}
          rowKey="section"
          dataSource={WEBSITE_IMAGE_REFERENCE}
          columns={[
            {
              title: "Section",
              dataIndex: "section",
              width: 200,
              render: (value: string) => <Text strong>{value}</Text>,
            },
            { title: "Uploaded in", dataIndex: "where", width: 260 },
            { title: "Ratio", dataIndex: "ratio", width: 100 },
            {
              title: "Size (px)",
              dataIndex: "size",
              width: 130,
              render: (value: string) => <Text code>{value}</Text>,
            },
            {
              title: "Notes",
              dataIndex: "note",
              render: (value: string) => (
                <Text type="secondary">{value}</Text>
              ),
            },
          ]}
        />
      </Card>
    </>
  );
}

function HeroContentSettings({ rows }: { rows: AppSettingRow[] }) {
  const trackingRows = rows.filter((row) =>
    HERO_TRACKING_SETTING_KEYS.has(row.key),
  );
  const payRows = rows.filter((row) => HERO_PAY_SETTING_KEYS.has(row.key));
  const contentRows = rows.filter(
    (row) =>
      !HERO_TRACKING_SETTING_KEYS.has(row.key) &&
      !HERO_TRACKING_TEXT_KEYS.has(row.key) &&
      !HERO_PAY_SETTING_KEYS.has(row.key),
  );

  return (
    <>
      <Card
        size="small"
        title="On-duty location sharing"
        style={{ marginBottom: 20, background: "var(--ant-color-fill-quaternary)" }}
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="The on-duty notification's words moved"
          description="Its title, message and switch are now with every other notification, in Admin → Social Posts → Push Notifications → Heroes → Automatic notifications."
        />
        <SettingRows rows={trackingRows} />
      </Card>
      {payRows.length > 0 && (
        <Card
          size="small"
          title="Hero pay"
          style={{ marginBottom: 20, background: "var(--ant-color-fill-quaternary)" }}
        >
          <Paragraph type="secondary" style={{ marginTop: 0 }}>
            Salary always shows in the hero app. Turn this on only if heroes
            here are actually paid commission on top of it — otherwise a new
            hero sees a figure nobody intends to pay. Each hero&rsquo;s own
            percentage is set in HR Admin &rsaquo; Payroll and Policies.
          </Paragraph>
          <SettingRows rows={payRows} />
        </Card>
      )}
      {contentRows.length > 0 && (
        <Card size="small" title="Hero app content">
          <SettingRows rows={contentRows} />
        </Card>
      )}
    </>
  );
}

const WALLET_KEYS = {
  enabled: "wallet.enabled",
  maxRedemptionPercentage: "wallet.maxRedemptionPercentage",
  bookingRewardEnabled: "wallet.bookingRewardEnabled",
  bookingRewardAmount: "wallet.bookingRewardAmount",
  signupRewardEnabled: "wallet.signupRewardEnabled",
  signupRewardAmount: "wallet.signupRewardAmount",
  referralEnabled: "wallet.referralEnabled",
  referrerAmount: "wallet.referrerAmount",
  referredAmount: "wallet.referredAmount",
} as const;

const HERO_REFERRAL_KEYS = {
  enabled: "heroReferral.enabled",
  referrerAmount: "heroReferral.referrerAmount",
  referredAmount: "heroReferral.referredAmount",
} as const;

/**
 * Everything that puts money in a customer's wallet, and what they may spend
 * it on, in one place.
 *
 * It used to be two screens. Jiffit Coins had its own tab with its own master
 * switch, its own referral switch and a conversion rate; Refer & Earn had
 * another, paying a coin amount and a rupee amount at once. An operator had to
 * set a reward twice and could leave one on while the other was off — which is
 * how the app came to promise a reward the ledger would not pay.
 */
function WalletSettings({
  rows,
  form,
}: {
  rows: AppSettingRow[];
  form: FormInstance;
}) {
  const hasRow = (key: string) => rows.some((row) => row.key === key);
  const enabled = Form.useWatch([WALLET_KEYS.enabled], form) as boolean | undefined;
  const referralEnabled = Form.useWatch([WALLET_KEYS.referralEnabled], form) as boolean | undefined;
  const referrerAmount = Form.useWatch([WALLET_KEYS.referrerAmount], form) as number | undefined;
  const referredAmount = Form.useWatch([WALLET_KEYS.referredAmount], form) as number | undefined;
  const cap = Form.useWatch([WALLET_KEYS.maxRedemptionPercentage], form) as number | undefined;
  const heroReferralEnabled = Form.useWatch([HERO_REFERRAL_KEYS.enabled], form) as boolean | undefined;
  const heroReferrerAmount = Form.useWatch([HERO_REFERRAL_KEYS.referrerAmount], form) as number | undefined;
  const heroReferredAmount = Form.useWatch([HERO_REFERRAL_KEYS.referredAmount], form) as number | undefined;

  // Every reward answers to the master switch: the wallet is the only ledger,
  // so with it off there is nowhere for a credit to go.
  const off = enabled === false;

  const customerPanel = (
    <>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="The customer wallet, and customer Refer & Earn"
        description="Who referred whom is in Customers → Referrals; every balance and top-up is in Customers → Wallet."
      />
      {hasRow(WALLET_KEYS.enabled) && (
        <Form.Item
          name={WALLET_KEYS.enabled}
          valuePropName="checked"
          label="Enable Wallet"
          extra="When off, nothing is credited and customers cannot spend a balance. Existing balances are kept."
        >
          <Switch />
        </Form.Item>
      )}

      {off && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="The wallet is off"
          description="Balances are safe, but no reward below will be credited and customers cannot pay with wallet money."
        />
      )}

      <Card size="small" title="Spending" style={{ marginBottom: 16 }}>
        {hasRow(WALLET_KEYS.maxRedemptionPercentage) && (
          <>
            <Form.Item
              name={WALLET_KEYS.maxRedemptionPercentage}
              label="Most of a booking the wallet may cover"
              extra="A share of the order total, so a large booking is never paid for entirely from the wallet."
            >
              <InputNumber min={0} max={100} addonAfter="%" style={{ width: 200 }} />
            </Form.Item>
            <Text type="secondary">
              On a ₹1,000 booking a customer could put ₹{Math.round((cap ?? 20) * 10)} of wallet
              money towards it.
            </Text>
          </>
        )}
      </Card>

      <Card size="small" title="Refer & Earn" style={{ marginBottom: 16 }}>
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="Paid on the referred customer's first completed AND paid booking"
          description="Never at signup. Signing up costs nothing, so rewarding it would reward nothing — and it is the one step that can be repeated at no cost. Each account can be referred once, ever."
        />
        {hasRow(WALLET_KEYS.referralEnabled) && (
          <Form.Item
            name={WALLET_KEYS.referralEnabled}
            valuePropName="checked"
            label="Enable Refer & Earn"
            extra="When off, referrals are still recorded at signup but nothing is credited."
          >
            <Switch disabled={off} />
          </Form.Item>
        )}
        <Row gutter={16}>
          {hasRow(WALLET_KEYS.referrerAmount) && (
            <Col xs={24} md={12}>
              <Form.Item
                name={WALLET_KEYS.referrerAmount}
                label="For the referrer"
                extra="Credited to the customer who shared their code."
              >
                <InputNumber min={0} precision={2} addonBefore="₹" style={{ width: "100%" }} disabled={off} />
              </Form.Item>
            </Col>
          )}
          {hasRow(WALLET_KEYS.referredAmount) && (
            <Col xs={24} md={12}>
              <Form.Item
                name={WALLET_KEYS.referredAmount}
                label="For the friend"
                extra="Credited to the new customer who used the code."
              >
                <InputNumber min={0} precision={2} addonBefore="₹" style={{ width: "100%" }} disabled={off} />
              </Form.Item>
            </Col>
          )}
        </Row>
        <Text type="secondary">
          {off || referralEnabled === false
            ? "Referrals are recorded but nothing is credited."
            : `Each successful referral pays ₹${referrerAmount ?? 0} to the referrer and ₹${referredAmount ?? 0} to the friend.`}
        </Text>
      </Card>

      <Card size="small" title="Other rewards" style={{ marginBottom: 16 }}>
        <Row gutter={16}>
          <Col xs={24} md={12}>
            {hasRow(WALLET_KEYS.bookingRewardEnabled) && (
              <Form.Item
                name={WALLET_KEYS.bookingRewardEnabled}
                valuePropName="checked"
                label="Reward completed bookings"
              >
                <Switch disabled={off} />
              </Form.Item>
            )}
            {hasRow(WALLET_KEYS.bookingRewardAmount) && (
              <Form.Item
                name={WALLET_KEYS.bookingRewardAmount}
                label="Rupees per completed booking"
                extra="Credited when the job is marked done."
              >
                <InputNumber min={0} precision={2} addonBefore="₹" style={{ width: "100%" }} disabled={off} />
              </Form.Item>
            )}
          </Col>
          <Col xs={24} md={12}>
            {hasRow(WALLET_KEYS.signupRewardEnabled) && (
              <Form.Item
                name={WALLET_KEYS.signupRewardEnabled}
                valuePropName="checked"
                label="Reward new sign-ups"
              >
                <Switch disabled={off} />
              </Form.Item>
            )}
            {hasRow(WALLET_KEYS.signupRewardAmount) && (
              <Form.Item
                name={WALLET_KEYS.signupRewardAmount}
                label="Rupees for a new sign-up"
                extra="Credited the first time an account signs in."
              >
                <InputNumber min={0} precision={2} addonBefore="₹" style={{ width: "100%" }} disabled={off} />
              </Form.Item>
            )}
          </Col>
        </Row>
      </Card>
    </>
  );

  const heroPanel = (
    <>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="Heroes have no wallet"
        description="A hero's referral reward is added to their earnings — the Earnings screen of the hero app, beside incentives — and is paid with them. It cannot be spent in the app."
      />
      <Card size="small" title="Hero Refer & Earn" style={{ marginBottom: 16 }}>
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="Paid when the new hero completes their first booking"
          description="A new hero enters a friend's code when they sign up in the hero app. When they finish their first booking, both heroes are paid the amounts below. A hero can be referred once."
        />
        {hasRow(HERO_REFERRAL_KEYS.enabled) && (
          <Form.Item
            name={HERO_REFERRAL_KEYS.enabled}
            valuePropName="checked"
            label="Pay hero referral rewards"
            extra="While off, nothing is paid; the referral is then paid on the new hero's next completed booking after you switch it back on."
          >
            <Switch />
          </Form.Item>
        )}
        <Row gutter={16}>
          {hasRow(HERO_REFERRAL_KEYS.referrerAmount) && (
            <Col xs={24} md={12}>
              <Form.Item
                name={HERO_REFERRAL_KEYS.referrerAmount}
                label="For the hero who referred"
                extra="Added to the earnings of the hero who shared their code. The hero app's Share & Earn screen shows this amount."
              >
                <InputNumber min={0} precision={2} addonBefore="₹" style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          )}
          {hasRow(HERO_REFERRAL_KEYS.referredAmount) && (
            <Col xs={24} md={12}>
              <Form.Item
                name={HERO_REFERRAL_KEYS.referredAmount}
                label="For the new hero"
                extra="Added to the new hero's earnings."
              >
                <InputNumber min={0} precision={2} addonBefore="₹" style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          )}
        </Row>
        <Text type="secondary">
          {heroReferralEnabled === false
            ? "Hero referrals are recorded, but nothing is paid."
            : `Each successful hero referral pays ₹${heroReferrerAmount ?? 0} to the hero who referred and ₹${heroReferredAmount ?? 0} to the new hero.`}
        </Text>
      </Card>
    </>
  );

  return (
    <Tabs
      items={[
        // Both panes are rendered up front so every field is in the form when it is saved.
        { key: "customer", label: "Customer", forceRender: true, children: customerPanel },
        { key: "hero", label: "Hero", forceRender: true, children: heroPanel },
      ]}
    />
  );
}

/**
 * Settings as a list: what each one is and does on the left, its control on
 * the right. Long editors (terms, images, JSON) sit under their label instead.
 */
function SettingRows({ rows }: { rows: AppSettingRow[] }) {
  if (rows.length === 0) return null;
  return (
    <div className="st-rows">
      {rows.map((r) => {
        const stacked = isLongField(r) || r.type === "JSON" || r.key.endsWith("ImageUrl") || r.key === "incentives.cycle";
        const isSwitch = r.type === "BOOLEAN" || "boolean" in (SUPER_ADMIN_ONLY_SETTINGS[r.key] ?? {});
        return (
          <div key={r.key} className={`st-row${stacked ? " is-stacked" : ""}${isSwitch ? " is-switch" : ""}`}>
            <div className="st-row-info">
              <label className="st-row-label" htmlFor={r.key}>
                <span>{r.label}</span>
                {!r.isPublic && <Tag color="orange">admin only</Tag>}
                {SUPER_ADMIN_ONLY_SETTINGS[r.key] && <Tag color="red">super admin</Tag>}
              </label>
              {SETTING_DESCRIPTIONS[r.key] && <div className="st-row-desc">{SETTING_DESCRIPTIONS[r.key]}</div>}
            </div>
            <div className="st-row-control">
              <Form.Item
                // Array form so AntD treats the dotted key as a single literal
                // path segment (otherwise "schedule.shiftStart" gets split into
                // a nested object and Form.Item never finds its value).
                name={[r.key]}
                valuePropName={r.type === "BOOLEAN" ? "checked" : "value"}
                noStyle
              >
                <FieldEditor row={r} id={r.key} />
              </Form.Item>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function CustomerSettingBlock({
  title,
  extra,
  children,
  onSave,
  saving,
}: {
  title: string;
  extra?: string;
  children: ReactNode;
  onSave: () => void;
  saving: boolean;
}) {
  return (
    <Card
      size="small"
      style={{ marginBottom: 18 }}
      title={<Text strong>{title}</Text>}
      extra={
        <Button
          type="primary"
          size="small"
          icon={<SaveOutlined />}
          loading={saving}
          onClick={onSave}
        >
          Save
        </Button>
      }
      bodyStyle={{ padding: 16 }}
    >
      {extra && (
        <Paragraph type="secondary" style={{ marginTop: 0, marginBottom: 14 }}>
          {extra}
        </Paragraph>
      )}
      {children}
    </Card>
  );
}

function renderCustomerScreenRows(
  screenKey: string,
  rows: AppSettingRow[],
  serviceGroups: ServiceGroup[],
  customerCities: CityRecord[],
  customerHubs: HubRecord[],
  onSaveSection: (keys: string[]) => void,
  saving: boolean,
) {
  if (screenKey === "home") {
    const nonMediaRows = rows.filter(
      (row) =>
        !isCustomerHomeMediaSettingKey(row.key) &&
        row.key !== CUSTOMER_HOME_HEADER_COLOR_KEY &&
        !CUSTOMER_HOME_SECTION_TITLE_KEYS.includes(
          row.key as (typeof CUSTOMER_HOME_SECTION_TITLE_KEYS)[number],
        ),
    );
    return (
      <>
        <CustomerSettingBlock
          title="Section Titles"
          extra="Heading text shown above each home screen section. Leave any field blank to use the default shown."
          onSave={() => onSaveSection([...CUSTOMER_HOME_SECTION_TITLE_KEYS])}
          saving={saving}
        >
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                name={[CUSTOMER_HOME_SERVICES_TITLE_KEY]}
                label="Services section title"
                style={{ marginBottom: 12 }}
              >
                <Input placeholder="Our Services" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name={[CUSTOMER_HOME_MOST_BOOKED_TITLE_KEY]}
                label="Most Booked section title"
                style={{ marginBottom: 12 }}
              >
                <Input placeholder="Most Booked Services" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name={[CUSTOMER_HOME_SPOTLIGHT_TITLE_KEY]}
                label="Spotlight section title"
                style={{ marginBottom: 12 }}
              >
                <Input placeholder="Spotlight" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name={[CUSTOMER_HOME_REVIEW_TITLE_KEY]}
                label="Reviews section title"
                style={{ marginBottom: 12 }}
              >
                <Input placeholder="Customers Review" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name={[CUSTOMER_HOME_OFFERS_TITLE_KEY]}
                label="Offers section title"
                style={{ marginBottom: 0 }}
              >
                <Input placeholder="Offers for You" />
              </Form.Item>
            </Col>
          </Row>
        </CustomerSettingBlock>
        <CustomerSettingBlock
          title="Home header color"
          extra="Enter a 6-digit hex color such as #6A27D3. The customer app applies it the next time Home settings are fetched; invalid values fall back to the default purple."
          onSave={() => onSaveSection([CUSTOMER_HOME_HEADER_COLOR_KEY])}
          saving={saving}
        >
          <Form.Item
            name={[CUSTOMER_HOME_HEADER_COLOR_KEY]}
            label="Header background"
            style={{ maxWidth: 360, marginBottom: 0 }}
          >
            <HexColorField />
          </Form.Item>
        </CustomerSettingBlock>
        <CustomerSettingBlock
          title="Search bar placeholder hints"
          extra="Rotating placeholder phrases shown in the home screen search bar (e.g. 'Search for AC service'). Type a phrase and press Enter to add it — they cycle automatically in the app."
          onSave={() => onSaveSection([CUSTOMER_HOME_SEARCH_PLACEHOLDERS_KEY])}
          saving={saving}
        >
          <Form.Item name={[CUSTOMER_HOME_SEARCH_PLACEHOLDERS_KEY]} noStyle>
            <Select
              mode="tags"
              style={{ width: "100%" }}
              tokenSeparators={[","]}
              placeholder="e.g. Search for AC service"
              open={false}
            />
          </Form.Item>
        </CustomerSettingBlock>
        <CustomerSettingBlock
          title="Home header media"
          extra="Full expanded header background for the customer app. Upload a static image, animated GIF/WebP, or a muted looping MP4/WebM. With no media, the configured header color is used."
          onSave={() => onSaveSection([CUSTOMER_HOME_BANNER_LIST_KEY])}
          saving={saving}
        >
          <Form.Item name={[CUSTOMER_HOME_BANNER_LIST_KEY]} noStyle>
            <CustomerHomeBannerField />
          </Form.Item>
        </CustomerSettingBlock>
        <CustomerSettingBlock
          title="Most booked services"
          extra="Choose which service groups appear in Most Booked. Global items are fallbacks; city and hub entries override them for customers in that region. Card images use 16:10 (1600 x 1000)."
          onSave={() => onSaveSection([CUSTOMER_HOME_MOST_BOOKED_KEY])}
          saving={saving}
        >
          <Form.Item name={[CUSTOMER_HOME_MOST_BOOKED_KEY]} noStyle>
            <CustomerMostBookedField
              serviceGroups={serviceGroups}
              cities={customerCities}
              hubs={customerHubs}
            />
          </Form.Item>
        </CustomerSettingBlock>
        <CustomerSettingBlock
          title="Spotlight images"
          extra="Customer app expects 5:3 spotlight carousel images, for example 1500 x 900."
          onSave={() => onSaveSection([CUSTOMER_HOME_SPOTLIGHT_LIST_KEY])}
          saving={saving}
        >
          <Form.Item name={[CUSTOMER_HOME_SPOTLIGHT_LIST_KEY]} noStyle>
            <CustomerImageListField
              addLabel="Add Spotlight"
              itemLabel="Spotlight"
              scope="settings/customer-home-spotlight"
              aspectRatio="5 / 3"
              recommendedSize="1500 x 900"
            />
          </Form.Item>
        </CustomerSettingBlock>
        <CustomerSettingBlock
          title="Customer review reels"
          extra="Upload 9:16 video reels and 9:16 thumbnails separately for each service group. No dashboard MB cap is enforced."
          onSave={() => onSaveSection([CUSTOMER_HOME_REVIEW_REELS_KEY])}
          saving={saving}
        >
          <Form.Item name={[CUSTOMER_HOME_REVIEW_REELS_KEY]} noStyle>
            <CustomerReviewReelsField serviceGroups={serviceGroups} />
          </Form.Item>
        </CustomerSettingBlock>
        <CustomerSettingBlock
          title="Offers for You images"
          extra="Customer app expects square 1:1 offer images, for example 1200 x 1200."
          onSave={() => onSaveSection([CUSTOMER_HOME_OFFER_LIST_KEY])}
          saving={saving}
        >
          <Form.Item name={[CUSTOMER_HOME_OFFER_LIST_KEY]} noStyle>
            <CustomerImageListField
              addLabel="Add Offer"
              itemLabel="Offer"
              scope="settings/customer-home-offers"
              aspectRatio="1 / 1"
              recommendedSize="1200 x 1200"
            />
          </Form.Item>
        </CustomerSettingBlock>
        <CustomerSettingBlock
          title="Referral images"
          extra="Customer app expects 2:1 referral banners, for example 1600 x 800."
          onSave={() => onSaveSection([CUSTOMER_HOME_REFERRAL_LIST_KEY])}
          saving={saving}
        >
          <Form.Item name={[CUSTOMER_HOME_REFERRAL_LIST_KEY]} noStyle>
            <CustomerImageListField
              addLabel="Add Referral"
              itemLabel="Referral"
              scope="settings/customer-home-referral"
              aspectRatio="2 / 1"
              recommendedSize="1600 x 800"
            />
          </Form.Item>
        </CustomerSettingBlock>
        {nonMediaRows.length > 0 && (
          <SettingRows rows={nonMediaRows} />
        )}
      </>
    );
  }

  if (screenKey === "blog") {
    return (
      <Form.Item
        name={[CUSTOMER_BLOG_POSTS_KEY]}
        label="Blog posts"
        extra="These posts appear in the customer app Blog page."
      >
        <CustomerBlogPostsField />
      </Form.Item>
    );
  }

  if (screenKey === "profile") {
    const aboutTextRows = rows.filter((row) => row.key !== CUSTOMER_ABOUT_SECTIONS_KEY);
    return (
      <>
        <SettingRows rows={aboutTextRows} />
        <Form.Item
          name={[CUSTOMER_ABOUT_SECTIONS_KEY]}
          label="About page sections"
          extra={`Add image and text blocks for the About ${PRODUCT_NAME} page.`}
        >
          <CustomerAboutSectionsField />
        </Form.Item>
      </>
    );
  }

  return <SettingRows rows={rows} />;
}

function buildCustomerScreenTabs(rows: AppSettingRow[]) {
  const groups = new Map<
    string,
    { key: string; label: string; description: string; rows: AppSettingRow[] }
  >();

  for (const row of rows) {
    const tab = customerScreenMeta(row);
    if (!groups.has(tab.key)) {
      groups.set(tab.key, { ...tab, rows: [] });
    }
    groups.get(tab.key)!.rows.push(row);
  }

  return CUSTOMER_SCREEN_TAB_ORDER.map((key) => groups.get(key)).filter(
    (tab): tab is NonNullable<typeof tab> => Boolean(tab),
  );
}

function customerScreenMeta(row: AppSettingRow) {
  const subKey = row.key.split(".").slice(1).join(".") || row.key;
  if (
    subKey === "homeBannerImageUrls" ||
    subKey === "homeHeaderColor" ||
    subKey === "homeSpotlightImageUrls" ||
    subKey === "homeReviewReels" ||
    subKey === "homeOfferImageUrls" ||
    subKey === "homeReferralImageUrls" ||
    subKey === "homeMostBookedItems" ||
    subKey === "homeServicesTitle" ||
    subKey === "homeMostBookedTitle" ||
    subKey === "homeSpotlightTitle" ||
    subKey === "homeReviewTitle" ||
    subKey === "homeOffersTitle" ||
    subKey.startsWith("homeBanner")
  ) {
    return {
      key: "home",
      label: "Home Screen",
      description:
        "Home banners, spotlight, review reels, offers, and referral media used on the customer app home screen.",
    };
  }
  if (subKey === "blogPosts") {
    return {
      key: "blog",
      label: "Blog Screen",
      description:
        "Dashboard-driven blog cards shown inside the customer app.",
    };
  }
  if (subKey === "aboutUs") {
    return {
      key: "profile",
      label: "Profile Screen",
      description:
        `About ${PRODUCT_NAME} content shown in the customer profile.`,
    };
  }
  if (subKey === "aboutPageSections") {
    return {
      key: "profile",
      label: "Profile Screen",
      description:
        `About ${PRODUCT_NAME} content shown in the customer profile.`,
    };
  }
  if (subKey === "termsAndConditions") {
    return {
      key: "terms",
      label: "Terms Screen",
      description:
        "Terms & Conditions content shown when the customer opens the terms page.",
    };
  }
  if (subKey === "privacyPolicy") {
    return {
      key: "privacy",
      label: "Privacy Screen",
      description:
        "Privacy Policy content shown when the customer opens the privacy page.",
    };
  }
  return {
    key: "other",
    label: "Other Screens",
    description:
      "Additional customer-app settings that are not yet mapped to a dedicated screen tab.",
  };
}

// ── Field editor — picks the right control by setting type / key heuristics ──

/**
 * Settings only a super admin may change, with the range the backend accepts
 * (settings.controller.ts). The arrival radius decides where a hero may mark
 * arrived and be read the start code, so it is not an everyday office setting.
 */
const SUPER_ADMIN_ONLY_SETTINGS: Record<string, { min: number; max: number; unit: string } | { boolean: true }> = {
  "booking.arrivalRadiusMeters": { min: 20, max: 500, unit: "m" },
  // Automatic assignment (backend scheduled-dispatch/dispatch-settings.ts).
  "booking.autoAssignEnabled": { boolean: true },
  "booking.autoAssignArriveEarlyMinutes": { min: 0, max: 60, unit: "min" },
  "booking.autoAssignAcceptSeconds": { min: 30, max: 300, unit: "sec" },
  "booking.autoAssignMaxLeadMinutes": { min: 30, max: 360, unit: "min" },
  "booking.autoAssignLateGraceMinutes": { min: 0, max: 240, unit: "min" },
  "booking.autoAssignRetryPauseMinutes": { min: 0, max: 30, unit: "min" },
  // Day teams (backend settings.controller).
  "team.dispatchEnabled": { boolean: true },
  // The update floor (backend settings.controller): one wrong digit locks
  // every user of the app out.
  "heroApp.minBuildNumber": { min: 0, max: 99999, unit: "build" },
  "customerApp.minBuildNumber": { min: 0, max: 99999, unit: "build" },
};

function FieldEditor({
  row,
  ...field
}: { row: AppSettingRow } & Record<string, unknown>) {
  // `field` carries the value / checked / onChange / id that the wrapping
  // Form.Item injects into its child. It MUST be forwarded to the actual
  // control, otherwise the input is uncontrolled and the user's edits never
  // reach form state (so saving writes back the original/default value).
  const role = useAuthStore((state) => state.user?.role);

  // Only a super admin may change these; the backend refuses anyone else.
  // Shown, and locked, so everybody can see the value in force.
  const superAdminRange = SUPER_ADMIN_ONLY_SETTINGS[row.key];
  if (superAdminRange && "boolean" in superAdminRange) {
    return <Switch {...field} disabled={role !== "SUPER_ADMIN"} />;
  }
  if (superAdminRange) {
    return (
      <InputNumber
        {...field}
        min={superAdminRange.min}
        max={superAdminRange.max}
        precision={0}
        addonAfter={superAdminRange.unit}
        disabled={role !== "SUPER_ADMIN"}
        style={{ width: "100%" }}
      />
    );
  }

  // Specific keys with custom editors
  if (row.key === "schedule.weeklyOffs") {
    return (
      <MultiSelect
        {...field}
        options={WEEKDAYS}
        placeholder="Select weekly off days"
      />
    );
  }
  if (
    row.key === "schedule.shiftStart" ||
    row.key === "schedule.shiftEnd" ||
    row.key === "lunch.allowedFromTime" ||
    row.key === "lunch.allowedToTime" ||
    row.key === "booking.cutoffTime"
  ) {
    return (
      <TimePickerWrapper
        {...(field as { value?: string; onChange?: (v: string) => void })}
      />
    );
  }
  if (row.key === "incentives.cycle") {
    return (
      <IncentiveCycleEditor
        {...(field as {
          value?: CycleValue;
          onChange?: (v: CycleValue) => void;
        })}
      />
    );
  }
  if (row.key === "heroContent.trackingUpdateIntervalSeconds") {
    return (
      <InputNumber
        {...field}
        min={10}
        max={300}
        step={5}
        addonAfter="seconds"
        style={{ width: "100%" }}
      />
    );
  }
  if (row.key === "heroContent.trackingNotificationBody") {
    return <TextArea {...field} rows={2} maxLength={160} showCount />;
  }
  if (row.key === "heroContent.bookingAlertSound") {
    return (
      <AudioUploadField
        {...(field as { value?: string; onChange?: (value: string) => void })}
        hint="Played on the hero's phone when a new booking arrives. Leave empty for the app's built-in sound."
      />
    );
  }
  if (row.key === "heroContent.bookingEndSound") {
    return (
      <AudioUploadField
        {...(field as { value?: string; onChange?: (value: string) => void })}
        hint="Played on the hero's phone as a booking is about to end. Leave empty for the app's built-in sound."
      />
    );
  }
  if (row.key === "heroContent.overtimeWarningSound") {
    return (
      <AudioUploadField
        {...(field as { value?: string; onChange?: (value: string) => void })}
        hint="Played on the hero's phone when they go into overtime. Leave empty for the app's built-in sound."
      />
    );
  }
  if (row.key === "heroContent.paymentReceivedSound") {
    return (
      <AudioUploadField
        {...(field as { value?: string; onChange?: (value: string) => void })}
        hint="Played on the hero's phone with the Payment received tick, once the customer's online payment is confirmed. Leave empty for no sound (the phone vibrates)."
      />
    );
  }
  // The dashboard's own doorbell, uploaded the same way as the hero app's.
  if (row.key === "booking.newBookingSound") {
    return (
      <AudioUploadField
        {...(field as { value?: string; onChange?: (value: string) => void })}
        hint="Played in this dashboard, on whichever screen you are on, when a new booking arrives. Leave empty for no sound."
      />
    );
  }
  // The support desk's doorbell, beside the booking one because that is where
  // somebody goes looking for "the sound the dashboard makes".
  if (row.key === "support.newMessageSound") {
    return (
      <AudioUploadField
        {...(field as { value?: string; onChange?: (value: string) => void })}
        hint="Played in this dashboard when a customer or hero writes into Support Chat. Leave empty for no sound."
      />
    );
  }
  if (row.key === CUSTOMER_HOME_HEADER_COLOR_KEY) {
    const colorField = field as {
      value?: string;
      onChange?: (value: string) => void;
    };
    return (
      <HexColorField
        value={colorField.value}
        onChange={colorField.onChange}
      />
    );
  }

  // Generic editors by type
  switch (row.type) {
    case "BOOLEAN":
      return <Switch {...field} />;
    case "NUMBER":
      return <InputNumber {...field} style={{ width: "100%" }} />;
    case "JSON":
      return <TextArea {...field} rows={4} placeholder='{"json": "value"}' />;
    default: {
      // Long-form fields: only Terms / Privacy / About should be big textareas.
      if (isLongContentField(row)) {
        if (
          row.key === "customerContent.termsAndConditions" ||
          row.key === "customerContent.privacyPolicy" ||
          row.key === "heroContent.termsAndConditions" ||
          row.key === "heroContent.privacyPolicy" ||
          row.key === "heroContent.aboutUs"
        ) {
          return (
            <MarkdownContentEditor
              {...(field as { value?: string; onChange?: (value: string) => void })}
            />
          );
        }
        return (
          <TextArea {...field} rows={8} placeholder="Write the content here…" />
        );
      }
      // Notification message bodies need room for a couple of lines.
      if (
        row.key === "notifications.welcomeBody" ||
        row.key === "notifications.bookingRescheduleBody"
      ) {
        return (
          <TextArea
            {...field}
            rows={2}
            maxLength={500}
            showCount
            placeholder={
              row.key === "notifications.bookingRescheduleBody"
                ? "Advance booking notification message"
                : "Welcome message body"
            }
          />
        );
      }
      if (row.key.endsWith("ImageUrl")) {
        const imageField = field as {
          value?: string;
          onChange?: (value: string | null) => void;
        };
        return (
          <ImageUploadField
            value={typeof imageField.value === "string" ? imageField.value : ""}
            onChange={imageField.onChange}
            onUpload={(file) => uploadSettingsImage(file)}
            helperText="Customer app expects a 5:3 landscape image here."
            recommendedRatio="5:3"
            recommendedSize="1500 x 900"
            previewWidth={220}
            previewHeight={132}
          />
        );
      }
      return <Input {...field} maxLength={200} />;
    }
  }
}

const stackedEditorQuery = "(max-width: 1023px)";
function subscribeToEditorWidth(notify: () => void) {
  const query = window.matchMedia(stackedEditorQuery);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
}

function MarkdownContentEditor({
  value = "",
  onChange,
}: {
  value?: string;
  onChange?: (value: string) => void;
}) {
  const ref = useRef<TextAreaRef | null>(null);
  const isStacked = useSyncExternalStore(
    subscribeToEditorWidth,
    () => window.matchMedia(stackedEditorQuery).matches,
    () => false,
  );

  const wrapSelection = (before: string, after = before, placeholder = "text") => {
    const element = ref.current?.resizableTextArea?.textArea;
    if (!element) return;
    const start = element.selectionStart;
    const end = element.selectionEnd;
    const scrollTop = element.scrollTop;
    const selected = value.slice(start, end) || placeholder;
    const next = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`;
    onChange?.(next);
    requestAnimationFrame(() => {
      element.focus();
      element.setSelectionRange(start + before.length, start + before.length + selected.length);
      element.scrollTop = scrollTop;
    });
  };
  const prefixLines = (prefix: string) => {
    const element = ref.current?.resizableTextArea?.textArea;
    if (!element) return;
    const start = element.selectionStart;
    const end = element.selectionEnd;
    const scrollTop = element.scrollTop;
    const lineStart = value.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
    const selected = value.slice(lineStart, end) || "Text";
    const next = `${value.slice(0, lineStart)}${selected
      .split("\n")
      .map((line) => `${prefix}${line}`)
      .join("\n")}${value.slice(end)}`;
    onChange?.(next);
    requestAnimationFrame(() => {
      element.scrollTop = scrollTop;
    });
  };

  return (
    <Space direction="vertical" size={8} style={{ width: "100%" }}>
      <Space.Compact>
        <Button onClick={() => wrapSelection("**")} title="Bold"><strong>B</strong></Button>
        <Button onClick={() => wrapSelection("*")} title="Italic"><em>I</em></Button>
        <Button onClick={() => prefixLines("## ")} title="Heading">H2</Button>
        <Button onClick={() => prefixLines("- ")} title="Bulleted list">• List</Button>
        <Button onClick={() => prefixLines("1. ")} title="Numbered list">1. List</Button>
        <Button onClick={() => wrapSelection("[", "](https://)", "link text")} title="Link">Link</Button>
      </Space.Compact>
      <div
        style={{
          display: "flex",
          flexDirection: isStacked ? "column" : "row",
          alignItems: "stretch",
          gap: 12,
          width: "100%",
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <TextArea
            ref={ref}
            value={value}
            onChange={(event) => onChange?.(event.target.value)}
            rows={14}
            placeholder="Write content. Select text and use the formatting toolbar."
          />
        </div>
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
          <Text strong style={{ fontSize: 12, marginBottom: 4 }}>
            Preview
          </Text>
          <div
            style={{
              flex: 1,
              height: isStacked ? 340 : "100%",
              minHeight: isStacked ? 340 : undefined,
              overflowY: "auto",
              backgroundColor: "var(--ant-color-bg-container)",
              border: "1px solid var(--ant-color-border)",
              borderRadius: 6,
              color: "var(--ant-color-text)",
              padding: "8px 11px",
            }}
          >
            <ReactMarkdown>{value}</ReactMarkdown>
          </div>
        </div>
      </div>
      <Text type="secondary" style={{ fontSize: 12 }}>
        Formatting is saved as Markdown and shown the same way in the customer app.
      </Text>
    </Space>
  );
}

function HexColorField({
  value,
  onChange,
}: {
  value?: string;
  onChange?: (value: string) => void;
}) {
  const normalized = /^#[0-9a-fA-F]{6}$/.test(value ?? "")
    ? value!
    : "#6A27D3";

  return (
    <Space.Compact style={{ width: "100%" }}>
      <input
        type="color"
        aria-label="Choose home header color"
        value={normalized}
        onChange={(event) => onChange?.(event.target.value.toUpperCase())}
        style={{
          width: 48,
          minWidth: 48,
          height: 32,
          padding: 3,
          cursor: "pointer",
          border: "1px solid var(--ant-color-border)",
          borderRadius: "6px 0 0 6px",
          background: "var(--ant-color-bg-container)",
        }}
      />
      <Input
        value={value ?? ""}
        maxLength={7}
        placeholder="#6A27D3"
        status={value && !/^#[0-9a-fA-F]{6}$/.test(value) ? "error" : undefined}
        onChange={(event) => onChange?.(event.target.value.toUpperCase())}
      />
    </Space.Compact>
  );
}

function AudioUploadField({
  value,
  onChange,
  hint,
}: {
  value?: string;
  onChange?: (value: string) => void;
  /**
   * What this particular sound is and where it plays. Required rather than
   * defaulted: the text used to be hardcoded to the hero app's booking alert,
   * so every other sound field — including two of the hero's own — described
   * itself as something it was not.
   */
  hint: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { message } = App.useApp();
  const [uploading, setUploading] = useState(false);

  const pickFile = () => inputRef.current?.click();

  const fileName = value ? decodeURIComponent(value.split("/").pop() ?? "") : "";

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const audioUrl = await uploadCatalogAudio(file);
      onChange?.(audioUrl);
      void message.success("Sound uploaded");
    } catch {
      void message.error("Sound upload failed");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  return (
    <Space direction="vertical" size={8} style={{ width: "100%" }}>
      <Text type="secondary">{fileName || "No custom sound"}</Text>
      <Space wrap>
        <Button
          icon={<UploadOutlined />}
          loading={uploading}
          disabled={uploading}
          onClick={pickFile}
        >
          Upload Sound
        </Button>
        {value && (
          <Button
            disabled={uploading}
            onClick={() => {
              // Plays it here and now. Without this, "no sound arrived" could
              // be the file, the browser, or the event that was meant to
              // trigger it, and there was no way to tell which.
              const audio = new Audio(value);
              // play() rejects for two quite different reasons and the generic
              // "would not play" reading sent us looking at autoplay when the
              // real answer was the page's own content policy blocking the
              // CDN. The error's name tells them apart, so say which.
              void audio.play().catch((err: unknown) => {
                const name = err instanceof Error ? err.name : "";
                void message.error(
                  name === "NotAllowedError"
                    ? "The browser blocked it. Click anywhere on the page first, then try again."
                    : "The browser could not load or decode this file. Check that it is a real MP3 and that the site is allowed to load it.",
                  6,
                );
              });
            }}
          >
            Test
          </Button>
        )}
        {value && (
          <Button disabled={uploading} onClick={() => onChange?.("")}>
            Remove
          </Button>
        )}
      </Space>
      <Text type="secondary" style={{ fontSize: 12 }}>
        {hint}
      </Text>
      <input
        ref={inputRef}
        type="file"
        accept=".mp3,.wav,.aac"
        hidden
        onChange={handleFile}
      />
    </Space>
  );
}

interface CustomerHomeMediaItem {
  url: string;
  route?: string;
}

const CUSTOMER_ROUTE_OPTIONS = [
  { value: "", label: "No action" },
  { value: "/home", label: "Home" },
  { value: "/bookings", label: "Bookings" },
  { value: "/cart", label: "Cart" },
  { value: "/refer", label: "Refer & Earn" },
  { value: "/profile", label: "Account" },
  { value: "/profile/blogs", label: "Blogs" },
  { value: "/profile/packages", label: "My Packages" },
  { value: "/help", label: "Help & Support" },
];

// Sentinel option values for the mode dropdown — these are never themselves
// saved as the route; picking one only switches which sub-picker is shown
// below. The actual saved route is always a plain string built from the
// sub-picker's selection (or typed by hand for "Custom route").
const ROUTE_MODE_CATEGORY = "__link_category__";
const ROUTE_MODE_GROUP = "__link_group__";
const ROUTE_MODE_SERVICE = "__link_service__";
const ROUTE_MODE_CUSTOM = "__link_custom__";

type StructuredRouteKind = "category" | "group" | "service";
type RouteMode = "preset" | StructuredRouteKind | "custom";

const STRUCTURED_ROUTE_PREFIX: Record<StructuredRouteKind, string> = {
  category: "/services/category/",
  group: "/services/group/",
  service: "/services/detail/",
};

function parseRouteValue(value: string): { mode: RouteMode; id?: number } {
  for (const kind of Object.keys(STRUCTURED_ROUTE_PREFIX) as StructuredRouteKind[]) {
    const prefix = STRUCTURED_ROUTE_PREFIX[kind];
    if (value.startsWith(prefix)) {
      const id = Number(value.slice(prefix.length));
      if (Number.isFinite(id) && id > 0) return { mode: kind, id };
    }
  }
  if (CUSTOMER_ROUTE_OPTIONS.some((option) => option.value === value)) {
    return { mode: "preset" };
  }
  return { mode: "custom" };
}

// Shared search/select for the three structured link types — fetches its own
// catalog list (cached per `kind` so multiple fields on the same page only
// fetch each list once) and reports the chosen id back to the parent field.
function CatalogRouteSelect({
  kind,
  selectedId,
  onSelect,
}: {
  kind: StructuredRouteKind;
  selectedId?: number;
  onSelect: (id: number) => void;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ["home-route-picker", kind],
    queryFn: (): Promise<Array<Category | ServiceGroup | Service>> => {
      // A home link goes to a category or service that is on.
      if (kind === "category") return listActiveCategories();
      if (kind === "group") return listGroups(null);
      return listServices({ active: "true" });
    },
  });
  const options = (data ?? []).map((item) => ({ value: item.id, label: item.name }));
  const kindLabel = kind === "group" ? "service group" : kind === "service" ? "service" : "category";

  return (
    <Select
      showSearch
      loading={isLoading}
      value={selectedId}
      placeholder={`Select a ${kindLabel}...`}
      options={options}
      filterOption={(input, option) =>
        (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
      }
      onChange={(id) => onSelect(id as number)}
      style={{ width: "100%", marginTop: 8 }}
    />
  );
}

function HomeMediaRouteField({ value, onChange }: { value?: string; onChange: (value: string) => void }) {
  const trimmedValue = (value ?? "").trim();
  const parsed = useMemo(() => parseRouteValue(trimmedValue), [trimmedValue]);

  const [mode, setMode] = useState<RouteMode>(parsed.mode);
  const [lastValue, setLastValue] = useState(trimmedValue);

  // Re-derive mode only when `value` changes for a reason other than this
  // field's own pending mode switch (e.g. this same field instance now
  // represents a different list item after one above it was removed).
  // Picking a structured-link mode before choosing an id doesn't change
  // `value`, so it must not be clobbered back to the old mode here.
  if (trimmedValue !== lastValue) {
    setLastValue(trimmedValue);
    if (parsed.mode !== mode) setMode(parsed.mode);
  }

  const modeSelectValue =
    mode === "category"
      ? ROUTE_MODE_CATEGORY
      : mode === "group"
        ? ROUTE_MODE_GROUP
        : mode === "service"
          ? ROUTE_MODE_SERVICE
          : mode === "custom"
            ? ROUTE_MODE_CUSTOM
            : value || undefined;

  const modeOptions = [
    ...CUSTOMER_ROUTE_OPTIONS,
    { value: ROUTE_MODE_CATEGORY, label: "Link to a Category" },
    { value: ROUTE_MODE_GROUP, label: "Link to a Service Group" },
    { value: ROUTE_MODE_SERVICE, label: "Link to a Specific Service" },
    { value: ROUTE_MODE_CUSTOM, label: "Custom route" },
  ];

  const handleModeChange = (selected?: string) => {
    const next = selected ?? "";
    if (next === ROUTE_MODE_CATEGORY) return setMode("category");
    if (next === ROUTE_MODE_GROUP) return setMode("group");
    if (next === ROUTE_MODE_SERVICE) return setMode("service");
    if (next === ROUTE_MODE_CUSTOM) return setMode("custom");
    // A literal preset value (including "" for "No action") is itself the
    // final route — apply it immediately, same as before this change.
    setMode("preset");
    onChange(next);
  };

  return (
    <>
      <Select
        showSearch
        allowClear
        value={modeSelectValue}
        placeholder="On tap: no action"
        options={modeOptions}
        onChange={handleModeChange}
        style={{ width: "100%" }}
      />
      {mode === "custom" && (
        <Input
          value={value ?? ""}
          placeholder="Custom route, e.g. /services/group/12"
          onChange={(event) => onChange(event.target.value.trim())}
          style={{ marginTop: 8 }}
        />
      )}
      {(mode === "category" || mode === "group" || mode === "service") && (
        <CatalogRouteSelect
          kind={mode}
          selectedId={parsed.mode === mode ? parsed.id : undefined}
          onSelect={(id) => onChange(`${STRUCTURED_ROUTE_PREFIX[mode]}${id}`)}
        />
      )}
    </>
  );
}

function CustomerHomeBannerField({
  value,
  onChange,
}: {
  value?: CustomerHomeMediaItem[] | string[];
  onChange?: (value: CustomerHomeMediaItem[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pendingIndexRef = useRef<number | null>(null);
  const { message } = App.useApp();
  const [uploadingIndex, setUploadingIndex] = useState<number | null>(null);
  const items = normalizeHomeMediaItems(value);

  const openPicker = (index: number) => {
    pendingIndexRef.current = index;
    inputRef.current?.click();
  };

  const handleRemove = (index: number) => {
    const next = [...items];
    next.splice(index, 1);
    onChange?.(next);
  };

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    const targetIndex = pendingIndexRef.current;
    if (!file || targetIndex == null) return;

    setUploadingIndex(targetIndex);
    try {
      const media = await uploadSettingsMedia(
        file,
        "settings/customer-home-header",
      );
      const next = [...items];
      if (targetIndex >= next.length) {
        next.push({ url: media.mediaUrl, route: "" });
      } else {
        next[targetIndex] = { ...next[targetIndex], url: media.mediaUrl };
      }
      onChange?.(next);
      void message.success("Header media uploaded");
    } catch (error) {
      void message.error(getApiErrorMessage(error, "Header media upload failed"));
    } finally {
      setUploadingIndex(null);
      pendingIndexRef.current = null;
      event.target.value = "";
    }
  };

  return (
    <Space direction="vertical" size={14} style={{ width: "100%" }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
          gap: 12,
          padding: 14,
          border: "1px solid color-mix(in srgb, var(--jf-primary) 24%, transparent)",
          borderRadius: 8,
          background: "color-mix(in srgb, var(--jf-primary) 6%, transparent)",
        }}
      >
        <Space direction="vertical" size={0}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            Recommended (balanced)
          </Text>
          <Text strong>1600 x 1422 px | 9:8</Text>
        </Space>
        <Space direction="vertical" size={0}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            Taller alternatives
          </Text>
          <Text strong>1600 x 1600 or 1600 x 1800 px</Text>
        </Space>
        <Text
          type="secondary"
          style={{ gridColumn: "1 / -1", fontSize: 12 }}
        >
          Supported image presets: compact 1600 x 1200 (4:3), balanced 1600 x
          1422 (9:8), tall 1600 x 1600 (1:1), and extra tall 1600 x 1800
          (8:9). Images use their real aspect ratio, so more image height makes
          the expanded app header taller. Keep the upper 35% as a quiet solid
          color or soft gradient; place people, products, and important text in
          the lower 65% so the location and search controls do not cover them.
          MP4/WebM uses the balanced 9:8 frame and loops muted.
        </Text>
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: 16,
        }}
      >
        {items.map((item, index) => (
          <Card
            key={`${item.url}-${index}`}
            size="small"
            style={{ borderRadius: 10 }}
            bodyStyle={{ padding: 14 }}
          >
            <Space direction="vertical" size={12} style={{ width: "100%" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <Text strong>Header media {index + 1}</Text>
                <Tag color={index === 0 ? "green" : "default"}>
                  {index === 0 ? "Shown in app" : "Backup"}
                </Tag>
              </div>
              {isVideoMediaUrl(item.url) ? (
                <video
                  src={item.url}
                  muted
                  loop
                  autoPlay
                  playsInline
                  controls
                  style={{
                    width: "100%",
                    aspectRatio: "9 / 8",
                    objectFit: "cover",
                    borderRadius: 10,
                    background: "#6A27D3",
                  }}
                />
              ) : (
                <Image
                  src={item.url}
                  alt={`Home header media ${index + 1}`}
                  preview={false}
                  width="100%"
                  style={{
                    height: "auto",
                    objectFit: "contain",
                    borderRadius: 10,
                    background: "#6A27D3",
                  }}
                />
              )}
              <Text type="secondary" style={{ fontSize: 12 }}>
                {isVideoMediaUrl(item.url) ? "Looping video" : "Image"} | Recommended: 1600 x 1422 px (9:8)
              </Text>
              <HomeMediaRouteField
                value={item.route}
                onChange={(route) => {
                  const next = [...items];
                  next[index] = { ...item, route };
                  onChange?.(next);
                }}
              />
              <Space wrap>
                <Button
                  icon={<UploadOutlined />}
                  loading={uploadingIndex === index}
                  onClick={() => openPicker(index)}
                >
                  Replace
                </Button>
                <Button
                  danger
                  icon={<DeleteOutlined />}
                  onClick={() => handleRemove(index)}
                >
                  Remove
                </Button>
              </Space>
            </Space>
          </Card>
        ))}

        <Card
          size="small"
          hoverable
          style={{ borderRadius: 10, borderStyle: "dashed" }}
          bodyStyle={{ padding: 14, height: "100%" }}
        >
          <div
            style={{
              minHeight: 220,
              height: "100%",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              alignItems: "center",
              gap: 12,
              textAlign: "center",
            }}
          >
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: 999,
                display: "grid",
                placeItems: "center",
                background: "color-mix(in srgb, var(--jf-primary) 8%, transparent)",
                color: "var(--jf-primary-text)",
              }}
            >
              <PlusOutlined style={{ fontSize: 20 }} />
            </div>
            <Space direction="vertical" size={2}>
              <Text strong>
                {items.length === 0 ? "Add header media" : "Add backup media"}
              </Text>
              <Text type="secondary">
                {items.length === 0
                  ? "This media fills the expanded customer app header."
                  : "Only item 1 is shown. Keep this as a replacement."}
              </Text>
              <Text type="secondary" style={{ fontSize: 12 }}>
                Best: 1600 x 1422 | Tall: 1600 x 1600 or 1600 x 1800 | MP4, WebM, GIF, WebP, PNG or JPG
              </Text>
            </Space>
            <Button
              type="dashed"
              icon={<UploadOutlined />}
              loading={uploadingIndex === items.length}
              onClick={() => openPicker(items.length)}
            >
              {items.length === 0 ? "Upload Media" : "Add Backup"}
            </Button>
          </div>
        </Card>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*,video/mp4,video/webm"
        hidden
        onChange={handleFileChange}
      />
    </Space>
  );
}

function CustomerImageListField({
  value,
  onChange,
  addLabel,
  itemLabel = "Image",
  scope,
  aspectRatio,
  recommendedSize,
}: {
  value?: CustomerHomeMediaItem[] | string[];
  onChange?: (value: CustomerHomeMediaItem[]) => void;
  addLabel: string;
  itemLabel?: string;
  scope: string;
  aspectRatio: string;
  recommendedSize?: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pendingIndexRef = useRef<number | null>(null);
  const { message } = App.useApp();
  const [uploadingIndex, setUploadingIndex] = useState<number | null>(null);
  const items = normalizeHomeMediaItems(value);

  const openPicker = (index: number) => {
    pendingIndexRef.current = index;
    inputRef.current?.click();
  };

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    const targetIndex = pendingIndexRef.current;
    if (!file || targetIndex == null) return;
    setUploadingIndex(targetIndex);
    try {
      const imageUrl = await uploadSettingsImage(file, scope);
      const next = [...items];
      if (targetIndex >= next.length) next.push({ url: imageUrl, route: "" });
      else next[targetIndex] = { ...next[targetIndex], url: imageUrl };
      onChange?.(next);
      void message.success("Image uploaded");
    } catch {
      void message.error("Image upload failed");
    } finally {
      setUploadingIndex(null);
      pendingIndexRef.current = null;
      event.target.value = "";
    }
  };

  return (
    <Space direction="vertical" size={14} style={{ width: "100%" }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 14,
        }}
      >
        {items.map((item, index) => (
          <Card
            key={`${item.url}-${index}`}
            size="small"
            bodyStyle={{ padding: 12 }}
          >
            <Space direction="vertical" size={10} style={{ width: "100%" }}>
              <Text strong>
                {itemLabel} {index + 1}
              </Text>
              <Image
                src={item.url}
                alt={`Image ${index + 1}`}
                preview={false}
                width="100%"
                style={{
                  aspectRatio,
                  objectFit: "cover",
                  borderRadius: 10,
                  background: "var(--jf-surface-muted)",
                }}
              />
              <HomeMediaRouteField
                value={item.route}
                onChange={(route) => {
                  const next = [...items];
                  next[index] = { ...item, route };
                  onChange?.(next);
                }}
              />
              <Space wrap>
                <Button
                  size="small"
                  icon={<UploadOutlined />}
                  loading={uploadingIndex === index}
                  onClick={() => openPicker(index)}
                >
                  Replace
                </Button>
                <Button
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  onClick={() => {
                    const next = [...items];
                    next.splice(index, 1);
                    onChange?.(next);
                  }}
                >
                  Remove
                </Button>
              </Space>
            </Space>
          </Card>
        ))}
        <Card
          size="small"
          hoverable
          style={{ borderRadius: 10, borderStyle: "dashed" }}
          bodyStyle={{ padding: 14, height: "100%" }}
          onClick={() => openPicker(items.length)}
        >
          <div
            style={{
              minHeight: 176,
              height: "100%",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              alignItems: "center",
              gap: 10,
              textAlign: "center",
            }}
          >
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 999,
                display: "grid",
                placeItems: "center",
                background: "color-mix(in srgb, var(--jf-primary) 8%, transparent)",
                color: "var(--jf-primary-text)",
              }}
            >
              {uploadingIndex === items.length ? (
                <Spin size="small" />
              ) : (
                <PlusOutlined style={{ fontSize: 18 }} />
              )}
            </div>
            <Space direction="vertical" size={2}>
              <Text strong>{addLabel}</Text>
              <Text type="secondary">Add another carousel card.</Text>
              <Text type="secondary" style={{ fontSize: 12 }}>
                Customer app ratio {aspectRatio.replace(/\s/g, "")}
                {recommendedSize ? ` · ${recommendedSize}` : ""}
              </Text>
            </Space>
          </div>
        </Card>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={handleFileChange}
      />
    </Space>
  );
}

interface MostBookedItemValue {
  serviceGroupId?: number;
  scopeType?: "GLOBAL" | "CITY" | "HUB";
  cityId?: number;
  hubId?: number;
  imageUrl?: string | null;
  sortOrder?: number;
  isActive?: boolean;
}

function CustomerMostBookedField({
  value,
  onChange,
  serviceGroups,
  cities,
  hubs,
}: {
  value?: MostBookedItemValue[];
  onChange?: (value: MostBookedItemValue[]) => void;
  serviceGroups: ServiceGroup[];
  cities: CityRecord[];
  hubs: HubRecord[];
}) {
  const items = Array.isArray(value) ? value : [];
  const patchItem = (index: number, patch: Partial<MostBookedItemValue>) => {
    const next = [...items];
    next[index] = { ...next[index], ...patch };
    onChange?.(next);
  };

  return (
    <Space direction="vertical" size={12} style={{ width: "100%" }}>
      {items.map((item, index) => (
        <Card key={index} size="small" bodyStyle={{ padding: 14 }}>
          <Row gutter={[14, 10]} align="middle">
            <Col xs={24} md={6}>
              <ImageUploadField
                value={item.imageUrl ?? ""}
                onChange={(imageUrl) => patchItem(index, { imageUrl })}
                onUpload={(file) => uploadSettingsImage(file, "settings/customer-most-booked")}
                helperText="Most Booked card image."
                recommendedRatio="16:10"
                recommendedSize="1600 x 1000"
                previewWidth={200}
                previewHeight={125}
              />
            </Col>
            <Col xs={24} md={18}>
              <Row gutter={[10, 10]}>
                <Col xs={24} md={12}>
                  <Select
                    value={item.serviceGroupId}
                    placeholder="Select service group"
                    options={serviceGroups.map((group) => ({ value: group.id, label: group.name }))}
                    onChange={(serviceGroupId) => patchItem(index, { serviceGroupId })}
                    style={{ width: "100%" }}
                  />
                </Col>
                <Col xs={24} md={12}>
                  <Select
                    value={item.scopeType ?? "GLOBAL"}
                    options={[
                      { value: "GLOBAL", label: "All regions (fallback)" },
                      { value: "CITY", label: "Specific city" },
                      { value: "HUB", label: "Specific hub" },
                    ]}
                    onChange={(scopeType) => patchItem(index, { scopeType, cityId: undefined, hubId: undefined })}
                    style={{ width: "100%" }}
                  />
                </Col>
                {item.scopeType === "CITY" && (
                  <Col xs={24} md={12}>
                    <Select
                      showSearch
                      optionFilterProp="label"
                      value={item.cityId}
                      placeholder="Select city"
                      options={cities.map((city) => ({ value: city.id, label: city.name }))}
                      onChange={(cityId) => patchItem(index, { cityId })}
                      style={{ width: "100%" }}
                    />
                  </Col>
                )}
                {item.scopeType === "HUB" && (
                  <Col xs={24} md={12}>
                    <Select
                      showSearch
                      optionFilterProp="label"
                      value={item.hubId}
                      placeholder="Select hub"
                      options={hubs.map((hub) => ({ value: hub.id, label: `${hub.name} (${hub.city?.name ?? "City"})` }))}
                      onChange={(hubId) => patchItem(index, { hubId })}
                      style={{ width: "100%" }}
                    />
                  </Col>
                )}
                <Col xs={12} md={6}>
                  <InputNumber
                    min={0}
                    value={item.sortOrder ?? index + 1}
                    onChange={(sortOrder) => patchItem(index, { sortOrder: Number(sortOrder ?? 0) })}
                    addonBefore="Order"
                    style={{ width: "100%" }}
                  />
                </Col>
                <Col xs={12} md={6}>
                  <Switch checked={item.isActive ?? true} checkedChildren="Visible" unCheckedChildren="Hidden" onChange={(isActive) => patchItem(index, { isActive })} />
                </Col>
                <Col xs={24} md={6}>
                  <Button danger icon={<DeleteOutlined />} onClick={() => onChange?.(items.filter((_, itemIndex) => itemIndex !== index))}>Remove</Button>
                </Col>
              </Row>
            </Col>
          </Row>
        </Card>
      ))}
      <Button
        type="dashed"
        icon={<PlusOutlined />}
        onClick={() => onChange?.([...items, { scopeType: "GLOBAL", sortOrder: items.length + 1, isActive: true }])}
      >
        Add Most Booked Card
      </Button>
    </Space>
  );
}

interface CustomerBlogPostValue {
  title?: string;
  subtitle?: string;
  imageUrl?: string | null;
  body?: string;
  sortOrder?: number;
  isActive?: boolean;
}

function CustomerBlogPostsField({
  value,
  onChange,
}: {
  value?: CustomerBlogPostValue[];
  onChange?: (value: CustomerBlogPostValue[]) => void;
}) {
  const items = normalizeBlogPosts(value);
  const patchItem = (index: number, patch: Partial<CustomerBlogPostValue>) => {
    const next = [...items];
    next[index] = { ...next[index], ...patch };
    onChange?.(next);
  };

  return (
    <Space direction="vertical" size={12} style={{ width: "100%" }}>
      {items.map((item, index) => (
        <Card key={index} size="small" bodyStyle={{ padding: 14 }}>
          <Row gutter={14}>
            <Col xs={24} md={8}>
              <ImageUploadField
                value={item.imageUrl ?? ""}
                onChange={(imageUrl) => patchItem(index, { imageUrl })}
                onUpload={(file) => uploadSettingsImage(file, "settings/customer-blogs")}
                helperText="Customer app expects a 4:3 blog cover."
                recommendedRatio="4:3"
                recommendedSize="1200 x 900"
                previewWidth={200}
                previewHeight={150}
                emptyLabel="Blog cover"
              />
            </Col>
            <Col xs={24} md={16}>
              <Space direction="vertical" size={10} style={{ width: "100%" }}>
                <Input
                  placeholder="Blog title"
                  value={item.title}
                  onChange={(event) => patchItem(index, { title: event.target.value })}
                />
                <Input
                  placeholder="Short subtitle"
                  value={item.subtitle}
                  onChange={(event) => patchItem(index, { subtitle: event.target.value })}
                />
                <TextArea
                  rows={4}
                  placeholder="Blog body"
                  value={item.body}
                  onChange={(event) => patchItem(index, { body: event.target.value })}
                />
                <Space wrap>
                  <InputNumber
                    placeholder="Order"
                    value={item.sortOrder ?? index + 1}
                    onChange={(sortOrder) => patchItem(index, { sortOrder: Number(sortOrder ?? 0) })}
                  />
                  <Switch
                    checked={item.isActive ?? true}
                    checkedChildren="Active"
                    unCheckedChildren="Hidden"
                    onChange={(isActive) => patchItem(index, { isActive })}
                  />
                  <Button
                    danger
                    icon={<DeleteOutlined />}
                    onClick={() => {
                      const next = [...items];
                      next.splice(index, 1);
                      onChange?.(next);
                    }}
                  >
                    Remove
                  </Button>
                </Space>
              </Space>
            </Col>
          </Row>
        </Card>
      ))}
      <Button
        icon={<PlusOutlined />}
        onClick={() =>
          onChange?.([
            ...items,
            {
              title: "New blog post",
              subtitle: "",
              body: "",
              imageUrl: "",
              sortOrder: items.length + 1,
              isActive: true,
            },
          ])
        }
      >
        Add Blog Post
      </Button>
    </Space>
  );
}

interface CustomerAboutSectionValue {
  title?: string;
  body?: string;
  imageUrl?: string | null;
  sortOrder?: number;
}

function CustomerAboutSectionsField({
  value,
  onChange,
}: {
  value?: CustomerAboutSectionValue[];
  onChange?: (value: CustomerAboutSectionValue[]) => void;
}) {
  const items = normalizeAboutSections(value);
  const patchItem = (index: number, patch: Partial<CustomerAboutSectionValue>) => {
    const next = [...items];
    next[index] = { ...next[index], ...patch };
    onChange?.(next);
  };

  return (
    <Space direction="vertical" size={14} style={{ width: "100%" }}>
      {items.map((item, index) => (
        <Card
          key={index}
          size="small"
          style={{ borderRadius: 14 }}
          bodyStyle={{ padding: 16 }}
        >
          <Row gutter={16} align="top">
            <Col xs={24} md={7}>
              <ImageUploadField
                value={item.imageUrl ?? ""}
                onChange={(imageUrl) => patchItem(index, { imageUrl })}
                onUpload={(file) => uploadSettingsImage(file, "settings/customer-about")}
                helperText="Customer app expects a 4:3 about-section image."
                recommendedRatio="4:3"
                recommendedSize="1200 x 900"
                previewWidth={200}
                previewHeight={150}
                emptyLabel="About section image"
              />
            </Col>
            <Col xs={24} md={12}>
              <Space direction="vertical" size={10} style={{ width: "100%" }}>
                <Input
                  placeholder="Section title"
                  value={item.title}
                  onChange={(event) => patchItem(index, { title: event.target.value })}
                />
                <TextArea
                  rows={4}
                  placeholder="Section text"
                  value={item.body}
                  onChange={(event) => patchItem(index, { body: event.target.value })}
                />
                <Space wrap>
                  <InputNumber
                    placeholder="Order"
                    value={item.sortOrder ?? index + 1}
                    onChange={(sortOrder) => patchItem(index, { sortOrder: Number(sortOrder ?? 0) })}
                  />
                  <Button
                    danger
                    icon={<DeleteOutlined />}
                    onClick={() => {
                      const next = [...items];
                      next.splice(index, 1);
                      onChange?.(next);
                    }}
                  >
                    Remove
                  </Button>
                </Space>
              </Space>
            </Col>
            <Col xs={24} md={5}>
              <div
                style={{
                  minHeight: 180,
                  borderRadius: 16,
                  padding: 14,
                  background:
                    "linear-gradient(180deg, color-mix(in srgb, var(--jf-primary) 10%, transparent), color-mix(in srgb, var(--jf-primary) 3%, transparent))",
                  border: "1px solid color-mix(in srgb, var(--jf-primary) 16%, transparent)",
                }}
              >
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Customer preview
                </Text>
                <Title level={5} style={{ margin: "12px 0 6px" }}>
                  {item.title || `Section ${index + 1}`}
                </Title>
                <Paragraph
                  type="secondary"
                  ellipsis={{ rows: 4 }}
                  style={{ margin: 0, fontSize: 13 }}
                >
                  {item.body || `Add text and an image to this About ${PRODUCT_NAME} block.`}
                </Paragraph>
              </div>
            </Col>
          </Row>
        </Card>
      ))}
      <Button
        icon={<PlusOutlined />}
        onClick={() =>
          onChange?.([
            ...items,
            {
              title: "New section",
              body: "",
              imageUrl: "",
              sortOrder: items.length + 1,
            },
          ])
        }
      >
        Add About Section
      </Button>
    </Space>
  );
}

interface ReviewReelValue {
  videoUrl?: string;
  imageUrl?: string | null;
  thumbnailUrl?: string | null;
  mediaType?: "IMAGE" | "VIDEO";
  serviceGroupId?: number;
  serviceGroupName?: string;
  reviewer?: string;
  rating?: string;
  headline?: string;
  review?: string;
}

function CustomerReviewReelsField({
  value,
  onChange,
  serviceGroups,
}: {
  value?: ReviewReelValue[];
  onChange?: (value: ReviewReelValue[]) => void;
  serviceGroups: ServiceGroup[];
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pendingUploadRef = useRef<{
    serviceGroupId: number;
    serviceGroupName: string;
    index?: number;
  } | null>(null);
  const { message } = App.useApp();
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [activeGroupKey, setActiveGroupKey] = useState<string | undefined>();
  const items = normalizeReviewReels(value);

  const patchItem = (index: number, patch: Partial<ReviewReelValue>) => {
    const next = [...items];
    next[index] = { ...next[index], ...patch };
    onChange?.(next);
  };

  const openPicker = (
    serviceGroupId: number,
    serviceGroupName: string,
    index?: number,
  ) => {
    pendingUploadRef.current = { serviceGroupId, serviceGroupName, index };
    inputRef.current?.click();
  };

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    const pending = pendingUploadRef.current;
    if (!file || !pending) return;
    const key = `${pending.serviceGroupId}:${pending.index ?? "new"}`;
    setUploadingKey(key);
    try {
      const media = await uploadSettingsMedia(
        file,
        "settings/customer-review-reels",
      );
      if (pending.index == null) {
        onChange?.([
          ...items,
          {
            videoUrl: media.videoUrl ?? media.mediaUrl,
            imageUrl: media.imageUrl,
            mediaType: media.mediaType,
            serviceGroupId: pending.serviceGroupId,
            serviceGroupName: pending.serviceGroupName,
            rating: "4.9",
          },
        ]);
      } else {
        patchItem(pending.index, {
          videoUrl: media.videoUrl ?? media.mediaUrl,
          imageUrl: media.imageUrl,
          mediaType: media.mediaType,
          serviceGroupId: pending.serviceGroupId,
          serviceGroupName: pending.serviceGroupName,
        });
      }
      void message.success("Reel video uploaded");
    } catch (error) {
      void message.error(getApiErrorMessage(error, "Video upload failed"));
    } finally {
      setUploadingKey(null);
      pendingUploadRef.current = null;
      event.target.value = "";
    }
  };

  if (serviceGroups.length === 0) {
    return (
      <Empty description="Create service groups first, then add reels group-wise." />
    );
  }

  const resolvedActiveKey =
    activeGroupKey && serviceGroups.some((group) => String(group.id) === activeGroupKey)
      ? activeGroupKey
      : String(serviceGroups[0]!.id);

  const renderGroupReels = (group: ServiceGroup) => {
    const groupItems = items
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => item.serviceGroupId === group.id);

    return (
      <Card
        size="small"
        title={
          <Space>
            <Text strong>{group.name} video reels</Text>
            <Tag color={groupItems.length ? "purple" : "default"}>
              {groupItems.length} reels
            </Tag>
          </Space>
        }
        extra={
          <Button
            size="small"
            type="primary"
            icon={<PlusOutlined />}
            loading={uploadingKey === `${group.id}:new`}
            onClick={() => openPicker(group.id, group.name)}
          >
            Add Reel
          </Button>
        }
        bodyStyle={{ padding: 14 }}
      >
        <Paragraph type="secondary" style={{ marginTop: 0 }}>
          These reels will show only when a customer taps the {group.name}{" "}
          review card. Large files may take longer to upload depending on the
          connection.
        </Paragraph>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(190px, 220px))",
            gap: 12,
            alignItems: "start",
          }}
        >
          {groupItems.map(({ item, index }, reelIndex) => (
            <Card
              key={index}
              size="small"
              style={{ maxWidth: 220 }}
              bodyStyle={{ padding: 10 }}
            >
              <Space
                direction="vertical"
                size={9}
                style={{ width: "100%" }}
              >
                <ReelMediaPreview
                  item={item}
                  label={`${group.name} reel ${reelIndex + 1}`}
                />
                <ImageUploadField
                  value={item.thumbnailUrl}
                  onChange={(url) => patchItem(index, { thumbnailUrl: url })}
                  onUpload={(file) =>
                    uploadSettingsImage(
                      file,
                      "settings/customer-review-reel-thumbnails",
                    )
                  }
                  compact
                  helperText="Customer app expects a vertical 9:16 review thumbnail."
                  recommendedRatio="9:16"
                  recommendedSize="1080 x 1920"
                  previewWidth={120}
                  previewHeight={180}
                  emptyLabel="Reel thumbnail"
                />
                <Input
                  placeholder="Reviewer name"
                  value={item.reviewer}
                  onChange={(e) =>
                    patchItem(index, { reviewer: e.target.value })
                  }
                />
                <Input
                  placeholder="Rating, e.g. 4.9"
                  value={item.rating}
                  onChange={(e) => patchItem(index, { rating: e.target.value })}
                />
                <Input
                  placeholder="Headline"
                  value={item.headline}
                  onChange={(e) =>
                    patchItem(index, { headline: e.target.value })
                  }
                />
                <TextArea
                  rows={2}
                  placeholder="Short customer review"
                  value={item.review}
                  onChange={(e) => patchItem(index, { review: e.target.value })}
                />
                <Space wrap>
                  <Button
                    size="small"
                    icon={<UploadOutlined />}
                    loading={uploadingKey === `${group.id}:${index}`}
                    onClick={() => openPicker(group.id, group.name, index)}
                  >
                    Replace
                  </Button>
                  <Button
                    size="small"
                    danger
                    icon={<DeleteOutlined />}
                    onClick={() => {
                      const next = [...items];
                      next.splice(index, 1);
                      onChange?.(next);
                    }}
                  >
                    Remove
                  </Button>
                </Space>
              </Space>
            </Card>
          ))}
          {groupItems.length === 0 && (
            <Card
              size="small"
              hoverable
              style={{
                maxWidth: 220,
                borderRadius: 10,
                borderStyle: "dashed",
              }}
              bodyStyle={{ height: "100%", padding: 12 }}
              onClick={() => openPicker(group.id, group.name)}
            >
              <div
                style={{
                  minHeight: 160,
                  height: "100%",
                  display: "grid",
                  placeItems: "center",
                  textAlign: "center",
                }}
              >
                <Space direction="vertical" align="center" size={8}>
                  {uploadingKey === `${group.id}:new` ? (
                    <Spin size="small" />
                  ) : (
                    <PlusOutlined style={{ color: "var(--jf-primary-text)" }} />
                  )}
                  <Text strong>Add first {group.name} reel</Text>
                  <Text type="secondary">This group has no reels yet.</Text>
                </Space>
              </div>
            </Card>
          )}
        </div>
      </Card>
    );
  };

  return (
    <Space direction="vertical" size={14} style={{ width: "100%" }}>
      <Tabs
        type="card"
        activeKey={resolvedActiveKey}
        onChange={setActiveGroupKey}
        items={serviceGroups.map((group) => {
          const count = items.filter((item) => item.serviceGroupId === group.id).length;
          return {
            key: String(group.id),
            label: `${group.name} (${count})`,
            children: renderGroupReels(group),
          };
        })}
      />
      <input
        ref={inputRef}
        type="file"
        accept="video/*"
        hidden
        onChange={handleFileChange}
      />
    </Space>
  );
}

function ReelMediaPreview({
  item,
  label,
}: {
  item: ReviewReelValue;
  label: string;
}) {
  const videoUrl = item.videoUrl?.trim();
  const thumbnailUrl = item.thumbnailUrl?.trim();
  const imageUrl = item.imageUrl?.trim();

  if (videoUrl) {
    return (
      <video
        src={videoUrl}
        controls
        muted
        playsInline
        style={{
          width: "100%",
          aspectRatio: "9 / 14",
          objectFit: "cover",
          borderRadius: 10,
          background: "#0f172a",
          display: "block",
        }}
      />
    );
  }

  return (
    <Image
      src={thumbnailUrl || imageUrl}
      alt={label}
      preview={false}
      width="100%"
      fallback=""
      style={{
        aspectRatio: "9 / 14",
        objectFit: "cover",
        borderRadius: 10,
        background: "var(--jf-surface-muted)",
      }}
    />
  );
}

function TimePickerWrapper({
  value,
  onChange,
}: {
  value?: string;
  onChange?: (v: string) => void;
}) {
  const dayjsValue: Dayjs | undefined = value
    ? dayjs(value, "HH:mm")
    : undefined;
  return (
    <TimePicker
      format="h:mm A"
      value={dayjsValue}
      onChange={(d) => onChange?.(d ? d.format("HH:mm") : "")}
      style={{ width: "100%" }}
    />
  );
}

interface CycleTier {
  orders: number;
  bonus: number;
  label?: string;
}
interface CycleValue {
  windowHours: number;
  tiers: CycleTier[];
}

function IncentiveCycleEditor({
  value,
  onChange,
}: {
  value?: CycleValue;
  onChange?: (v: CycleValue) => void;
}) {
  const [fallback, setFallback] = useState<CycleValue>({
    windowHours: 24,
    tiers: [],
  });

  const local = value ?? fallback;

  const emit = (v: CycleValue) => {
    if (!value) setFallback(v);
    onChange?.(v);
  };

  return (
    <Card size="small" style={{ background: "var(--ant-color-fill-alter)" }}>
      <Form.Item label="Cycle window (hours)" style={{ marginBottom: 12 }}>
        <InputNumber
          min={1}
          max={168}
          value={local.windowHours}
          onChange={(v) =>
            emit({ ...local, windowHours: typeof v === "number" ? v : 24 })
          }
        />
      </Form.Item>
      <Text strong>Tiers</Text>
      {local.tiers.map((t, i) => (
        <Row gutter={8} key={i} style={{ marginTop: 8 }}>
          <Col span={6}>
            <InputNumber
              addonBefore="Orders"
              min={1}
              value={t.orders}
              style={{ width: "100%" }}
              onChange={(v) => {
                const tiers = [...local.tiers];
                tiers[i] = { ...t, orders: typeof v === "number" ? v : 1 };
                emit({ ...local, tiers });
              }}
            />
          </Col>
          <Col span={6}>
            <InputNumber
              addonBefore="₹"
              min={0}
              value={t.bonus}
              style={{ width: "100%" }}
              onChange={(v) => {
                const tiers = [...local.tiers];
                tiers[i] = { ...t, bonus: typeof v === "number" ? v : 0 };
                emit({ ...local, tiers });
              }}
            />
          </Col>
          <Col span={9}>
            <Input
              placeholder="Label (optional)"
              value={t.label}
              onChange={(e) => {
                const tiers = [...local.tiers];
                tiers[i] = { ...t, label: e.target.value };
                emit({ ...local, tiers });
              }}
            />
          </Col>
          <Col span={3}>
            <Button
              danger
              onClick={() =>
                emit({ ...local, tiers: local.tiers.filter((_, j) => j !== i) })
              }
            >
              Remove
            </Button>
          </Col>
        </Row>
      ))}
      <Button
        type="dashed"
        block
        style={{ marginTop: 8 }}
        onClick={() =>
          emit({ ...local, tiers: [...local.tiers, { orders: 1, bonus: 0 }] })
        }
      >
        + Add tier
      </Button>
    </Card>
  );
}

// ── Type helpers ───────────────────────────────────────────────────────

function isLongField(row: AppSettingRow): boolean {
  return (
    isLongContentField(row) ||
    row.key === "incentives.cycle" ||
    row.key === "schedule.weeklyOffs" ||
    row.key === "notifications.bookingRescheduleBody"
  );
}

function isCustomerHomeBannerSettingKey(key: string): boolean {
  return (
    key === CUSTOMER_HOME_BANNER_LIST_KEY ||
    CUSTOMER_HOME_BANNER_LEGACY_KEYS.includes(
      key as (typeof CUSTOMER_HOME_BANNER_LEGACY_KEYS)[number],
    )
  );
}

function isCustomerHomeMediaSettingKey(key: string): boolean {
  return (
    isCustomerHomeBannerSettingKey(key) || CUSTOMER_HOME_MEDIA_KEYS.has(key)
  );
}

function getJsonArraySetting(rows: AppSettingRow[], key: string) {
  const row = rows.find((item) => item.key === key);
  return Array.isArray(row?.parsedValue) ? row!.parsedValue : [];
}

function getCustomerHomeBannerUrls(rows: AppSettingRow[]) {
  const dynamicRow = rows.find(
    (row) => row.key === CUSTOMER_HOME_BANNER_LIST_KEY,
  );
  const dynamicUrls = normalizeBannerUrls(dynamicRow?.parsedValue);
  if (dynamicUrls.length > 0) {
    return dynamicUrls;
  }

  return normalizeBannerUrls(
    CUSTOMER_HOME_BANNER_LEGACY_KEYS.map(
      (key) => rows.find((row) => row.key === key)?.value ?? "",
    ),
  );
}

function isLongContentField(row: AppSettingRow): boolean {
  const subKey = row.key.split(".").slice(1).join(".");
  return (
    CONTENT_CATEGORIES.has(row.category) && LONG_CONTENT_FIELDS.has(subKey)
  );
}

function uiValue(row: AppSettingRow): unknown {
  switch (row.type) {
    case "BOOLEAN":
      return row.value === "true" || row.value === "1";
    case "NUMBER":
      return Number(row.value);
    case "JSON":
      try {
        return JSON.parse(row.value);
      } catch {
        return null;
      }
    default:
      return row.value;
  }
}

function serialize(row: AppSettingRow, raw: unknown): string {
  if (raw == null) return "";
  switch (row.type) {
    case "BOOLEAN":
      return raw ? "true" : "false";
    case "NUMBER":
      return String(raw);
    case "JSON":
      return typeof raw === "string" ? raw : JSON.stringify(raw);
    default:
      return String(raw);
  }
}

function normalizeBannerUrls(raw: unknown): string[] {
  return normalizeHomeMediaItems(raw).map((item) => item.url);
}

function normalizeHomeMediaItems(raw: unknown): CustomerHomeMediaItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (typeof item === "string") {
      const url = item.trim();
      return url ? [{ url, route: "" }] : [];
    }
    if (!item || typeof item !== "object") return [];
    const value = item as Record<string, unknown>;
    const url = String(value.url ?? value.imageUrl ?? value.mediaUrl ?? "").trim();
    return url ? [{ url, route: String(value.route ?? "").trim() }] : [];
  });
}

function isVideoMediaUrl(value: string): boolean {
  const path = value.split(/[?#]/, 1)[0]?.toLowerCase() ?? "";
  return [".mp4", ".m4v", ".mov", ".webm"].some((extension) =>
    path.endsWith(extension),
  );
}

function normalizeReviewReels(raw: unknown): ReviewReelValue[] {
  if (!Array.isArray(raw)) return [];
  const reels: ReviewReelValue[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const value = item as Record<string, unknown>;
    const serviceGroupId =
      typeof value.serviceGroupId === "number"
        ? value.serviceGroupId
        : Number(value.serviceGroupId) || undefined;
    reels.push({
      videoUrl: String(value.videoUrl ?? "").trim() || undefined,
      imageUrl: String(value.imageUrl ?? "").trim() || undefined,
      thumbnailUrl: String(value.thumbnailUrl ?? "").trim() || undefined,
      mediaType:
        value.mediaType === "VIDEO" || value.mediaType === "IMAGE"
          ? value.mediaType
          : String(value.videoUrl ?? "").trim()
            ? "VIDEO"
            : undefined,
      serviceGroupId,
      serviceGroupName:
        String(value.serviceGroupName ?? "").trim() || undefined,
      reviewer: String(value.reviewer ?? "").trim() || undefined,
      rating: String(value.rating ?? "").trim() || undefined,
      headline: String(value.headline ?? "").trim() || undefined,
      review: String(value.review ?? "").trim() || undefined,
    });
  }
  return reels;
}

function normalizeBlogPosts(raw: unknown): CustomerBlogPostValue[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, index) => {
    const value = item && typeof item === "object" ? item as Record<string, unknown> : {};
    return {
      title: String(value.title ?? ""),
      subtitle: String(value.subtitle ?? ""),
      imageUrl: String(value.imageUrl ?? "").trim(),
      body: String(value.body ?? ""),
      sortOrder: Number(value.sortOrder ?? index + 1),
      isActive: value.isActive !== false,
    };
  });
}

function normalizeAboutSections(raw: unknown): CustomerAboutSectionValue[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, index) => {
    const value = item && typeof item === "object" ? item as Record<string, unknown> : {};
    return {
      title: String(value.title ?? ""),
      body: String(value.body ?? ""),
      imageUrl: String(value.imageUrl ?? "").trim(),
      sortOrder: Number(value.sortOrder ?? index + 1),
    };
  });
}

function sanitizeCustomerListSetting(key: string, raw: unknown) {
  if (
    key === CUSTOMER_HOME_BANNER_LIST_KEY ||
    key === CUSTOMER_HOME_SPOTLIGHT_LIST_KEY ||
    key === CUSTOMER_HOME_OFFER_LIST_KEY ||
    key === CUSTOMER_HOME_REFERRAL_LIST_KEY
  ) {
    return normalizeHomeMediaItems(raw);
  }
  if (key === CUSTOMER_BLOG_POSTS_KEY) {
    return normalizeBlogPosts(raw).filter(
      (item) => item.title?.trim() || item.body?.trim() || item.imageUrl,
    );
  }
  if (key === CUSTOMER_ABOUT_SECTIONS_KEY) {
    return normalizeAboutSections(raw).filter(
      (item) => item.title?.trim() || item.body?.trim() || item.imageUrl,
    );
  }
  if (key === CUSTOMER_HOME_MOST_BOOKED_KEY) {
    return Array.isArray(raw)
      ? raw.filter((item) => item && typeof item === "object" && Number((item as MostBookedItemValue).serviceGroupId) > 0)
      : [];
  }
  return raw ?? [];
}

