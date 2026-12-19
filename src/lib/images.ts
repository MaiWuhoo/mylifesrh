import { getFirebase } from "./firebase";
import type { LearningImage } from "./types";

/** Downscale to ≤1600px wide (posters keep their height up to 8000px) and re-encode as JPEG. */
export async function compressImage(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const s = Math.min(1, 1600 / im.naturalWidth, 8000 / im.naturalHeight);
    const c = document.createElement("canvas");
    c.width = Math.round(im.naturalWidth * s);
    c.height = Math.round(im.naturalHeight * s);
    const x = c.getContext("2d")!;
    x.fillStyle = "#fff";
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(im, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res, rej) =>
      c.toBlob(
        (b) => (b ? res(b) : rej(new Error("Encode failed"))),
        "image/jpeg",
        0.88,
      ),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = rej;
    r.readAsDataURL(b);
  });

async function idToken() {
  const u = getFirebase().auth.currentUser;
  if (!u) throw new Error("Not signed in");
  return u.getIdToken();
}

/** Upload to Cloudinary using a signature from our API route. In demo mode the image stays in the browser. */
export async function uploadImage(
  file: File,
  demo: boolean,
): Promise<LearningImage> {
  const blob = await compressImage(file);
  if (demo) return { url: await blobToDataUrl(blob), publicId: "" };
  const token = await idToken();
  const sigRes = await fetch("/api/cloudinary/sign", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!sigRes.ok)
    throw new Error(
      (await sigRes.json().catch(() => ({}))).error ||
        "Could not get upload signature",
    );
  const sig = (await sigRes.json()) as {
    cloudName: string;
    apiKey: string;
    folder: string;
    timestamp: number;
    signature: string;
  };
  const fd = new FormData();
  fd.append("file", blob, file.name.replace(/\.\w+$/, "") + ".jpg");
  fd.append("api_key", sig.apiKey);
  fd.append("timestamp", String(sig.timestamp));
  fd.append("folder", sig.folder);
  fd.append("signature", sig.signature);
  const up = await fetch(
    `https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`,
    { method: "POST", body: fd },
  );
  const data = await up.json();
  if (!up.ok) throw new Error(data?.error?.message || "Upload failed");
  return {
    url: data.secure_url,
    publicId: data.public_id,
    width: data.width,
    height: data.height,
  };
}

/** Upload any file (PDF, DOCX…) to Cloudinary as-is. Demo mode keeps small files in the browser. */
export async function uploadFile(
  file: File,
  demo: boolean,
): Promise<{ url: string; publicId: string }> {
  if (demo) {
    if (file.size > 1_500_000)
      throw new Error(
        "Demo mode keeps files in this browser: pick one under 1.5 MB.",
      );
    return { url: await blobToDataUrl(file), publicId: "" };
  }
  const token = await idToken();
  const sigRes = await fetch("/api/cloudinary/sign", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!sigRes.ok)
    throw new Error(
      (await sigRes.json().catch(() => ({}))).error ||
        "Could not get upload signature",
    );
  const sig = (await sigRes.json()) as {
    cloudName: string;
    apiKey: string;
    folder: string;
    timestamp: number;
    signature: string;
  };
  const fd = new FormData();
  fd.append("file", file, file.name);
  fd.append("api_key", sig.apiKey);
  fd.append("timestamp", String(sig.timestamp));
  fd.append("folder", sig.folder);
  fd.append("signature", sig.signature);
  const up = await fetch(
    `https://api.cloudinary.com/v1_1/${sig.cloudName}/auto/upload`,
    { method: "POST", body: fd },
  );
  const data = await up.json();
  if (!up.ok) throw new Error(data?.error?.message || "Upload failed");
  return { url: data.secure_url, publicId: data.public_id };
}

export async function deleteImage(img: LearningImage, demo: boolean) {
  if (demo || !img.publicId) return;
  try {
    const token = await idToken();
    await fetch("/api/cloudinary/delete", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ publicId: img.publicId }),
    });
  } catch {
    /* best effort */
  }
}

/** Cloudinary delivery transformations (auto format/quality, thumbnails). */
export function imgUrl(img: LearningImage, t?: "thumb" | "card") {
  if (!img.url.includes("res.cloudinary.com")) return img.url;
  const tr =
    t === "thumb"
      ? "c_fill,g_north,w_160,h_160,f_auto,q_auto"
      : t === "card"
        ? "c_limit,w_1200,f_auto,q_auto"
        : "f_auto,q_auto";
  return img.url.replace("/upload/", `/upload/${tr}/`);
}
