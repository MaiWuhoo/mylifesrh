import "server-only";
import { createRemoteJWKSet, jwtVerify } from "jose";

// Verifies a Firebase ID token without the Admin SDK (Google's public signing keys).
const JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"),
);

const allowed = () =>
  (process.env.ALLOWED_EMAILS || process.env.NEXT_PUBLIC_ALLOWED_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

export async function requireUser(req: Request): Promise<{ uid: string; email: string } | Response> {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!projectId || !token) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });
    const email = String(payload.email || "").toLowerCase();
    const list = allowed();
    if (!payload.email_verified || (list.length && !list.includes(email))) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }
    return { uid: String(payload.sub), email };
  } catch {
    return Response.json({ error: "Invalid token" }, { status: 401 });
  }
}
