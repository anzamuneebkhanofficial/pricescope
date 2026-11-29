import { auth } from "../config/auth.js";
import { fromNodeHeaders } from "better-auth/node";

/**
 * Authentication verification middleware.
 * Verifies session using Better Auth session tokens and populates req.user.
 * Falls back to dev test token in development/test environment if headers provide simulated owner.
 */
export async function requireAuth(req, res, next) {
  try {
    // 1. Better Auth session verification
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (session && session.user) {
      req.user = session.user;
      req.session = session.session;
      return next();
    }

    // 2. Local test / development bypass support (only when explicitly enabled via dev header)
    if (process.env.NODE_ENV !== "production") {
      const devUserId = req.headers["x-dev-user-id"];
      if (devUserId) {
        req.user = {
          id: String(devUserId),
          email: `${devUserId}@pricescope.local`,
          name: `User ${devUserId}`,
        };
        return next();
      }
    }

    return res.status(401).json({
      success: false,
      error: {
        code: "UNAUTHORIZED",
        message: "You must be signed in to perform this operation.",
      },
    });
  } catch (error) {
    return res.status(401).json({
      success: false,
      error: {
        code: "AUTH_VERIFICATION_FAILED",
        message: error.message || "Failed to authenticate session.",
      },
    });
  }
}
