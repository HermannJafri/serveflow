"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { App, Button, Modal, Spin, Typography } from "antd";
import { CameraOutlined, EnvironmentOutlined } from "@ant-design/icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { checkOut } from "../services/hra-service";
import { openFrontCamera } from "../utils/front-camera";
import dayjs from "dayjs";

const { Text } = Typography;

/**
 * Closing the day, held to the same standard as opening it: a selfie, a
 * location, and being at the hub.
 *
 * It appears on sign-out rather than as a button someone has to remember,
 * because the day this is for is the day that ends with someone leaving. A
 * punch-out nobody is prompted for is a punch-out that does not happen — which
 * is why every row in Staff Attendance read "Not yet".
 *
 * Signing out is still possible without it. Refusing to let someone leave the
 * screen would not make them punch out; it would make them close the tab, and
 * the day would be left open anyway.
 */
export function PunchOutModal({
  open,
  onDone,
  onSkip,
  lastPunchOut,
}: {
  open: boolean;
  /** Today's punch-out so far, if there was one; a new one replaces it. */
  lastPunchOut?: string | null;
  /** Punched out — carry on with the sign-out. */
  onDone: () => void;
  /** Leaving without punching out; the sweep will close the day as a half day. */
  onSkip: () => void;
}) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [coordError, setCoordError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  /**
   * Precise first, given real time and allowed to reuse a recent fix; then the
   * coarse network one, which is what works inside a building. A single
   * high-accuracy attempt on a short timeout is what left people staring at
   * "Timeout expired" at sign-in.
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
    navigator.geolocation.getCurrentPosition(
      ok,
      () => navigator.geolocation.getCurrentPosition(ok, giveUp, {
        enableHighAccuracy: false, timeout: 15_000, maximumAge: 300_000,
      }),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 60_000 },
    );
  }, []);

  const startCamera = useCallback(async () => {
    try {
      const s = await openFrontCamera();
      setStream(s);
    } catch {
      void message.warning("Camera blocked — a selfie is needed to punch out");
    }
  }, [message]);

  useEffect(() => {
    if (!open) return;
    // Opening the camera and asking where we are is the "synchronise with an
    // external system" an effect exists for; the state these set is what those
    // two devices answer with. The rule cannot see the difference.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void startCamera();
    requestLocation();
    // Both are useCallback-stable, so naming them here re-runs nothing; it
    // just stops the linter guessing.
  }, [open, startCamera, requestLocation]);

  // Bound after the <video> is committed, not before it exists.
  useEffect(() => {
    if (stream && videoRef.current && !photoDataUrl) videoRef.current.srcObject = stream;
  }, [stream, photoDataUrl]);

  const stopCamera = useCallback(() => {
    stream?.getTracks().forEach((t) => t.stop());
    setStream(null);
  }, [stream]);

  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream]);

  const capture = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement("canvas");
    canvas.width = videoRef.current.videoWidth || 480;
    canvas.height = videoRef.current.videoHeight || 480;
    canvas.getContext("2d")?.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
    setPhotoDataUrl(canvas.toDataURL("image/jpeg", 0.85));
    stopCamera();
  };

  const retake = () => {
    setPhotoDataUrl(null);
    void startCamera();
  };

  const submit = useMutation({
    mutationFn: async () => {
      let selfie: File | undefined;
      if (photoDataUrl) {
        const blob = await (await fetch(photoDataUrl)).blob();
        selfie = new File([blob], "checkout.jpg", { type: "image/jpeg" });
      }
      return checkOut({ selfie, latitude: coords?.lat, longitude: coords?.lng });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["hra-attendance-today"] });
      void message.success("Punched out");
      stopCamera();
      onDone();
    },
    // The server says exactly why — too far from the hub, no selfie,
    // never punched in. Each is something the person can act on.
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not punch out"), 6),
  });

  return (
    <Modal
      title={<><CameraOutlined /> Punch out</>}
      open={open}
      onCancel={() => { stopCamera(); onSkip(); }}
      maskClosable={false}
      // Full width on a phone, which is where most punch-outs happen.
      width={380}
      style={{ top: 16, maxWidth: "calc(100vw - 16px)" }}
      styles={{
        // Same reason as the punch-in: on a short screen the buttons ended up
        // below the fold with nothing able to scroll to them.
        body: { paddingTop: 8, maxHeight: "calc(100dvh - 230px)", overflowY: "auto" },
      }}
      footer={
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "flex-end" }}>
          <Button key="skip" onClick={() => { stopCamera(); onSkip(); }}>
            Sign out without punching out
          </Button>
          {photoDataUrl ? (
            <Button key="retake" onClick={retake}>Retake</Button>
          ) : (
            <Button key="capture" icon={<CameraOutlined />} onClick={capture} disabled={!stream}>
              Capture
            </Button>
          )}
          <Button
            key="submit"
            type="primary"
            loading={submit.isPending}
            disabled={!photoDataUrl || !coords}
            onClick={() => submit.mutate()}
          >
            Punch out
          </Button>
        </div>
      }
    >
      <div style={{ textAlign: "center" }}>
        <Text type="secondary">
          A selfie and your location close the day, the same way they opened it.
        </Text>
        {lastPunchOut && (
          <div style={{ marginTop: 6 }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              You punched out at {dayjs(lastPunchOut).format("h:mm A")}. Punching out again replaces it: the
              last punch-out is the one that counts for today&apos;s hours.
            </Text>
          </div>
        )}

        <div
          style={{
            marginTop: 14,
            background: "#000",
            width: "100%",
            maxWidth: 300,
            aspectRatio: "1 / 1",
            borderRadius: 12,
            overflow: "hidden",
            margin: "14px auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {photoDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photoDataUrl} alt="Punch-out selfie" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          ) : stream ? (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scaleX(-1)" }}
            />
          ) : (
            <Spin />
          )}
        </div>

        <div>
          {coords ? (
            <Text type="secondary"><EnvironmentOutlined /> Location captured</Text>
          ) : locating ? (
            <Text type="secondary">Finding your location…</Text>
          ) : coordError ? (
            <div>
              <Text type="warning"><EnvironmentOutlined /> {coordError}</Text>
              <div>
                <Button type="link" size="small" onClick={requestLocation}>Try location again</Button>
              </div>
            </div>
          ) : (
            <Text type="secondary">Waiting for location…</Text>
          )}
        </div>
      </div>
    </Modal>
  );
}
