import { createAuthClient } from "better-auth/react";

// IMPORTANT: baseURL must point to the backend Express server.
// basePath must match the mount point in backend/app.js: app.all("/api/auth/*", ...)
export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000",
  basePath: "/api/auth",
  fetchOptions: {
    // Always send cookies across origins (localhost:3000 → localhost:5000)
    credentials: "include",
    // Explicit headers that must accompany every Better Auth request
    headers: {
      "Accept": "application/json",
      "X-Requested-With": "XMLHttpRequest",
    },
  },
});

export const { signIn, signUp, signOut, useSession } = authClient;
