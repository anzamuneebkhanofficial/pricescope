import axios from "axios";
import { randomUUID } from "node:crypto";
import {
  CheerioCrawler,
  parseSitemap,
  PlaywrightCrawler,
  RequestQueue,
  RobotsTxtFile,
} from "crawlee";
import * as cheerio from "cheerio";
import { extractFeedData, extractUniversalData } from "./universalExtractor.js";
import { assertSafeUrl, isDomainAllowed, normalizeUrl } from "../../utils/urlValidator.js";
import { logger } from "../../utils/logger.js";
import { z } from "zod";

const BOT_USER_AGENT = "PriceScopeBot/1.0";
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const MAX_REDIRECTS = 5;
const MAX_SITEMAPS_PER_RUN = 100;
const MAX_SKIPPED_URL_DETAILS = 10000;
const BLOCKED_CUSTOM_HEADERS = new Set(["connection", "content-length", "host", "user-agent", "proxy-authorization", "transfer-encoding"]);
const GENERIC_ENTITY_TYPES = new Set(["general", "localbusiness", "onlinestore", "organization", "page", "store", "website"]);
const OCTET_STREAM_MIME_TYPE = "application/octet-stream";
const FEED_MIME_TYPES = ["application/rss+xml", "application/atom+xml"];
const CRAWL_LINK_SELECTOR = "a[href], link[rel='alternate'][type*='rss'], link[rel='alternate'][type*='atom']";

const ScrapedItemSchema = z.object({
  title: z.string().trim().min(1),
  price: z.preprocess(
    (value) => value === null || value === undefined ? null : String(value).trim(),
    z.string().regex(/^\d+(?:\.\d+)?$/).nullable(),
  ).catch(null),
  currency: z.string().default("USD"),
  availability: z.string().default("Unknown"),
  imageUrl: z.string().url().nullable().catch(null),
  sourceUrl: z.string().url(),
  normalizedUrl: z.string().min(1),
  entityType: z.string().default("product"),
  category: z.string().default("General"),
  summary: z.string().nullable().default(null),
  attributes: z.record(z.unknown()).default({}),
  rawStructuredData: z.unknown().nullable().default(null),
});

function addFailure(failedUrls, url, reason) {
  if (!failedUrls.some((failure) => failure.url === url)) {
    failedUrls.push({ url, reason });
  }
}

function addSkipped(skippedUrls, url, reason) {
  if (skippedUrls.length < MAX_SKIPPED_URL_DETAILS && !skippedUrls.some((skipped) => skipped.url === url)) {
    skippedUrls.push({ url, reason });
  }
}

function isSpaShell($) {
  const html = $.html();
  return /<div\s+id=["'](?:root|app|__next)["']\s*>\s*<\/div>/i.test(html)
    && !/<(?:article|li|div)[^>]*class=["'][^"']*(?:product|course|card|item)[^"']*["']/i.test(html)
    && (html.match(/<a\b[^>]*href=/gi) || []).length < 5;
}

export function shouldUseBrowserFallback($, extracted) {
  const hasMeaningfulContent = extracted.some(
    (item) => !GENERIC_ENTITY_TYPES.has(String(item.entityType || "").toLowerCase()),
  );
  return isSpaShell($) && !hasMeaningfulContent;
}

function looksLikeHtmlDocument(body) {
  const text = Buffer.isBuffer(body) ? body.toString("utf8") : String(body ?? "");
  const prefix = text.replace(/^\uFEFF/, "").trimStart();
  return /^<!doctype\s+html(?:\s|>)|^<html(?:\s|>)/i.test(prefix);
}

function looksLikeXmlFeed(body) {
  const text = Buffer.isBuffer(body) ? body.toString("utf8") : String(body ?? "");
  return /<(?:rss|feed)\b/i.test(text);
}

function getAllowedCrawlUrl(rawUrl, baseUrl, options) {
  let url;
  try {
    url = normalizeUrl(new URL(rawUrl, baseUrl).href);
  } catch {
    return { reason: "Invalid URL" };
  }
  if (!isDomainAllowed(url, options.allowedDomain)) {
    return { reason: "Outside the registered domain" };
  }
  if (!options.robots.isAllowed(url, BOT_USER_AGENT)) {
    return { reason: "Disallowed by robots.txt" };
  }
  if (options.scope === "section" && options.urlPattern && !url.includes(options.urlPattern)) {
    return { reason: "Does not match the section URL pattern" };
  }
  return { url };
}

async function safeFetchText(rawUrl, { allowedDomain, allowLocalhost = false, timeoutMs = 10000 }) {
  let url = rawUrl;

  for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
    url = await assertSafeUrl(url, { allowLocalhost });
    if (!isDomainAllowed(url, allowedDomain)) {
      throw new Error(`URL is outside the registered domain: ${url}`);
    }

    const response = await axios.get(url, {
      timeout: timeoutMs,
      responseType: "text",
      maxRedirects: 0,
      maxContentLength: 30 * 1024 * 1024,
      proxy: false,
      validateStatus: () => true,
      headers: { "User-Agent": BOT_USER_AGENT, Accept: "text/plain,application/xml,text/xml,*/*" },
    });

    if (!REDIRECT_STATUSES.has(response.status)) {
      return { status: response.status, text: String(response.data ?? ""), url };
    }

    const location = response.headers.location;
    if (!location) {
      throw new Error(`Redirect from ${url} did not include a Location header.`);
    }
    if (redirectCount === MAX_REDIRECTS) {
      throw new Error(`Too many redirects while requesting ${rawUrl}.`);
    }

    url = new URL(location, url).href;
  }

  throw new Error(`Too many redirects while requesting ${rawUrl}.`);
}

async function loadRobots(targetUrl, options, crawlLogger, failedUrls, skippedUrls) {
  const robotsUrl = new URL("/robots.txt", targetUrl).href;

  try {
    const response = await safeFetchText(robotsUrl, options);
    if (response.status === 403) {
      addSkipped(skippedUrls, robotsUrl, "robots.txt returned HTTP 403; crawling denied");
      return RobotsTxtFile.from(robotsUrl, "User-agent: *\nDisallow: /");
    }
    if (response.status === 404 || response.status === 410) {
      return RobotsTxtFile.from(robotsUrl, "");
    }
    if (response.status < 200 || response.status >= 300) {
      throw new Error(`robots.txt returned HTTP ${response.status}`);
    }
    if (new URL(response.url).hostname !== new URL(robotsUrl).hostname) {
      throw new Error("robots.txt redirected to a different hostname.");
    }
    return RobotsTxtFile.from(response.url, response.text);
  } catch (error) {
    addFailure(failedUrls, robotsUrl, error.message);
    crawlLogger.error({ url: robotsUrl, error: error.message }, "Failed to safely load robots.txt");
    const failure = new Error(`Unable to verify robots.txt for ${targetUrl}: ${error.message}`, { cause: error });
    failure.failedUrls = failedUrls;
    throw failure;
  }
}

async function discoverSitemapUrls(targetUrl, robots, options, crawlLogger, failedUrls, onSkip, maxPages) {
  const sitemapUrls = robots.getSitemaps({ enqueueStrategy: "same-hostname" });
  if (sitemapUrls.length === 0) {
    sitemapUrls.push(new URL("/sitemap.xml", targetUrl).href);
  }

  const pendingSitemaps = [...sitemapUrls];
  const visitedSitemaps = new Set();
  const pageUrls = new Set();

  while (pendingSitemaps.length > 0 && visitedSitemaps.size < MAX_SITEMAPS_PER_RUN && pageUrls.size < maxPages) {
    const sitemapUrl = pendingSitemaps.shift();
    let normalizedSitemapUrl;

    try {
      normalizedSitemapUrl = normalizeUrl(sitemapUrl);
      if (visitedSitemaps.has(normalizedSitemapUrl)) continue;
      visitedSitemaps.add(normalizedSitemapUrl);

      const response = await safeFetchText(normalizedSitemapUrl, options);
      if (response.status === 404 || response.status === 410) continue;
      if (response.status < 200 || response.status >= 300) {
        throw new Error(`Sitemap returned HTTP ${response.status}`);
      }

      for await (const entry of parseSitemap(
        [{ type: "raw", content: response.text }],
        undefined,
        { emitNestedSitemaps: true, reportNetworkErrors: false },
      )) {
        if (!isDomainAllowed(entry.loc, options.allowedDomain)) {
          onSkip(entry.loc, "Outside the registered domain (sitemap)");
          continue;
        }

        if (entry.originSitemapUrl === null) {
          pendingSitemaps.push(entry.loc);
          continue;
        }

        try {
          const pageUrl = normalizeUrl(entry.loc);
          if (robots.isAllowed(pageUrl, BOT_USER_AGENT)) pageUrls.add(pageUrl);
        } catch (error) {
          crawlLogger.warn({ url: entry.loc, error: error.message }, "Ignoring invalid sitemap URL");
        }

        if (pageUrls.size >= maxPages) break;
      }
    } catch (error) {
      addFailure(failedUrls, normalizedSitemapUrl || sitemapUrl, error.message);
      crawlLogger.warn({ url: normalizedSitemapUrl || sitemapUrl, error: error.message }, "Could not read sitemap");
    }
  }

  if (pendingSitemaps.length > 0 && visitedSitemaps.size >= MAX_SITEMAPS_PER_RUN) {
    crawlLogger.warn({ limit: MAX_SITEMAPS_PER_RUN }, "Sitemap discovery reached its safety limit");
  }

  return [...pageUrls];
}

/**
 * Prepare one Crawlee crawler and a separate named request queue for each run.
 */
export async function createCrawleeCrawler(options) {
  const {
    scope,
    targetUrl,
    allowedDomain,
    urlPattern = "",
    maxPages = 50,
    customCookies = "",
    customHeaders = {},
    onItemDiscovered,
    onPageCrawled,
    allowLocalhost = false,
  } = options;
  const runId = options.runId || randomUUID();
  const maxRequests = scope === "category" || scope === "section" || scope === "entire_website"
    ? maxPages
    : 1;
  const crawlLogger = logger.child({ context: "crawlee-crawl", runId, scope, targetUrl, maxRequests });
  const failedUrls = [];
  const skippedUrls = [];
  const itemsByIdentity = new Map();
  const fetchedUrls = new Set();
  const crawledPageUrls = new Set();
  const browserFallbackUrls = new Set();
  let urlsFound = 1;
  let pagesCrawled = 0;
  let pagesFailed = 0;
  let pagesSkipped = 0;
  let itemsRejected = 0;

  const securityOptions = { allowedDomain, allowLocalhost };
  await assertSafeUrl(targetUrl, { allowLocalhost });
  if (!isDomainAllowed(targetUrl, allowedDomain)) {
    throw new Error(`Target URL is outside the registered domain: ${targetUrl}`);
  }

  const robots = await loadRobots(targetUrl, securityOptions, crawlLogger, failedUrls, skippedUrls);
  if (!robots.isAllowed(targetUrl, BOT_USER_AGENT)) {
    const error = new Error(`robots.txt disallows the requested target URL: ${targetUrl}`);
    error.skippedUrls = [...skippedUrls, { url: targetUrl, reason: "Disallowed by robots.txt" }];
    throw error;
  }

  const seedUrls = [normalizeUrl(targetUrl)];
  if (scope === "entire_website") {
    const sitemapUrls = await discoverSitemapUrls(
      targetUrl,
      robots,
      securityOptions,
      crawlLogger,
      failedUrls,
      (url, reason) => {
        pagesSkipped += 1;
        addSkipped(skippedUrls, url, reason);
      },
      Math.max(0, maxRequests - 1),
    );
    seedUrls.push(...sitemapUrls);
  }

  const uniqueSeedUrls = [...new Set(seedUrls)].filter((url) => {
    if (robots.isAllowed(url, BOT_USER_AGENT)) return true;
    pagesSkipped += 1;
    addSkipped(skippedUrls, url, "Disallowed by robots.txt");
    return false;
  });

  const requestQueue = await RequestQueue.open(`crawl-${runId}`);
  const crawler = new CheerioCrawler({
    requestQueue,
    maxRequestsPerCrawl: maxRequests,
    maxConcurrency: Math.min(3, maxRequests),
    minConcurrency: 1,
    maxRequestRetries: 3,
    useSessionPool: false,
    maxRequestsPerMinute: 30,
    requestHandlerTimeoutSecs: 45,
    respectRobotsTxtFile: false,
    retryOnBlocked: false,
    additionalMimeTypes: [OCTET_STREAM_MIME_TYPE, ...FEED_MIME_TYPES],
    preNavigationHooks: [
      async ({ request }, gotOptions) => {
        const safeUrl = await assertSafeUrl(request.url, { allowLocalhost });
        if (!isDomainAllowed(safeUrl, allowedDomain)) {
          throw new Error(`Request URL is outside the registered domain: ${safeUrl}`);
        }
        gotOptions.followRedirect = false;
        gotOptions.throwHttpErrors = false;
        request.headers["User-Agent"] = BOT_USER_AGENT;
        if (customCookies) request.headers.Cookie = customCookies;
        if (customHeaders && typeof customHeaders === "object") {
          for (const [name, value] of Object.entries(customHeaders)) {
            if (!BLOCKED_CUSTOM_HEADERS.has(name.toLowerCase())) request.headers[name] = value;
          }
        }
        fetchedUrls.add(safeUrl);
      },
    ],
    requestHandler: async ({ $, body, contentType, request, response, enqueueLinks }) => {
      const status = response?.statusCode ?? 200;
      if (REDIRECT_STATUSES.has(status)) {
        const location = response?.headers?.location;
        if (!location) throw new Error(`HTTP ${status} response omitted the Location header.`);

        const redirectCandidate = new URL(location, request.url).href;
        let redirectUrl;
        try {
          redirectUrl = await assertSafeUrl(redirectCandidate, { allowLocalhost });
        } catch (error) {
          addSkipped(skippedUrls, redirectCandidate, error.message);
          throw error;
        }
        if (!isDomainAllowed(redirectUrl, allowedDomain)) {
          addSkipped(skippedUrls, redirectUrl, "Redirect target is outside the registered domain");
          throw new Error(`Redirect target is outside the registered domain: ${redirectUrl}`);
        }
        if (!robots.isAllowed(redirectUrl, BOT_USER_AGENT)) {
          pagesSkipped += 1;
          addSkipped(skippedUrls, redirectUrl, "Disallowed by robots.txt");
          return;
        }

        await requestQueue.addRequest({ url: normalizeUrl(redirectUrl) });
        urlsFound += 1;
        return;
      }
      if (status >= 400 && status < 500) {
        pagesFailed += 1;
        addFailure(failedUrls, request.url, `HTTP ${status}`);
        crawlLogger.warn({ url: request.url, status }, "Page returned a client error; not retrying");
        return;
      }
      if (status < 200 || status >= 500) {
        throw new Error(`HTTP ${status} while fetching ${request.url}`);
      }

      const pageUrl = request.loadedUrl || request.url;
      const isMislabeledHtml = contentType?.type === OCTET_STREAM_MIME_TYPE;
      if (isMislabeledHtml && !looksLikeHtmlDocument(body)) {
        pagesFailed += 1;
        addFailure(failedUrls, request.url, "Unsupported application/octet-stream response: body is not HTML");
        crawlLogger.warn({ url: request.url }, "Rejected octet-stream response that was not an HTML document");
        return;
      }

      const isXmlFeed = FEED_MIME_TYPES.includes(contentType?.type) || looksLikeXmlFeed(body);
      const page$ = isMislabeledHtml ? cheerio.load(String(body)) : $;
      const extracted = isXmlFeed
        ? extractFeedData(String(body), pageUrl)
        : await extractFromPage(page$, pageUrl, allowedDomain);
      if (!isXmlFeed && shouldUseBrowserFallback(page$, extracted)) {
        browserFallbackUrls.add(pageUrl);
        crawlLogger.info({ url: pageUrl }, "Static response is an SPA shell; scheduling browser fallback");
        return;
      }

      const validItems = [];

      for (const candidate of extracted) {
        const result = ScrapedItemSchema.safeParse(candidate);
        if (!result.success) {
          itemsRejected += 1;
          crawlLogger.warn(
            { url: pageUrl, issues: result.error.issues },
            "Rejected extracted item that did not match the data schema",
          );
          continue;
        }
        if (!isDomainAllowed(result.data.sourceUrl, allowedDomain)) {
          itemsRejected += 1;
          crawlLogger.warn({ url: result.data.sourceUrl }, "Rejected item from outside the registered domain");
          continue;
        }
        validItems.push(result.data);
      }

      for (const item of validItems) {
        if (onItemDiscovered) await onItemDiscovered(item);
        itemsByIdentity.set(item.normalizedUrl, item);
      }

      if (!isXmlFeed && (scope === "category" || scope === "section" || scope === "entire_website")) {
        if (isMislabeledHtml) {
          const candidateUrls = new Set();
          page$(CRAWL_LINK_SELECTOR).each((_, element) => {
            const href = page$(element).attr("href");
            if (!href) return;
            const candidate = getAllowedCrawlUrl(href, pageUrl, { allowedDomain, robots, scope, urlPattern });
            if (!candidate.url) {
              pagesSkipped += 1;
              addSkipped(skippedUrls, href, candidate.reason);
              return;
            }
            candidateUrls.add(candidate.url);
          });

          const candidates = [...candidateUrls];
          const remainingRequests = Math.max(0, maxRequests - urlsFound);
          for (const url of candidates.slice(remainingRequests)) {
            pagesSkipped += 1;
            addSkipped(skippedUrls, url, "Skipped by configured request limit");
          }
          if (remainingRequests > 0) {
            const result = await requestQueue.addRequests(
              candidates.slice(0, remainingRequests).map((url) => ({ url })),
            );
            urlsFound += result.processedRequests.length;
          }
        } else {
          const result = await enqueueLinks({
            selector: CRAWL_LINK_SELECTOR,
            transformRequestFunction: (request) => {
              const candidate = getAllowedCrawlUrl(request.url, pageUrl, { allowedDomain, robots, scope, urlPattern });
              if (!candidate.url) {
                pagesSkipped += 1;
                addSkipped(skippedUrls, request.url, candidate.reason);
                return null;
              }
              request.url = candidate.url;
              return request;
            },
          });
          urlsFound += result.processedRequests.length;
        }
      }

      if (!crawledPageUrls.has(pageUrl)) {
        if (onPageCrawled) await onPageCrawled(validItems.length);
        crawledPageUrls.add(pageUrl);
        pagesCrawled += 1;
      }
    },
    failedRequestHandler: ({ request }, error) => {
      pagesFailed += 1;
      addFailure(failedUrls, request.url, error.message);
      crawlLogger.error({ url: request.url, error: error.message }, "Request failed after retries");
    },
    onSkippedRequest: ({ url, reason }) => {
      pagesSkipped += 1;
      addSkipped(skippedUrls, url, `Skipped by Crawlee: ${reason}`);
      crawlLogger.info({ url, reason }, "Request skipped");
    },
  });

  const runPlaywrightFallback = async () => {
    const remainingRequests = maxRequests - pagesCrawled - pagesFailed;
    const browserUrls = [...browserFallbackUrls].slice(0, Math.max(0, remainingRequests));
    if (browserUrls.length === 0) return;

    const browserQueue = await RequestQueue.open(`crawl-${runId}-playwright`);
    try {
      await browserQueue.addRequests(browserUrls.map((url) => ({ url })));
      const browserCrawler = new PlaywrightCrawler({
        requestQueue: browserQueue,
        maxRequestsPerCrawl: remainingRequests,
        maxConcurrency: 1,
        maxRequestRetries: 1,
        useSessionPool: false,
        maxRequestsPerMinute: 15,
        requestHandlerTimeoutSecs: 90,
        retryOnBlocked: false,
        preNavigationHooks: [
          async ({ page, request }, gotoOptions) => {
            const safeUrl = await assertSafeUrl(request.url, { allowLocalhost });
            if (!isDomainAllowed(safeUrl, allowedDomain)) {
              throw new Error(`Browser URL is outside the registered domain: ${safeUrl}`);
            }

            const headers = { "User-Agent": BOT_USER_AGENT };
            if (customCookies) headers.Cookie = customCookies;
            if (customHeaders && typeof customHeaders === "object") {
              for (const [name, value] of Object.entries(customHeaders)) {
                if (!BLOCKED_CUSTOM_HEADERS.has(name.toLowerCase())) headers[name] = value;
              }
            }
            await page.setExtraHTTPHeaders(headers);
            fetchedUrls.add(safeUrl);
            await page.route("**/*", async (route) => {
              const routeUrl = route.request().url();
              if (/^(?:about|blob|data):/i.test(routeUrl)) {
                await route.continue();
                return;
              }

              try {
                const validatedUrl = await assertSafeUrl(routeUrl, { allowLocalhost });
                if (!isDomainAllowed(validatedUrl, allowedDomain)) {
                  throw new Error(`Browser request is outside the registered domain: ${validatedUrl}`);
                }
                if (route.request().isNavigationRequest() && !robots.isAllowed(validatedUrl, BOT_USER_AGENT)) {
                  throw new Error(`Browser navigation is disallowed by robots.txt: ${validatedUrl}`);
                }
                await route.continue();
              } catch (error) {
                if (route.request().isNavigationRequest()) {
                  pagesSkipped += 1;
                  addSkipped(skippedUrls, routeUrl, error.message);
                }
                crawlLogger.debug({ url: routeUrl, error: error.message }, "Blocked unsafe browser request");
                await route.abort("blockedbyclient");
              }
            });
            gotoOptions.waitUntil = "domcontentloaded";
            gotoOptions.timeout = 45000;
          },
        ],
        requestHandler: async ({ page, request, response, enqueueLinks }) => {
          const status = response?.status() ?? 200;
          if (status >= 400) {
            pagesFailed += 1;
            addFailure(failedUrls, request.url, `HTTP ${status}`);
            return;
          }

          const pageUrl = page.url() || request.url;
          try {
            await page.waitForLoadState("networkidle", { timeout: 5000 });
          } catch (error) {
            if (error.name !== "TimeoutError") throw error;
          }
          await page.waitForTimeout(2000);
          const html = await page.content();
          const extracted = await extractFromPage(cheerio.load(html), pageUrl, allowedDomain);
          const validItems = [];
          for (const candidate of extracted) {
            const result = ScrapedItemSchema.safeParse(candidate);
            if (!result.success || !isDomainAllowed(result.data?.sourceUrl || "", allowedDomain)) {
              itemsRejected += 1;
              crawlLogger.warn(
                { url: pageUrl, issues: result.success ? undefined : result.error.issues },
                "Rejected browser-extracted item",
              );
              continue;
            }
            validItems.push(result.data);
          }

          for (const item of validItems) {
            if (onItemDiscovered) await onItemDiscovered(item);
            itemsByIdentity.set(item.normalizedUrl, item);
          }

          if (scope === "category" || scope === "section" || scope === "entire_website") {
            const result = await enqueueLinks({
              selector: "a[href]",
              transformRequestFunction: (request) => {
                try {
                  const url = normalizeUrl(request.url);
                  if (!isDomainAllowed(url, allowedDomain)) {
                    pagesSkipped += 1;
                    addSkipped(skippedUrls, url, "Outside the registered domain");
                    return null;
                  }
                  if (!robots.isAllowed(url, BOT_USER_AGENT)) {
                    pagesSkipped += 1;
                    addSkipped(skippedUrls, url, "Disallowed by robots.txt");
                    return null;
                  }
                  if (scope === "section" && urlPattern && !url.includes(urlPattern)) {
                    pagesSkipped += 1;
                    addSkipped(skippedUrls, url, "Does not match the section URL pattern");
                    return null;
                  }
                  request.url = url;
                  return request;
                } catch {
                  return null;
                }
              },
            });
            urlsFound += result.processedRequests.length;
          }

          if (!crawledPageUrls.has(pageUrl)) {
            if (onPageCrawled) await onPageCrawled(validItems.length);
            crawledPageUrls.add(pageUrl);
            pagesCrawled += 1;
          }
        },
        failedRequestHandler: ({ request }, error) => {
          pagesFailed += 1;
          addFailure(failedUrls, request.url, error.message);
          crawlLogger.error({ url: request.url, error: error.message }, "Browser request failed after retry");
        },
        onSkippedRequest: ({ url, reason }) => {
          pagesSkipped += 1;
          addSkipped(skippedUrls, url, `Skipped by Crawlee: ${reason}`);
        },
      });

      crawlLogger.info({ candidateCount: browserUrls.length }, "Starting Playwright fallback for SPA shells");
      await browserCrawler.run();
    } finally {
      await browserQueue.drop();
    }
  };

  crawlLogger.info({ seedCount: uniqueSeedUrls.length }, "Starting crawl");
  return {
    crawler,
    requestQueue,
    uniqueSeedUrls,
    maxRequests,
    failedUrls,
    skippedUrls,
    fetchedUrls,
    runPlaywrightFallback,
    getItems: () => [...itemsByIdentity.values()],
    getStats: () => ({ urlsFound, pagesCrawled, pagesFailed, pagesSkipped, itemsRejected }),
  };
}

async function extractFromPage($, url, allowedDomain) {
  const html = $.html();
  let items = extractUniversalData(html, url);

  const collectionMatch = url.match(/^(https?:\/\/[^/]+)\/collections\/([^/?#]+)/i);
  if (collectionMatch) {
    const apiUrl = `${collectionMatch[1]}/collections/${collectionMatch[2]}/products.json`;
    try {
      await assertSafeUrl(apiUrl);
      if (!isDomainAllowed(apiUrl, allowedDomain)) throw new Error("Shopify API URL is outside the registered domain.");
      const response = await axios.get(apiUrl, {
        timeout: 10000,
        maxRedirects: 0,
        maxContentLength: 10 * 1024 * 1024,
        proxy: false,
        validateStatus: (status) => status >= 200 && status < 300,
        headers: { "User-Agent": BOT_USER_AGENT, Accept: "application/json" },
      });
      if (Array.isArray(response.data?.products)) {
        items = response.data.products.map((product) => {
          const productUrl = new URL(`/products/${product.handle}`, collectionMatch[1]).href;
          return {
            title: product.title,
            price: product.variants?.[0]?.price == null ? null : String(product.variants[0].price),
            currency: "USD",
            availability: product.variants?.[0]?.available ? "InStock" : "OutOfStock",
            imageUrl: product.images?.[0]?.src || null,
            sourceUrl: productUrl,
            normalizedUrl: normalizeUrl(productUrl),
            entityType: "product",
            category: "General",
            summary: product.body_html?.replace(/<[^>]*>/g, "").slice(0, 200) || null,
            attributes: { platform: "shopify", sku: product.variants?.[0]?.sku || null },
            rawStructuredData: product,
          };
        });
      }
    } catch (error) {
      logger.warn({ url: apiUrl, error: error.message }, "Shopify JSON endpoint unavailable; using page extraction");
    }
  }

  return items;
}

export async function executeCrawleeCrawl(options) {
  const prepared = await createCrawleeCrawler(options);
  const {
    crawler,
    requestQueue,
    uniqueSeedUrls,
    maxRequests,
    failedUrls,
    skippedUrls,
    fetchedUrls,
    runPlaywrightFallback,
    getItems,
    getStats,
  } = prepared;

  try {
    if (uniqueSeedUrls.length > 0) {
      await requestQueue.addRequests(uniqueSeedUrls.map((url) => ({ url })));
    }
    await crawler.run();
    await runPlaywrightFallback();
    const stats = getStats();
    const items = getItems();
    const stopReason = stats.pagesCrawled + stats.pagesFailed >= maxRequests
      ? "max_pages_reached"
      : "queue_exhausted";
    logger.info(
      {
        runId: options.runId,
        ...stats,
        urlsFetched: fetchedUrls.size,
        itemsExtracted: items.length,
        failedUrls,
        skippedUrls,
        stopReason,
      },
      "Crawl finished",
    );
    return {
      ...stats,
      urlsFetched: fetchedUrls.size,
      items,
      failedUrls,
      skippedUrls,
      stopReason,
    };
  } finally {
    await requestQueue.drop();
  }
}
