import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { MongoClient } from "mongodb";
import dotenv from "dotenv";

dotenv.config();

const mongoUri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/pricescope";
const client = new MongoClient(mongoUri);
const db = client.db();

export const auth = betterAuth({
  secret: process.env.BETTER_AUTH_SECRET || "pricescope_super_secret_development_key_minimum_32_characters_12345",
  baseURL: process.env.BETTER_AUTH_URL || "http://localhost:5000",
  trustedOrigins: [
    process.env.APP_URL || "http://localhost:3000",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:3001",
    "http://localhost:3002",
  ],
  database: mongodbAdapter(db),
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
  },
  session: {
    // 24-hour absolute session lifetime — user is auto-logged out after 24 h of inactivity
    expiresIn: 60 * 60 * 24,       // 24 hours in seconds
    updateAge: 60 * 60,            // Refresh session token every 1 hour of active use
    cookieCache: {
      enabled: true,
      maxAge: 60 * 60,             // Keep session cookie valid for 1 hour client-side cache
    },
  },
  cookies: {
    // SameSite=lax works for same-site cross-origin (localhost:3000 → localhost:5000)
    // SameSite=none requires HTTPS; use lax in dev
    sessionToken: {
      name: "pricescope_session",
      options: {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24,     // 24 hours
      },
    },
  },
});
