const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

// How many times to retry a failed network request before giving up
const MAX_RETRIES = 2;
// Delay between retries in ms (500ms, then 1000ms)
const RETRY_DELAYS = [500, 1000];

// ─── Universal API fetch client ───────────────────────────────────────────────
// Handles: network errors (with auto-retry), HTTP errors, auth errors.
// Every single API call in the app goes through here.
export async function fetchApi(path, options = {}, _attempt = 0) {
  const url = `${API_BASE}${path}`;
  const { retryNetworkErrors = true, ...requestOptions } = options;

  const headers = {
    "Content-Type": "application/json",
    "Accept": "application/json",
    "X-Requested-With": "XMLHttpRequest",
    ...(options.headers || {}),
  };

  // Dev user bypass: injected by the auth flow on successful login
  if (typeof window !== "undefined") {
    const devUser = localStorage.getItem("pricescope_dev_user");
    if (devUser) {
      headers["x-dev-user-id"] = devUser;
    }
  }

  let response;
  try {
    response = await fetch(url, {
      ...requestOptions,
      headers,
      credentials: "include",  // Always send cookies for Better Auth sessions
    });
  } catch (networkErr) {
    // Auto-retry on network errors (backend mid-restart, brief connection hiccup)
    if (retryNetworkErrors && _attempt < MAX_RETRIES) {
      await new Promise((r) => setTimeout(r, RETRY_DELAYS[_attempt] ?? 1000));
      return fetchApi(path, options, _attempt + 1);
    }
    // All retries exhausted — surface clear, actionable message
    const err = new Error(
      "Cannot reach the PriceScope backend. Make sure the backend server is running on http://localhost:5000."
    );
    err.code = "NETWORK_ERROR";
    err.status = 0;
    err.isNetworkError = true;
    throw err;
  }

  // Handle auth expiry — redirect to login automatically
  if (response.status === 401) {
    if (typeof window !== "undefined") {
      localStorage.removeItem("pricescope_dev_user");
      // Avoid redirect loop if already on /login
      if (!window.location.pathname.startsWith("/login")) {
        window.location.replace("/login?reason=session_expired");
      }
    }
    const err = new Error("Session expired. Please sign in again.");
    err.status = 401;
    err.code = "SESSION_EXPIRED";
    throw err;
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const errorMsg = data?.error?.message || `Request failed with status ${response.status}`;
    const error = new Error(errorMsg);
    error.status = response.status;
    error.code = data?.error?.code || "API_ERROR";
    throw error;
  }

  return data;
}

export const api = {
  getHealth: () => fetchApi("/api/health"),
  getDashboardStats: () => fetchApi("/api/v1/dashboard/stats"),

  // Competitors
  getCompetitors: () => fetchApi("/api/v1/competitors"),
  getCompetitor: (id) => fetchApi(`/api/v1/competitors/${id}`),
  createCompetitor: (payload) =>
    fetchApi("/api/v1/competitors", { method: "POST", body: JSON.stringify(payload) }),
  updateCompetitor: (id, payload) =>
    fetchApi(`/api/v1/competitors/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteCompetitor: (id) => fetchApi(`/api/v1/competitors/${id}`, { method: "DELETE" }),

  // Scraping Tasks (The 5 Real-World Modes)
  getTasks: () => fetchApi("/api/v1/tasks"),
  launchTask: (payload) =>
    fetchApi("/api/v1/tasks", {
      method: "POST",
      body: JSON.stringify(payload),
      retryNetworkErrors: false,
    }),
  deleteTask: (id) => fetchApi(`/api/v1/tasks/${id}`, { method: "DELETE" }),

  // Scraped Items
  getScrapedItems: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return fetchApi(`/api/v1/scraped-items${query ? `?${query}` : ""}`);
  },
  deleteScrapedItem: (id) => fetchApi(`/api/v1/scraped-items/${id}`, { method: "DELETE" }),
  bulkDeleteScrapedItems: (ids) =>
    fetchApi("/api/v1/scraped-items/bulk-delete", {
      method: "POST",
      body: JSON.stringify({ ids }),
    }),
  deleteCompetitorScrapedItems: (competitorId) =>
    fetchApi(`/api/v1/scraped-items/competitor/${competitorId}`, { method: "DELETE" }),
};
