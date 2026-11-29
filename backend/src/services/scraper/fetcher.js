import axios from "axios";
import { chromium } from "playwright";
import { assertSafeUrl, extractDomain, isDomainAllowed } from "../../utils/urlValidator.js";
import { logger } from "../../utils/logger.js";

const MAX_RESPONSE_BYTES = 30 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 15000;
const MAX_REDIRECTS = 5;
const MAX_RETRIES = 2;
const BOT_USER_AGENT = "PriceScopeBot/1.0";
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const BLOCKED_HEADERS = new Set([
  "connection",
  "content-length",
  "host",
  "proxy-authorization",
  "transfer-encoding",
]);

function buildHeaders(options) {
  const headers = {
    "User-Agent": BOT_USER_AGENT,
    Accept: "text/html,application/xhtml+xml,application/xml,text/xml,text/plain;q=0.9,*/*;q=0.8",
  };
  if (options.customCookies) headers.Cookie = options.customCookies;
  if (options.customHeaders && typeof options.customHeaders === "object") {
    for (const [name, value] of Object.entries(options.customHeaders)) {
      if (!BLOCKED_HEADERS.has(name.toLowerCase())) headers[name] = value;
    }
  }
  return headers;
}

function backoff(attempt) {
  return new Promise((resolve) => setTimeout(resolve, Math.min(1000 * (2 ** attempt), 8000)));
}

function isSpaShell(html) {
  return /<div\s+id=["'](?:root|app|__next)["']\s*>\s*<\/div>/i.test(html)
    && !/<(?:article|li|div)[^>]*class=["'][^"']*(?:product|course|card|item)[^"']*["']/i.test(html)
    && (html.match(/<a\b[^>]*href=/gi) || []).length < 5;
}

/**
 * Use a browser only after the static response is confirmed to be an empty SPA shell.
 * Every network request is checked before Chromium is allowed to send it.
 */
export async function renderDynamicSpaHtml(targetUrl, options = {}) {
  const { allowLocalhost = false, timeoutMs = DEFAULT_TIMEOUT_MS } = options;
  const allowedDomain = options.allowedDomain || extractDomain(targetUrl);
  const safeTargetUrl = await assertSafeUrl(targetUrl, { allowLocalhost });
  if (!isDomainAllowed(safeTargetUrl, allowedDomain)) {
    throw new Error(`Browser target is outside the registered domain: ${safeTargetUrl}`);
  }

  const browser = await chromium.launch({ headless: true });
  try {
    const headers = buildHeaders(options);
    const context = await browser.newContext({
      userAgent: BOT_USER_AGENT,
      extraHTTPHeaders: headers,
      serviceWorkers: "block",
    });
    await context.route("**/*", async (route) => {
      const requestUrl = route.request().url();
      if (/^(?:about|blob|data):/i.test(requestUrl)) {
        await route.continue();
        return;
      }

      try {
        const safeUrl = await assertSafeUrl(requestUrl, { allowLocalhost });
        if (!isDomainAllowed(safeUrl, allowedDomain)) {
          throw new Error(`Request is outside the registered domain: ${safeUrl}`);
        }
        await route.continue();
      } catch (error) {
        logger.warn({ url: requestUrl, error: error.message }, "Blocked unsafe browser request");
        await route.abort("blockedbyclient");
      }
    });

    const page = await context.newPage();
    const response = await page.goto(safeTargetUrl, {
      waitUntil: "domcontentloaded",
      timeout: timeoutMs,
    });
    if (response && response.status() >= 400) {
      throw new Error(`Browser navigation returned HTTP ${response.status()}`);
    }

    try {
      await page.waitForLoadState("networkidle", { timeout: Math.min(timeoutMs, 5000) });
    } catch (error) {
      if (error.name !== "TimeoutError") throw error;
    }

    return await page.content();
  } finally {
    await browser.close();
  }
}

/**
 * Fetch a document with bounded retries and manually validated redirects.
 */
export async function safeFetchHtml(targetUrl, options = {}) {
  const {
    allowLocalhost = false,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxRetries = MAX_RETRIES,
  } = options;
  const allowedDomain = options.allowedDomain || extractDomain(targetUrl);
  const headers = buildHeaders(options);

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    let url = targetUrl;
    let redirectCount = 0;

    try {
      while (true) {
        url = await assertSafeUrl(url, { allowLocalhost });
        if (!isDomainAllowed(url, allowedDomain)) {
          throw new Error(`Redirect target is outside the registered domain: ${url}`);
        }

        const response = await axios.get(url, {
          timeout: timeoutMs,
          responseType: "text",
          maxContentLength: MAX_RESPONSE_BYTES,
          maxRedirects: 0,
          proxy: false,
          validateStatus: () => true,
          headers,
        });

        if (REDIRECT_STATUSES.has(response.status)) {
          const location = response.headers.location;
          if (!location) throw new Error(`HTTP ${response.status} response did not include a Location header.`);
          if (redirectCount >= MAX_REDIRECTS) throw new Error(`Too many redirects while requesting ${targetUrl}.`);
          url = new URL(location, url).href;
          redirectCount += 1;
          continue;
        }

        if (response.status === 429) {
          throw new Error("HTTP 429: the site rate-limited this request; no retry was attempted.");
        }
        if (response.status >= 500 && attempt < maxRetries) {
          await backoff(attempt);
          break;
        }
        if (response.status < 200 || response.status >= 300) {
          throw new Error(`HTTP Error: Received status ${response.status}`);
        }

        const contentType = String(response.headers["content-type"] || "").toLowerCase();
        if (!/(?:text\/html|application\/xhtml\+xml|application\/xml|text\/xml|text\/plain)/.test(contentType)) {
          throw new Error(`Invalid content type: expected HTML or XML but received ${contentType || "unknown"}`);
        }

        let html = String(response.data ?? "");
        if (Buffer.byteLength(html, "utf8") > MAX_RESPONSE_BYTES) {
          throw new Error(`Response exceeded the ${MAX_RESPONSE_BYTES}-byte limit.`);
        }

        if (isSpaShell(html)) {
          html = await renderDynamicSpaHtml(url, {
            ...options,
            allowedDomain,
            allowLocalhost,
            timeoutMs,
          });
        }
        return html;
      }
    } catch (error) {
      const retryable = error.code === "ECONNRESET"
        || error.code === "ETIMEDOUT"
        || error.code === "ECONNABORTED"
        || error.response?.status >= 500;
      if (retryable && attempt < maxRetries) {
        await backoff(attempt);
        continue;
      }
      if (error.code === "ECONNABORTED") {
        throw new Error(`Fetch timed out after ${timeoutMs / 1000} seconds.`);
      }
      throw error;
    }
  }

  throw new Error(`Fetch failed after ${maxRetries + 1} attempts.`);
}
