"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Modal, Spin, Typography } from "antd";
import { CameraOutlined, EnvironmentOutlined } from "@ant-design/icons";
import apiClient from "@/services/api/client";
import { checkIn, getTodayAttendance } from "../services/hra-service";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { openFrontCamera } from "../utils/front-camera";

const { Text, Title } = Typography;

interface MeUser {
  id: number;
  name: string;
  hubId: number | null;
  /** A hub to punch in at — the main one, or any extra one. */
  hasAssignedHub?: boolean;
  hub?: { id: number; name: string; latitude: string; longitude: string; checkinRadiusMeters: number } | null;
}

/**
 * Mounted once in the dashboard shell. Watches:
 *  - current user (via /auth/dashboard/me) — needs hubId
 *  - today's attendance record
 *
 * If user is hub-assigned and has not checked in today → opens a modal
 * that captures selfie + geolocation and posts to /hra/attendance/check-in.
 * Hub-less users are simply skipped (no modal, no block).
 */
export function HraAutoCheckIn() {
  const { message } = App.useApp();
  const qc = useQueryClient();

  const [dismissed, setDismissed] = useState(false);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [coordError, setCoordError] = useState<string | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const { data: me } = useQuery({
    queryKey: ["dashboard-me"],
    queryFn:  () => apiClient.get<{ data: MeUser }>("/auth/dashboard/me").then((r) => r.data.data),
  });

  const { data: today, isSuccess: todayLoaded } = useQuery({
    queryKey: ["hra-attendance-today"],
    queryFn:  getTodayAttendance,
  });

  // Only when the server says "no check-in today"; a refused or failed lookup is not that.
  // Shown once a day, and only when there is nothing recorded yet: the moment
  // today.s row exists — punched in at the login screen, or here — this stops
  // asking. A day already punched out of has a row too, so it stays quiet then.
  //
  // hasAssignedHub rather than hubId alone: someone assigned through hub scopes
  // has somewhere to punch in, and used to be skipped and left unable to.
  const hasHub = me?.hasAssignedHub ?? Boolean(me?.hubId);
  const showModal = !dismissed && todayLoaded && !today && hasHub;

  // Start camera when modal opens
  useEffect(() => {
    if (!showModal) return;
    let active = true;
    openFrontCamera()
      .then((s) => {
        if (!active) { s.getTracks().forEach((t) => t.stop()); return; }
        setStream(s);
        // NOTE: don't assign srcObject here — the <video> is rendered only once
        // `stream` is truthy, so it does not exist yet and the ref is still
        // null. The effect below binds it after React commits that render.
      })
      .catch(() => void message.warning("Camera access denied — you can skip and check in later"));

    // The same two-stage lookup sign-in and punch-out use: precise first, given
    // real time and allowed a recent fix, then the coarse network one that works
    // indoors. A single high-accuracy attempt on ten seconds is what left people
    // staring at "Timeout expired".
    if (navigator.geolocation) {
      const ok = (pos: GeolocationPosition) => setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      const giveUp = (err: GeolocationPositionError) =>
        setCoordError(err.code === err.PERMISSION_DENIED ? "Location permission is off" : "Could not get your location");
      navigator.geolocation.getCurrentPosition(
        ok,
        () => navigator.geolocation.getCurrentPosition(ok, giveUp, {
          enableHighAccuracy: false, timeout: 15_000, maximumAge: 300_000,
        }),
        { enableHighAccuracy: true, timeout: 20_000, maximumAge: 60_000 },
      );
    }

    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showModal]);

  // Bound after the <video> is committed, not before it exists. Setting it in
  // the getUserMedia callback instead left the preview black on every punch in:
  // the camera was running, the element that shows it had no source.
  useEffect(() => {
    if (stream && videoRef.current && !photoDataUrl) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(() => { /* autoplay refusal is fine: the tap that follows starts it */ });
    }
  }, [stream, photoDataUrl]);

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
      // Same here: the <video> comes back with this state, and the effect
      // above binds the stream to it once it has.
      setStream(await openFrontCamera());
    } catch {/* ignore */}
  };

  const submitMut = useMutation({
    mutationFn: async () => {
      let selfie: File | undefined;
      if (photoDataUrl) {
        const blob = await (await fetch(photoDataUrl)).blob();
        selfie = new File([blob], "checkin.jpg", { type: "image/jpeg" });
      }
      return checkIn({ selfie, latitude: coords?.lat, longitude: coords?.lng });
    },
    onSuccess: (rec) => {
      const lateNote = rec.status === "LATE" ? " (marked late)" : "";
      const distNote = rec.hubDistanceMeters != null ? ` · ${rec.hubDistanceMeters}m from hub` : "";
      void message.success(`Punched in${lateNote}${distNote}`);
      void qc.invalidateQueries({ queryKey: ["hra-attendance-today"] });
      void qc.invalidateQueries({ queryKey: ["hra-attendance"] });
      stopCamera();
      setDismissed(true);
      setPhotoDataUrl(null);
    },
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not punch in"), 8),
  });

  const skip = () => {
    stopCamera();
    setDismissed(true);
    void message.info("You can punch in when you reach your hub");
  };

  return (
    <Modal
      title={<><EnvironmentOutlined /> Punch in — {me?.hub?.name ?? "Hub"}</>}
      open={showModal}
      onCancel={skip}
      // Most punches happen on a phone. 520 was wider than the screen, the
      // body could not scroll, and the three buttons sat below the fold with
      // no way to reach them — the day could not be opened at all.
      width={380}
      style={{ top: 16, maxWidth: "calc(100vw - 16px)" }}
      styles={{
        // Room for the header, the footer and the browser's own chrome; the
        // camera box takes whatever is left and the rest scrolls.
        body: { maxHeight: "calc(100dvh - 230px)", overflowY: "auto" },
      }}
      maskClosable={false}
      // One wrapper rather than an array, so the buttons wrap onto a second
      // line on a narrow screen instead of overflowing off the edge.
      footer={
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "flex-end" }}>
          <Button key="skip" onClick={skip}>Skip for now</Button>
          {photoDataUrl
            ? <Button key="retake" onClick={retake}>Retake</Button>
            : <Button key="capture" type="default" icon={<CameraOutlined />} onClick={capturePhoto} disabled={!stream}>Capture Selfie</Button>}
          <Button key="submit" type="primary" loading={submitMut.isPending} disabled={!photoDataUrl} onClick={() => submitMut.mutate()}>
            Punch in
          </Button>
        </div>
      }
    >
      <div style={{ textAlign: "center" }}>
        <Title level={5} style={{ marginTop: 0 }}>Good morning, {me?.name}!</Title>
        <Text type="secondary">A selfie and your location open the day. You will be asked to punch out when you sign out.</Text>

        <div style={{
          marginTop: 16,
          background: "#000",
          // Was a fixed 320 square, which a 360px phone could not hold once
          // the modal's own padding was counted.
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

        <div style={{ marginTop: 8 }}>
          {coords ? (
            <Text type="secondary"><EnvironmentOutlined /> Location captured</Text>
          ) : coordError ? (
            <Text type="warning"><EnvironmentOutlined /> {coordError}</Text>
          ) : (
            <Text type="secondary">Finding your location…</Text>
          )}
        </div>
      </div>
    </Modal>
  );
}
