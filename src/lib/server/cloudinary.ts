import "server-only";
import { createHash } from "node:crypto";

export const cloudinaryEnv = () => {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  const folder = process.env.CLOUDINARY_FOLDER || "mylifesrh/learning";
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret, folder };
};

/** Cloudinary signature: SHA-1 of the sorted params string + API secret. */
export function sign(params: Record<string, string | number>, apiSecret: string) {
  const str = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1").update(str + apiSecret).digest("hex");
}
