"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PRODUCT_NAME } from "@/constants/product";
import { ProductWordmark } from "@/components/layout/product-wordmark";
import { ThemeSwitcher } from "@/components/layout/theme-switcher";
import { useRouter } from "next/navigation";
import { App, Button, Modal, Spin, Typography } from "antd";
import { CameraOutlined, EnvironmentOutlined } from "@ant-design/icons";
import { useQueryClient } from "@tanstack/react-query";
import { getApiErrorMessage } from "@/lib/utils/errors";
import apiClient from "@/services/api/client";
import { useAuthStore } from "@/stores/auth-store";
import type { AttendanceCaptureResult } from "@/types";
import { loginToDashboard } from "../services/auth-service";

const { Text } = Typography;

interface LoginFormValues {
  username: string;
  password: string;
  remember: boolean;
}

/**
 * The two points on the brand wash.
 *
 * The design puts a live booking count here. This screen runs before anyone
 * has signed in, so there is no count to read — and publishing today's volume
 * to an unauthenticated page would leak it to anyone who loads the URL. These
 * say what this console actually does instead.
 */
const BRAND_POINTS = [
  {
    title: "Selfie + location check-in",
    sub: "Attendance is punched as you sign in",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M20 10c0 6-8 11-8 11s-8-5-8-11a8 8 0 0 1 16 0Z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
    ),
  },
  {
    title: "Role-based access",
    sub: "Every sign-in is logged",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    ),
  },
];

export function LoginView() {
  const router = useRouter();
  const { message, modal } = App.useApp();
  const qc = useQueryClient();
  const [loading, setLoading] = useState(false);
  const setAuth = useAuthStore((state) => state.setAuth);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const authHydrated = useAuthStore((state) => state.hasHydrated);

  // Selfie + location capture
  const [captureOpen, setCaptureOpen] = useState(false);
  const [pendingCreds, setPendingCreds] = useState<LoginFormValues | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [coordError, setCoordError] = useState<string | null>(null);
  // True only while a lookup is actually in flight, so a failed one stops
  // disabling the button forever.
  const [locating, setLocating] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // The form itself. The design consolidates validation into one message
  // above the button rather than a note under each field, so the state is
  // held here instead of by an antd Form.
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [formError, setFormError] = useState("");

  // The design puts a live status light on the wash. Rather than assert
  // "all systems operational" — which this page has no way to know — it
  // reports something it can check and staff actually need: whether the API
  // answers at all. A failed sign-in then has an obvious first suspect.
  const [apiReachable, setApiReachable] = useState<"checking" | "up" | "down">("checking");

  useEffect(() => {
    if (authHydrated && isAuthenticated()) {
      router.replace("/");
    }
  }, [authHydrated, isAuthenticated, router]);

  // Probed through the same client the sign-in itself uses, so the answer
  // covers the proxy and not just the API host. /public/cities needs no token
  // and returns a handful of rows.
  useEffect(() => {
    let active = true;
    apiClient
      .get("/public/cities")
      .then(() => { if (active) setApiReachable("up"); })
      .catch(() => { if (active) setApiReachable("down"); });
    return () => { active = false; };
  }, []);

  /**
   * Asks the phone where it is, twice if it has to.
   *
   * One attempt at enableHighAccuracy with a 10-second timeout and no
   * maximumAge was losing people indoors every single morning: high accuracy
   * means GPS, GPS under a roof can take far longer than ten seconds or never
   * arrive at all, and refusing a cached fix threw away the perfectly good one
   * the phone already had from a minute ago.
   *
   * So: a precise fix first, given real time and allowed to reuse a recent one;
   * then, if that fails, the coarse network fix, which is what actually works
   * inside a building. Only when both fail is it an error — and even then
   * signing in still works, it is attendance that cannot be marked.
   */
  const requestLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setCoordError("This browser cannot share a location");
      return;
    }
    setCoordError(null);
    setLocating(true);
    const ok = (pos: GeolocationPosition) => {
      setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      setLocating(false);
    };
    const giveUp = (err: GeolocationPositionError) => {
      setLocating(false);
      setCoordError(
        err.code === err.PERMISSION_DENIED
          ? "Location permission is off for this site"
          : "Could not get your location",
      );
    };
    navigator.geolocation.getCurrentPosition(ok, () => {
      navigator.geolocation.getCurrentPosition(ok, giveUp, {
        enableHighAccuracy: false,
        timeout: 15_000,
        maximumAge: 300_000,
      });
    }, { enableHighAccuracy: true, timeout: 20_000, maximumAge: 60_000 });
  }, []);

  // Start camera + ask geolocation when capture modal opens
  useEffect(() => {
    if (!captureOpen) return;
    let active = true;

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "user", width: 480, height: 480 } })
      .then((s) => {
        if (!active) { s.getTracks().forEach((t) => t.stop()); return; }
        setStream(s);
        // NOTE: don't assign srcObject here — the <video> element doesn't exist yet
        // because it's conditionally rendered only when `stream` is truthy. A separate
        // effect below handles the assignment after React commits the new render.
      })
      .catch((err) => {
        void message.warning(`Camera blocked: ${err?.message ?? "permission denied"}`);
      });

    // Starting the geolocation lookup is exactly the "synchronise with an
    // external system" an effect is for; the flag it flips is the spinner for
    // that lookup, and every other setState here happens in the browser's own
    // callbacks. The rule cannot tell the two apart.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    requestLocation();

    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [captureOpen]);

  // Bind the stream to the <video> element AFTER it's mounted.
  // This fixes the race where stream resolves before the video element renders.
  useEffect(() => {
    if (stream && videoRef.current && !photoDataUrl) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(() => { /* autoplay errors are fine, video will start on user interaction */ });
    }
  }, [stream, photoDataUrl, captureOpen]);

  const stopCamera = () => {
    stream?.getTracks().forEach((t) => t.stop());
    setStream(null);
  };

  const capturePhoto = () => {
    if (!videoRef.current) return;
    const c = document.createElement("canvas");
    c.width  = videoRef.current.videoWidth  || 480;
    c.height = videoRef.current.videoHeight || 480;
    c.getContext("2d")?.drawImage(videoRef.current, 0, 0, c.width, c.height);
    setPhotoDataUrl(c.toDataURL("image/jpeg", 0.85));
    stopCamera();
  };

  const retake = async () => {
    setPhotoDataUrl(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: 480, height: 480 } });
      setStream(s);
      // srcObject bound by the stream-mount effect below.
    } catch { /* ignore */ }
  };

  const handleFormSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    // Only emptiness is checked here. Any rule about length or shape belongs
    // to whatever set the password, and guessing at one client-side would
    // refuse a credential the backend would have accepted.
    if (!username.trim()) {
      setFormError("Enter your work email or username.");
      return;
    }
    if (!password) {
      setFormError("Enter your password.");
      return;
    }
    setFormError("");
    const values: LoginFormValues = { username: username.trim(), password, remember };
    setPendingCreds(values);
    setPhotoDataUrl(null);
    setCoords(null);
    setCoordError(null);
    // Try without the camera first. Whether a selfie is needed depends on
    // whether the day has already been punched in, and only the server knows
    // that — the login screen does not even know who this is until the
    // password has been checked. It answers 403 no_selfie when one is needed,
    // and doLogin opens the camera then. Somebody who punched in this morning
    // and is signing in again just gets in.
    void doLogin(values);
  };

  const showAttendanceResult = (att?: AttendanceCaptureResult) => {
    if (!att) return;
    if (att.marked) {
      const distNote = att.distanceMeters != null ? ` (${att.distanceMeters}m from ${att.hubName ?? "hub"})` : "";
      void message.success(
        att.alreadyCheckedIn
          ? `Already checked in today${distNote}`
          : `Attendance marked${distNote}${att.status === "LATE" ? " — LATE" : ""}`,
        4,
      );
      return;
    }
    if (att.reason === "no_hub_assigned") {
      // No hub → no attendance expected. Silent.
      return;
    }
    if (att.reason === "outside_hub_radius") {
      modal.warning({
        title: "Attendance not marked",
        content: (
          <div>
            You are <strong>{att.distanceMeters}m</strong> away from <strong>{att.hubName ?? "your assigned hub"}</strong>.
            <br /><br />
            You can use the dashboard normally, but today&apos;s attendance has <strong>not</strong> been punched.
            Reach the hub and use the &quot;Mark Attendance&quot; option to check in.
          </div>
        ),
      });
      return;
    }
    if (att.reason === "no_location") {
      void message.warning("Location not captured — attendance skipped.");
      return;
    }
    if (att.reason === "error") {
      void message.warning("Attendance could not be marked. You can mark it later.");
    }
  };

  const doLogin = async (creds: LoginFormValues | null = pendingCreds) => {
    if (!creds) return;
    setLoading(true);
    try {
      let selfie: Blob | null = null;
      if (photoDataUrl) {
        const blob = await (await fetch(photoDataUrl)).blob();
        selfie = blob;
      }
      const { user, accessToken, refreshToken, attendance } = await loginToDashboard({
        username:  creds.username,
        password:  creds.password,
        selfie,
        latitude:  coords?.lat ?? null,
        longitude: coords?.lng ?? null,
      });
      // Anything still cached belongs to whoever was signed in before. Sign-out
      // clears it, but a session can also end without passing through there —
      // an expired token, a tab left open — so a new session starts clean
      // rather than trusting that it did.
      qc.clear();
      setAuth(user, accessToken, refreshToken);
      stopCamera();
      setCaptureOpen(false);
      setPendingCreds(null);
      if (user.mustResetPassword) {
        // Blocking — no other route is reachable until this is cleared.
        // See features/auth/components/set-password-view.tsx.
        router.replace("/set-password");
        return;
      }
      if (user.verificationStatus && user.verificationStatus !== "VERIFIED") {
        // Nothing else is reachable until an admin checks them, backend
        // included, so go straight to the screen where they can do something.
        router.replace("/verification");
        return;
      }
      router.replace("/");
      // Show attendance result AFTER navigating so the user sees it on dashboard
      setTimeout(() => showAttendanceResult(attendance), 400);
    } catch (error) {
      // The server asks for a selfie only when today has not been punched in
      // yet. That is the one refusal that is not a failure — it is the camera
      // step, and it opens here rather than in front of everybody who signs in.
      const reason = (error as { response?: { data?: { data?: { reason?: string } } } })
        ?.response?.data?.data?.reason;
      if (reason === "no_selfie") {
        setCaptureOpen(true);
        return;
      }
      // 403 → outside service radius / no location — show the backend's message
      void message.error(getApiErrorMessage(error, "Invalid username or password"));
    } finally {
      setLoading(false);
    }
  };

  const cancelCapture = () => {
    stopCamera();
    setCaptureOpen(false);
    setPendingCreds(null);
    setPhotoDataUrl(null);
    setCoords(null);
    setCoordError(null);
  };

  if (!authHydrated) {
    return (
      <div className="auth-loading">
        <Spin size="large" />
      </div>
    );
  }

  // Wait for the location fix before signing in, unless it failed: then attendance is only skipped.

  return (
    <div className="login-page">
      {/* Left — the brand wash */}
      <div className="login-brand">
        <div className="login-brand-logo"><ProductWordmark /></div>
        <div className="login-theme"><ThemeSwitcher /></div>
        <div className="login-brand-headline">One control room.</div>

        <div className="login-brand-points">
          {BRAND_POINTS.map((point) => (
            <div key={point.title} className="login-point">
              <span className="login-point-icon">{point.icon}</span>
              <div>
                <div className="login-point-title">{point.title}</div>
                <div className="login-point-sub">{point.sub}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="login-brand-footer">
          <span className={`login-live-dot login-live-dot--${apiReachable}`}>
            <span />
            <span />
          </span>
          {apiReachable === "up"
            ? "Console connected"
            : apiReachable === "down"
              ? "Can't reach the API — sign-in will fail"
              : "Checking the connection…"}
        </div>
      </div>

      {/* Right — the form */}
      <div className="login-form-panel">
        <form className="login-form" onSubmit={handleFormSubmit} noValidate>
          <h1 className="login-form-title">Log in to continue</h1>
          <p className="login-form-sub">Use your {PRODUCT_NAME} staff account.</p>

          <div className="login-fields">
            <div className="login-field">
              <label htmlFor="login-username">Work email or username</label>
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                placeholder="you@example.com"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  setFormError("");
                }}
              />
            </div>

            <div className="login-field">
              <label htmlFor="login-password">Password</label>
              <div className="login-password">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setFormError("");
                  }}
                />
                <button
                  type="button"
                  className="login-password-toggle"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? (
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M10.73 5.08A10.4 10.4 0 0 1 12 5c7 0 10 7 10 7a13.2 13.2 0 0 1-1.67 2.68" />
                      <path d="M6.61 6.61A13.5 13.5 0 0 0 2 12s3 7 10 7a9.7 9.7 0 0 0 5.39-1.61" />
                      <path d="m2 2 20 20" />
                      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                    </svg>
                  ) : (
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>
          </div>

          <label className="login-remember">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
            />
            <span className="login-checkbox">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M20 6 9 17l-5-5" />
              </svg>
            </span>
            Keep me signed in
          </label>

          {formError ? (
            <div className="login-error" role="alert">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <circle cx="12" cy="12" r="10" />
                <path d="M12 8v4" />
                <path d="M12 16h.01" />
              </svg>
              <div>{formError}</div>
            </div>
          ) : null}

          <button type="submit" className="login-submit" disabled={loading && !captureOpen}>
            {loading && !captureOpen ? "Signing in…" : "Log in"}
          </button>
        </form>
      </div>

      {/* ── Attendance capture modal ───────────────────────────────────── */}
      <Modal
        title={<><CameraOutlined /> Mark Attendance & Sign In</>}
        open={captureOpen}
        onCancel={cancelCapture}
        // Sized for a phone, which is where the selfie is taken. 520 centred
        // on a ~390px screen pushed the buttons past the bottom edge with
        // nothing able to scroll to them.
        width={380}
        style={{ top: 16, maxWidth: "calc(100vw - 16px)" }}
        styles={{ body: { maxHeight: "calc(100dvh - 230px)", overflowY: "auto" } }}
        className="attendance-capture-modal"
        maskClosable={false}
        footer={[
          <Button key="cancel" onClick={cancelCapture}>Cancel</Button>,
          photoDataUrl ? (
            <Button key="retake" onClick={retake}>Retake</Button>
          ) : (
            <Button key="capture" icon={<CameraOutlined />} onClick={capturePhoto} disabled={!stream}>
              Capture
            </Button>
          ),
          // Not disabled while the location is being looked up. It could take
          // half a minute, or never answer at all on a phone indoors, and the
          // button simply did not respond to being tapped — no message, no
          // spinner, nothing. The label says what signing in now would cost,
          // which is what the person actually needs to decide.
          <Button key="submit" type="primary" loading={loading} disabled={!photoDataUrl} onClick={() => doLogin()}>
            {coords ? "Sign In" : "Sign in without location"}
          </Button>,
        ]}
      >
        <div style={{ textAlign: "center" }}>
          <Text type="secondary">
            A selfie is required to sign in. Your attendance is marked when you sign in at your hub.
          </Text>

          <div style={{
            marginTop: 16,
            background: "#000",
            // A square that fits the screen, rather than a fixed 320 that does
            // not once the modal's padding is counted.
            width: "100%",
            maxWidth: 300,
            aspectRatio: "1 / 1",
            borderRadius: 12,
            overflow: "hidden",
            margin: "16px auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}>
            {photoDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photoDataUrl} alt="Selfie preview" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            ) : stream ? (
              <video ref={videoRef} autoPlay playsInline muted style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scaleX(-1)" }} />
            ) : (
              <Spin />
            )}
          </div>

          <div style={{ marginTop: 4 }}>
            {coords ? (
              <Text type="secondary"><EnvironmentOutlined /> Location captured</Text>
            ) : locating ? (
              <Text type="secondary">Finding your location…</Text>
            ) : coordError ? (
              <div>
                <Text type="warning"><EnvironmentOutlined /> {coordError}</Text>
                <div>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    You can still sign in — attendance just will not be marked.
                  </Text>
                </div>
                {/* Retries the lookup on its own, so a failed fix does not cost
                    the selfie that was already taken. */}
                <Button type="link" size="small" onClick={requestLocation}>
                  Try location again
                </Button>
              </div>
            ) : (
              <Text type="secondary">Waiting for location…</Text>
            )}
          </div>

          {/* The role is unknown until the password is checked, so the server decides. */}
          {!photoDataUrl && (
            <Button type="link" size="small" disabled={loading} onClick={() => doLogin()} style={{ marginTop: 8 }}>
              Super admin? Sign in without a photo
            </Button>
          )}
        </div>
      </Modal>
    </div>
  );
}
