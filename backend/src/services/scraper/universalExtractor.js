import * as cheerio from "cheerio";
import { normalizeUrl } from "../../utils/urlValidator.js";

/**
 * Universal Currency Symbol to ISO-4217 code mapping
 */
const CURRENCY_MAP = {
  "£": "GBP",
  "€": "EUR",
  "$": "USD",
  "¥": "JPY",
  "₹": "INR",
  "₨": "PKR",
  "RS.": "PKR",
  "RS": "PKR",
  "PKR": "PKR",
  "USD": "USD",
  "EUR": "EUR",
  "GBP": "GBP",
  "CAD": "CAD",
  "AUD": "AUD",
  "AED": "AED",
  "SAR": "SAR",
  "CHF": "CHF",
  "CNY": "CNY",
  "SEK": "SEK",
  "NZD": "NZD",
};

export function parseCurrency(rawString) {
  if (!rawString) return "USD";
  const str = String(rawString).trim().toUpperCase();

  // Explicit check for Pakistani rupee formats
  if (/\b(?:PKR|RS\.?|₨)\b/i.test(str) || str.includes("RS.") || str.includes("RS ") || str.includes("RS-") || str.includes("₨")) {
    return "PKR";
  }

  // Check direct matches in mapping
  for (const [symbol, code] of Object.entries(CURRENCY_MAP)) {
    if (str.includes(symbol)) return code;
  }

  const isoMatch = str.match(/\b([A-Z]{3})\b/);
  if (isoMatch && CURRENCY_MAP[isoMatch[1]]) return CURRENCY_MAP[isoMatch[1]];
  return "USD";
}

export function parsePrice(rawPrice) {
  if (rawPrice === null || rawPrice === undefined) return null;
  let str = String(rawPrice).trim();
  if (!str) return null;

  // Ignore percentage discounts or ratings like "63% OFF"
  if (/%|\b(?:off|discount|stars?)\b/i.test(str)) {
    const withoutDiscount = str.replace(/\b\d+%\s*off\b/gi, "").trim();
    if (withoutDiscount) str = withoutDiscount;
  }

  // Clean away common labels (e.g. "Regular price Rs.18,990", "Sale price: Rs.0")
  str = str.replace(/regular\s*price/gi, "");
  str = str.replace(/sale\s*price/gi, "");
  str = str.replace(/^(?:Rs|PKR|USD|EUR|GBP|AUD|CAD)\.?\s*/i, "");

  // If multiple prices exist in the string (e.g. "Rs.19,990 Rs.0 Rs.19,990"),
  // match candidate numbers with commas/dots
  const numberCandidates = str.match(/\b\d+(?:,\d+)*(?:\.\d+)?\b/g);
  if (numberCandidates && numberCandidates.length > 0) {
    // Pick the highest valid candidate > 0 (ignores zero placeholders like Rs.0)
    for (const cand of numberCandidates) {
      let cleaned = cand.replace(/,/g, ""); // strip thousands separators (e.g. 18,990 -> 18990)
      const num = parseFloat(cleaned);
      if (!isNaN(num) && num > 0 && isFinite(num)) {
        return num.toFixed(2);
      }
    }
  }

  // Fallback direct cleanup
  let cleaned = str.replace(/[^\d.,]/g, "");
  if (!cleaned) return null;

  if (cleaned.includes(",") && cleaned.includes(".")) {
    if (cleaned.indexOf(".") < cleaned.indexOf(",")) {
      cleaned = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      cleaned = cleaned.replace(/,/g, "");
    }
  } else if (cleaned.includes(",")) {
    if (/,\d{2,3}$/.test(cleaned) && !/,\d{2}$/.test(cleaned)) {
      cleaned = cleaned.replace(/,/g, "");
    } else {
      cleaned = cleaned.replace(/,/g, "");
    }
  }

  const match = cleaned.match(/(\d+(?:\.\d{1,4})?)/);
  if (!match) return null;
  const num = parseFloat(match[1]);
  if (isNaN(num) || num <= 0 || !isFinite(num)) return null;
  return num.toFixed(2);
}

export function parseAvailability(raw) {
  if (!raw) return "Unknown";
  const lower = String(raw).toLowerCase().replace(/\s+/g, " ").trim();
  if (lower.includes("instock") || lower.includes("in stock") || lower.includes("available")) return "InStock";
  if (lower.includes("outofstock") || lower.includes("out of stock") || lower.includes("sold out")) return "OutOfStock";
  return "Available";
}

function extractCatalogItemsFromState(root, pageUrl) {
  const entities = [];

  const scanObj = (obj, depth = 0) => {
    if (!obj || depth > 4 || entities.length >= 100) return;
    if (Array.isArray(obj)) {
      for (const item of obj) {
        if (item && typeof item === "object") {
          const title = item.title || item.name || item.productName || item.courseTitle;
          const price = item.price || item.currentPrice || item.regularPrice || item.salePrice;
          if (title && String(title).length > 2 && (price !== undefined || item.image || item.sku)) {
            const parsedPrice = price !== undefined ? parsePrice(price) : null;
            const parsedCurrency = parseCurrency(item.currency || item.priceCurrency || "USD");
            const img = item.image || item.thumbnail || item.imageUrl || item.featured_image;
            const source = item.slug ? `${pageUrl.replace(/\/$/, "")}/${item.slug}` : (item.url || pageUrl);

            entities.push({
              title: String(title).trim(),
              entityType: "product",
              summary: item.description || item.summary || null,
              price: parsedPrice,
              currency: parsedCurrency,
              availability: item.available === false || item.inStock === false ? "OutOfStock" : "InStock",
              imageUrl: typeof img === "string" ? img : null,
              sourceUrl: source,
              normalizedUrl: normalizeUrl(source),
              category: item.category || "Catalog",
              attributes: { ...item },
              rawStructuredData: item,
            });
          } else {
            scanObj(item, depth + 1);
          }
        }
      }
    } else if (typeof obj === "object") {
      for (const key of Object.keys(obj)) {
        const normalizedKey = key.toLowerCase();
        if (
          normalizedKey.includes("product")
          || normalizedKey.includes("item")
          || normalizedKey.includes("catalog")
          || normalizedKey.includes("course")
          || normalizedKey === "data"
          || normalizedKey === "state"
          || normalizedKey === "payload"
        ) {
          scanObj(obj[key], depth + 1);
        }
      }
    }
  };

  scanObj(root);
  return entities;
}

/**
 * Extracts catalog data from Next.js and Nuxt JSON payloads embedded in HTML.
 */
export function extractEmbeddedFrameworkState(html, pageUrl) {
  const $ = cheerio.load(html);
  const entities = [];
  const payloads = [
    { selector: 'script#__NEXT_DATA__[type="application/json"]', getRoot: (data) => data?.props?.pageProps },
    { selector: 'script#__NUXT_DATA__[type="application/json"]', getRoot: (data) => data },
  ];

  for (const { selector, getRoot } of payloads) {
    const rawPayload = $(selector).html();
    if (!rawPayload) continue;

    try {
      const root = getRoot(JSON.parse(rawPayload));
      if (root) entities.push(...extractCatalogItemsFromState(root, pageUrl));
    } catch {
      // Ignore invalid embedded JSON payloads.
    }
  }

  return entities;
}

/**
 * Universal JSON-LD Structured Data Extractor
 * Supports any Schema.org type: Course, Product, Article, JobPosting, LocalBusiness, Event, Recipe, etc.
 */
export function extractStructuredData(html, pageUrl) {
  const $ = cheerio.load(html);
  const entities = [];

  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const raw = $(el).html();
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const graph = Array.isArray(parsed) ? parsed : parsed["@graph"] ? parsed["@graph"] : [parsed];

      for (const item of graph) {
        if (!item || typeof item !== "object") continue;
        const type = (item["@type"] || "General").toString().toLowerCase();

        const title = item.name || item.headline || item.title;
        if (!title) continue;

        let price = null;
        let currency = "USD";
        if (item.offers) {
          const offer = Array.isArray(item.offers) ? item.offers[0] : item.offers;
          if (offer && offer.price) {
            price = parsePrice(offer.price);
            currency = parseCurrency(offer.priceCurrency || currency);
          }
        }

        const imageUrl = item.image
          ? (typeof item.image === "string" ? item.image : (item.image.url || (Array.isArray(item.image) ? item.image[0] : null)))
          : null;

        const attributes = { ...item };
        delete attributes["@context"];
        delete attributes["@graph"];

        entities.push({
          title: String(title).trim(),
          entityType: type,
          summary: item.description || null,
          price: price,
          currency: currency,
          availability: item.offers ? parseAvailability(item.offers.availability) : "Unknown",
          imageUrl: imageUrl,
          sourceUrl: item.url || pageUrl,
          normalizedUrl: normalizeUrl(item.url || pageUrl),
          category: item.category || type,
          attributes,
          rawStructuredData: item,
        });
      }
    } catch {
      // Ignore JSON parsing errors
    }
  });

  return entities;
}

export function extractFeedData(xml, feedUrl) {
  const $ = cheerio.load(xml, { xmlMode: true });

  return $("item, entry")
    .map((_, element) => {
      const entry = $(element);
      const title = entry.children("title").first().text().trim();
      const linkElement = entry.children("link").first();
      const rawLink = linkElement.attr("href") || linkElement.text().trim();
      if (!title || !rawLink) return null;

      let sourceUrl;
      try {
        sourceUrl = new URL(rawLink, feedUrl).href;
      } catch {
        return null;
      }

      const priceElement = entry.children().filter((__, child) => /(?:^|:)price$/i.test(child.tagName)).first();
      const rawPrice = priceElement.text().trim();
      const price = parsePrice(rawPrice);
      const imageElement = entry.find("enclosure").first();
      const rawImage = imageElement.attr("url")
        || entry.children().filter((__, child) => /(?:^|:)content$/i.test(child.tagName)).first().attr("url");
      let imageUrl = null;
      if (rawImage) {
        try {
          imageUrl = new URL(rawImage, feedUrl).href;
        } catch {
          imageUrl = null;
        }
      }

      const summary = entry.children("description, summary, content").first().text().trim();
      const categoryElement = entry.children("category").first();
      const category = categoryElement.attr("term") || categoryElement.text().trim();

      return {
        title,
        entityType: price === null ? "article" : "product",
        summary: summary || null,
        price,
        currency: parseCurrency(rawPrice),
        availability: parseAvailability(
          entry.children().filter((__, child) => /(?:^|:)availability$/i.test(child.tagName)).first().text(),
        ),
        imageUrl,
        sourceUrl,
        normalizedUrl: normalizeUrl(sourceUrl),
        category: category || (price === null ? "Feed" : "Product"),
        attributes: {
          feedId: entry.children("guid, id").first().text().trim() || null,
          publishedAt: entry.children("pubDate, published, updated").first().text().trim() || null,
        },
        rawStructuredData: null,
      };
    })
    .get()
    .filter(Boolean);
}

/**
 * Universal Semantic Grid & Card Extractor
 * Detects repeating card containers across diverse frameworks:
 * E-commerce, modern educational platforms (CodeWithHarry, Udemy clones),
 * directory listings, restaurant menus, articles, and blogs.
 */
export function extractUniversalCards(html, pageUrl) {
  const $ = cheerio.load(html);
  const entities = [];

  const candidateSelectors = [
    // Modern Tailwind & App cards
    ".bg-card",
    "[class*='bg-card']",
    "[class*='course-card']",
    "[class*='CourseCard']",
    "[class*='product-card']",
    "[class*='ProductCard']",
    "[class*='listing-card']",
    "[class*='restaurant-card']",
    "[class*='job-card']",
    "[class*='snap-start'][class*='rounded-2xl']",
    "[data-testid*='product']",
    "[data-testid*='item']",
    "article.product_pod",
    "article",
    ".card",
    ".grid-item",
    "li.product",
    "div.border.rounded-lg",
    "div.border.rounded-md",
  ];

  for (const selector of candidateSelectors) {
    const cards = $(selector);
    if (cards.length > 0) {
      cards.each((_, el) => {
        const card = $(el);

        // Find primary headline / title
        const titleEl = card.find("h1, h2, h3, h4, [class*='title'], [class*='Title']").first();
        const rawTitle = titleEl.text().trim() || card.find("a").first().attr("title") || card.find("img").first().attr("alt") || card.find("p.font-bold, p.font-semibold").first().text().trim();
        if (!rawTitle || rawTitle.length < 2) return;

        // Find link or generate unique entity path for button-based SPA cards
        const linkEl = card.is("a") ? card : card.find("a[href]").first();
        const rawHref = linkEl.attr("href");
        let absoluteUrl = pageUrl;
        if (rawHref && !rawHref.startsWith("javascript:") && rawHref !== "#") {
          try {
            absoluteUrl = new URL(rawHref, pageUrl).href;
          } catch {
            absoluteUrl = pageUrl;
          }
        } else {
          // SPA buttons/carousels with no href: generate unique deterministic entity path
          const titleSlug = rawTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
          const baseClean = pageUrl.split("?")[0].split("#")[0].replace(/\/$/, "");
          absoluteUrl = `${baseClean}/item/${titleSlug}`;
        }

        // Find image
        const imgEl = card.find("img").first();
        const rawImg = imgEl.attr("src") || imgEl.attr("data-src");
        let absoluteImg = null;
        if (rawImg) {
          try {
            absoluteImg = new URL(rawImg, pageUrl).href;
          } catch {
            absoluteImg = rawImg;
          }
        }

        // Find description / summary
        const summary = card.find("p, [class*='description'], [class*='summary']").first().text().trim() || null;

        // Find pricing if present
        let price = null;
        let currency = "USD";
        const priceContainer = card.find("[class*='price'], [class*='Price'], span.text-primary, span:contains('Rs'), span:contains('PKR'), span:contains('₹'), span:contains('$'), span:contains('£'), span:contains('€')").first();
        if (priceContainer.length > 0) {
          const priceText = priceContainer.text().trim();
          price = parsePrice(priceText);
          currency = parseCurrency(priceText);
        } else {
          // Heuristic fallback for text containing currency
          const cardText = card.text();
          const match = cardText.match(/([₹$£€]|Rs\.?|PKR)\s*(\d+(?:,\d+)*(?:\.\d+)?)/i);
          if (match) {
            price = parsePrice(match[0]);
            currency = parseCurrency(match[1]);
          }
        }

        // If card text contains Rs or PKR, force PKR
        if (card.text().match(/\b(?:Rs\.?|PKR)\b/i)) {
          currency = "PKR";
        }

        // Collect arbitrary badges and metadata attributes
        const attributes = {};
        card.find("span, badge, div.text-sm").each((i, metaEl) => {
          const t = $(metaEl).text().trim();
          if (t && t.length < 50 && !t.includes("\n") && i < 6) {
            attributes[`tag_${i + 1}`] = t;
          }
        });

        // Determine Entity Type
        let entityType = "general";
        const lowerUrl = absoluteUrl.toLowerCase();
        if (lowerUrl.includes("course") || card.text().toLowerCase().includes("lesson")) {
          entityType = "course";
        } else if (price !== null) {
          entityType = "product";
        } else if (lowerUrl.includes("blog") || lowerUrl.includes("article") || card.is("article")) {
          entityType = "article";
        }

        entities.push({
          title: rawTitle.replace(/\s+/g, " ").trim(),
          entityType,
          summary: summary ? summary.replace(/\s+/g, " ").trim() : null,
          price,
          currency,
          availability: "InStock",
          imageUrl: absoluteImg,
          sourceUrl: absoluteUrl,
          normalizedUrl: normalizeUrl(absoluteUrl),
          category: entityType.charAt(0).toUpperCase() + entityType.slice(1),
          attributes,
          rawStructuredData: null,
        });
      });

      if (entities.length > 0) break;
    }
  }

  return entities;
}

/**
 * Master Universal Document Extractor:
 * Extracts BOTH repeating entity cards (30-50 products per page) and structured entities.
 * Never drops 36 products just because 1 Organization metadata was found!
 */
export function extractUniversalData(html, pageUrl) {
  // 1. First priority for listing / category / storefront pages: Extract all entity cards!
  const cards = extractUniversalCards(html, pageUrl);
  if (cards.length > 0) {
    return cards;
  }

  // 2. Next.js / Nuxt embedded state extraction (instant JSON catalog)
  const embeddedState = extractEmbeddedFrameworkState(html, pageUrl);
  if (embeddedState.length > 0) {
    return embeddedState;
  }

  // 3. Structured Data (JSON-LD) for single product / event / article pages
  const structured = extractStructuredData(html, pageUrl);
  // Only use structured data if it contains actual products/courses/articles, not just site entities
  const relevantStructured = structured.filter(
    (item) =>
      item.entityType !== "organization" &&
      item.entityType !== "website" &&
      item.entityType !== "onlinestore" &&
      item.entityType !== "store" &&
      item.entityType !== "localbusiness"
  );
  if (relevantStructured.length > 0) {
    return relevantStructured;
  }

  // 3. Single Page Document / OpenGraph Fallback
  const $ = cheerio.load(html);
  const ogTitle = $('meta[property="og:title"]').attr("content") || $("title").text().trim();
  if (ogTitle) {
    const ogDesc = $('meta[property="og:description"]').attr("content") || $('meta[name="description"]').attr("content") || null;
    const ogImage = $('meta[property="og:image"]').attr("content") || null;
    const ogType = $('meta[property="og:type"]').attr("content") || "page";

    return [
      {
        title: ogTitle,
        entityType: ogType,
        summary: ogDesc,
        price: null,
        currency: "USD",
        availability: "Unknown",
        imageUrl: ogImage,
        sourceUrl: pageUrl,
        normalizedUrl: normalizeUrl(pageUrl),
        category: "WebPage",
        attributes: {
          siteName: $('meta[property="og:site_name"]').attr("content") || null,
        },
        rawStructuredData: null,
      },
    ];
  }

  return [];
}
