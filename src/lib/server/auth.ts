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

/** Any signed-in Google user with a verified email (mentor or intern). Returns the raw token too. */
export async function verifyToken(req: Request): Promise<{ uid: string; email: string; token: string } | Response> {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!projectId || !token) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { payload } = await jwtVerify(token, JWKS, { issuer: `https://securetoken.google.com/${projectId}`, audience: projectId });
    if (!payload.email_verified) return Response.json({ error: "Forbidden" }, { status: 403 });
    return { uid: String(payload.sub), email: String(payload.email || "").toLowerCase(), token };
  } catch {
    return Response.json({ error: "Invalid token" }, { status: 401 });
  }
}

/** The mentor's email(s) from the environment. */
export const mentorEmails = () => allowed();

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

/**
 * Like requireUser, but only the mentor: the email must be in ALLOWED_EMAILS / NEXT_PUBLIC_ALLOWED_EMAILS.
 * Interns also sign in with Firebase now, so an empty list is refused rather than allowed.
 */
export async function requireMentor(req: Request): Promise<{ uid: string; email: string } | Response> {
  const u = await requireUser(req);
  if (u instanceof Response) return u;
  const list = allowed();
  if (!list.length || !list.includes(u.email)) return Response.json({ error: "Only the mentor can do this" }, { status: 403 });
  return u;
}
