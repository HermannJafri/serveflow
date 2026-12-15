/**
 * Opens the front camera for an attendance selfie.
 *
 * `facingMode: "user"` on its own is only a preference — a phone with several
 * cameras is free to hand back the rear one, and an attendance selfie taken on
 * the rear camera is a photo of the floor. `{ exact: "user" }` is the only form
 * the browser must honour, so that is asked for first.
 *
 * It cannot simply be asked for and left there: a laptop webcam often reports
 * no facingMode at all, and the exact constraint then fails outright with
 * OverconstrainedError — which would break punching in on every desktop. So the
 * ask widens one step at a time, and the caller gets a working camera on a
 * laptop and the front one on a phone.
 */
export async function openFrontCamera(): Promise<MediaStream> {
  const size = { width: 480, height: 480 };
  const attempts: MediaStreamConstraints[] = [
    { video: { facingMode: { exact: "user" }, ...size } },
    { video: { facingMode: "user", ...size } },
    { video: size },
    { video: true },
  ];

  let lastError: unknown;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      lastError = err;
      // Permission refused or no camera at all: widening the constraints
      // cannot help, and retrying only makes the browser ask again.
      const name = (err as { name?: string })?.name;
      if (name === "NotAllowedError" || name === "NotFoundError") throw err;
    }
  }
  throw lastError;
}
