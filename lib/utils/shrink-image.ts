// 2000px on the long edge at q0.82 keeps the small print on an ID card readable
// while a 12MP phone photo lands at a few hundred KB.
const MAX_EDGE = 2000;
const QUALITY = 0.82;
const SHRINK_ABOVE_BYTES = 500 * 1024;

// Files already through here, so a second call never re-encodes (and softens) a JPEG again.
const settled = new WeakSet<File>();

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Re-encodes a large photo as a JPEG no wider than MAX_EDGE, for document
 * uploads. Anything it cannot decode (a PDF, HEIC in most browsers), or that
 * would not come out smaller, is returned as it was.
 */
export async function shrinkImage(file: File): Promise<File> {
  if (settled.has(file)) return file;
  if (!/^image\/(jpeg|png|webp)$/i.test(file.type) || file.size <= SHRINK_ABOVE_BYTES) {
    settled.add(file);
    return file;
  }

  const url = URL.createObjectURL(file);
  let result = file;
  try {
    const img = new Image();
    img.src = url;
    await img.decode();

    const scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext("2d");
    if (ctx) {
      // JPEG has no transparency; without this a transparent PNG turns black.
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));
      if (blob && blob.size < file.size) {
        const name = `${file.name.replace(/\.[^.]*$/, "") || "document"}.jpg`;
        result = new File([blob], name, { type: "image/jpeg", lastModified: file.lastModified });
      }
    }
  } catch {
    result = file;
  } finally {
    URL.revokeObjectURL(url);
  }

  settled.add(file);
  settled.add(result);
  return result;
}
