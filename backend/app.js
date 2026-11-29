import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import healthRouter from "./src/routes/health.routes.js";
import competitorRouter from "./src/routes/competitor.routes.js";
import productRouter from "./src/routes/product.routes.js";
import scanRouter from "./src/routes/scan.routes.js";
import taskRouter from "./src/routes/task.routes.js";
import scrapedItemRouter from "./src/routes/scrapedItem.routes.js";
import exportRouter from "./src/routes/export.routes.js";
import dashboardRouter from "./src/routes/dashboard.routes.js";
import { auth } from "./src/config/auth.js";
import { toNodeHandler } from "better-auth/node";
import { connectDatabase } from "./src/config/db.js";

dotenv.config();

const app = express();

const corsOrigin = process.env.CORS_ORIGIN || "http://localhost:3000";

// ─── CORS ─────────────────────────────────────────────────────────────────────
// Industry-standard CORS config: allow all localhost origins in dev,
// expose credentials, and whitelist every header Better Auth + our
// frontend ever sends so no preflight is ever rejected.
const ALLOWED_HEADERS = [
  "Content-Type",
  "Authorization",
  "Cookie",
  "Set-Cookie",
  "Accept",
  "Accept-Language",
  "Cache-Control",
  "Pragma",
  "X-Requested-With",
  "x-dev-user-id",
  // Better Auth internals
  "better-auth-session",
  "better-auth-csrf",
];

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow no-origin requests (curl / Postman / mobile) and any localhost port
      if (!origin || origin.startsWith("http://localhost:") || origin.startsWith("http://127.0.0.1:")) {
        return callback(null, true);
      }
      // Allow configured production origin
      if (corsOrigin && origin === corsOrigin) {
        return callback(null, true);
      }
      // Reject all other origins
      return callback(new Error("Not allowed by CORS policy"));
    },
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ALLOWED_HEADERS,
    exposedHeaders: ["Set-Cookie"],
    optionsSuccessStatus: 200, // Some legacy browsers choke on 204 for OPTIONS
    maxAge: 86400, // Cache preflight for 24 hours — avoids repeated OPTIONS round-trips
  })
);

// Ensure MongoDB is connected for every request
app.use(async (req, res, next) => {
  try {
    await connectDatabase();
    next();
  } catch (err) {
    next(err);
  }
});

// Better Auth Express integration handler: MUST be mounted before express.json()
app.all("/api/auth/*", toNodeHandler(auth));

// Body parser for JSON
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

// Route registrations
app.use("/api/health", healthRouter);
app.use("/api/v1/competitors", competitorRouter);
app.use("/api/v1/products", productRouter);
app.use("/api/v1/scans", scanRouter);
app.use("/api/v1/tasks", taskRouter);
app.use("/api/v1/scraped-items", scrapedItemRouter);
app.use("/api/v1/export", exportRouter);
app.use("/api/v1/dashboard", dashboardRouter);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: "NOT_FOUND",
      message: `Endpoint ${req.method} ${req.originalUrl} not found.`,
    },
  });
});

// Centralized error handler
app.use((err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  const message = err.message || "Internal server error";
  const code = err.code || "INTERNAL_SERVER_ERROR";

  if (process.env.NODE_ENV !== "production" && statusCode === 500) {
    console.error("Unhandled Error:", err);
  }

  res.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
      ...(err.details ? { details: err.details } : {}),
    },
  });
});

export default app;
