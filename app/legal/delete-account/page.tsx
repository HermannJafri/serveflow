import { PRODUCT_NAME } from "@/constants/product";
import styles from "../[doc]/legal.module.css";

export const metadata = { title: "Reset demo data" };

export default function DeleteAccountPage() {
  return (
    <main className={styles.page}>
      <article className={styles.sheet}>
        <p className={styles.brand}>{PRODUCT_NAME}</p>
        <h1 className={styles.title}>Remove demo data</h1>
        <p>This portfolio uses local, fictional profiles. No online account is created.</p>
        <p>Choose Reset demo data from the account menu or role selector to undo local changes.
          Clearing this site’s storage in your browser removes the local dataset completely.</p>
      </article>
    </main>
  );
}
