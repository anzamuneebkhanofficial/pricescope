import * as cheerio from "cheerio";
import { extractUniversalData } from "./universalExtractor.js";
import { executeCrawleeCrawl } from "./crawleeAdapter.js";

export function resolveAbsoluteUrl(relativeUrl, baseUrl) {
  if (!relativeUrl) return null;
  try {
    return new URL(relativeUrl.trim(), baseUrl).href;
  } catch {
    return null;
  }
}

export function discoverNextPaginationUrl(html, currentUrl) {
  const $ = cheerio.load(html);
  const nextSelectors = [
    "li.next a",
    ".next a",
    "a.next",
    "a[rel='next']",
    "a:contains('Next')",
    "a:contains('Next →')",
    "a:contains('next page')",
    ".pagination-next a",
    ".pagination__next",
    "a[aria-label*='Next']",
    "a[aria-label*='next']",
  ];

  for (const selector of nextSelectors) {
    const href = $(selector).first().attr("href");
    if (href) return resolveAbsoluteUrl(href, currentUrl);
  }

  return null;
}

export function extractProductsFromListing(html, pageUrl) {
  return extractUniversalData(html, pageUrl);
}

export const executeCrawl = executeCrawleeCrawl;
