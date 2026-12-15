import { PRODUCT_NAME } from "@/constants/product";
import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";
import styles from "./legal.module.css";

interface LegalDoc {
  title: string;
  /** Which app this belongs to, shown under the title. */
  audience: string;
  group: "heroContent" | "customerContent";
  key: "privacyPolicy" | "termsAndConditions";
}

const DOCS: Record<string, LegalDoc> = {
  privacy: {
    title: "Privacy Policy",
    audience: `${PRODUCT_NAME} — customer app`,
    group: "customerContent",
    key: "privacyPolicy",
  },
  terms: {
    title: "Terms and Conditions",
    audience: `${PRODUCT_NAME} — customer app`,
    group: "customerContent",
    key: "termsAndConditions",
  },
  "hero-privacy": {
    title: "Privacy Policy",
    audience: `${PRODUCT_NAME} Hero — service partner app`,
    group: "heroContent",
    key: "privacyPolicy",
  },
  "hero-terms": {
    title: "Terms and Conditions",
    audience: `${PRODUCT_NAME} Hero — service partner app`,
    group: "heroContent",
    key: "termsAndConditions",
  },
};

// Available at build time as well as on direct visits, without storage or an API.
function demoDocument(doc: LegalDoc) {
  return doc.key === "privacyPolicy"
    ? "This portfolio uses fictional records saved in your browser. Do not enter personal or payment information. Use Reset demo data to restore the sample records."
    : "This is a simulated workspace. Bookings, assignments, payments and messages do not create real orders or contact anyone.";
}

export async function generateStaticParams() {
  return Object.keys(DOCS).map((docSlug) => ({ doc: docSlug }));
}

export async function generateMetadata({ params }: { params: Promise<{ doc: string }> }) {
  const { doc } = await params;
  const entry = DOCS[doc];
  if (!entry) return { title: "Not found" };
  return {
    title: { absolute: `${entry.title} — ${entry.audience}` },
    description: `${entry.title} for ${entry.audience}.`,
  };
}

export default async function LegalPage({ params }: { params: Promise<{ doc: string }> }) {
  const { doc } = await params;
  const entry = DOCS[doc];
  if (!entry) notFound();

  const markdown = demoDocument(entry);

  return (
    <main className={styles.page}>
      <article className={styles.sheet}>
        <header className={styles.header}>
          <p className={styles.brand}>{PRODUCT_NAME}</p>
          <h1 className={styles.title}>{entry.title}</h1>
          <p className={styles.audience}>{entry.audience}</p>
        </header>

        <div className={styles.body}>
          <ReactMarkdown>{markdown}</ReactMarkdown>
        </div>
        <footer className={styles.footer}>{PRODUCT_NAME} portfolio demo</footer>
      </article>
    </main>
  );
}
