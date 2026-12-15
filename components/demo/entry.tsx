"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRightOutlined } from "@ant-design/icons";
import { ThemeSwitcher } from "@/components/layout/theme-switcher";
import apiClient from "@/services/api/client";
import { useAuthStore } from "@/stores/auth-store";
import type { LoginResponse } from "@/types";
import { useDemoControls } from "./controls";
import styles from "./entry.module.css";

const profiles = [
  ["Super Admin", "All regions and permissions"],
  ["Admin", "Operations and reporting"],
  ["Operations", "Bookings across all hubs"],
  ["HR", "Staff and attendance"],
  ["Area Manager", "Regional operations"],
  ["Supervisor", "Local assignments"],
  ["Tele Sales Executive", "Customers and bookings"],
  ["Password setup", "Simulated first sign-in"],
  ["Pending verification", "Simulated approval"],
];

export function DemoEntry({ setup = false }: { setup?: boolean }) {
  const [profile, choose] = useState(1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const qc = useQueryClient();
  const { reset, download } = useDemoControls();
  const user = useAuthStore(s => s.user);
  const pending = setup && user && (user.mustResetPassword || user.verificationStatus !== "VERIFIED");
  const action = user?.mustResetPassword ? "Simulate password change" : "Simulate approval";

  async function enter() {
    setBusy(true);
    setError("");
    try {
      await qc.cancelQueries();
      const response = await apiClient.post<{data: LoginResponse}>(
        pending ? "/demo/complete-setup" : "/auth/dashboard/login", pending ? {} : { profileId: profile });
      const { user, accessToken, refreshToken } = response.data.data;
      qc.clear();
      useAuthStore.getState().setAuth(user, accessToken, refreshToken);
      router.replace(user.mustResetPassword ? "/set-password" : user.verificationStatus !== "VERIFIED" ? "/verification" : "/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cannot open the local demo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={styles.page}>
      <section className={styles.panel} aria-labelledby="demo-title">
        <header><strong>ServeFlow</strong><ThemeSwitcher /></header>
        <p className={styles.label}>Local demo · Fictional data</p>
        <h1 id="demo-title">{pending ? action : "Choose a demo role"}</h1>
        <p>{pending ? "Complete this step locally. No password or documents are required." :
          "Changes stay in this browser. Choose a role to preview its permissions."}</p>
        {!pending && <>
          <label htmlFor="profile">Demo profile</label>
          <select id="profile" value={profile} onChange={e => choose(Number(e.target.value))} disabled={busy}>
            {profiles.map(([role], i) => <option key={role} value={i + 1}>{role}</option>)}
          </select>
          <p className={styles.hint}>{profiles[profile - 1][1]}</p>
        </>}
        {error && <p role="alert">{error}</p>}
        <button className={styles.enter} type="button" disabled={busy} onClick={enter}>
          {busy ? "Opening…" : pending ? action : "Open dashboard"} <ArrowRightOutlined />
        </button>
        <footer>
          {pending && <button onClick={() => { useAuthStore.getState().logout(); router.replace("/login"); }}>Choose another role</button>}
          <button onClick={download}>Export local data</button>
          <button disabled={busy} onClick={() => { setError(""); reset(); }}>Reset demo data</button>
        </footer>
      </section>
    </main>
  );
}
