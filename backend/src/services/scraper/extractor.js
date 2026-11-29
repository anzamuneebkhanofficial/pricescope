import * as cheerio from "cheerio";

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

/**
 * Detects currency code from text containing symbols or letters
 */
export function parseCurrency(rawString) {
  if (!rawString) return "USD";
  const str = String(rawString).trim().toUpperCase();

  // Check direct matches in mapping
  for (const [symbol, code] of Object.entries(CURRENCY_MAP)) {
    if (str.includes(symbol)) {
      return code;
    }
  }

  // 3-letter ISO code match (e.g., "USD", "EUR", "GBP", "PKR")
  const isoMatch = str.match(/\b([A-Z]{3})\b/);
  if (isoMatch && CURRENCY_MAP[isoMatch[1]]) {
    return CURRENCY_MAP[isoMatch[1]];
  }

  return "USD";
}

/**
 * Normalizes price string or number to clean decimal string (e.g. "51.77", "1450.00")
 */
export function parsePrice(rawPrice) {
  if (rawPrice === null || rawPrice === undefined) return null;
  let str = String(rawPrice).trim();
  if (!str) return null;

  // Remove common currency abbreviations and dots after them (e.g. "Rs.", "PKR.")
  str = str.replace(/^(?:Rs|PKR|USD|EUR|GBP|AUD|CAD)\.?\s*/i, "");

  // Handles standard formatted prices like "£51.77", "$1,450.50", "1.299,00 €", "5,000"
  let cleaned = str.replace(/[^\d.,]/g, "");
  if (!cleaned) return null;

  // Handle European format: 1.299,50 -> 1299.50
  if (cleaned.includes(",") && cleaned.includes(".")) {
    if (cleaned.indexOf(".") < cleaned.indexOf(",")) {
      cleaned = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      cleaned = cleaned.replace(/,/g, "");
    }
  } else if (cleaned.includes(",")) {
    // If comma followed by 3 digits -> thousands separator (e.g. 5,000 or 1,450)
    if (/,\d{3}/.test(cleaned)) {
      cleaned = cleaned.replace(/,/g, "");
    } else {
      cleaned = cleaned.replace(",", ".");
    }
  }

  const match = cleaned.match(/(\d+(?:\.\d{1,4})?)/);
  if (!match) return null;

  const num = parseFloat(match[1]);
  if (isNaN(num) || num <= 0 || !isFinite(num)) return null;

  return num.toFixed(2);
}

/**
 * Normalizes availability status
 */
export function parseAvailability(raw) {
  if (!raw) return "Unknown";
  const lower = String(raw).toLowerCase().replace(/\s+/g, " ").trim();

  if (
    lower.includes("instock") ||
    lower.includes("in stock") ||
    lower.includes("available") ||
    lower.includes("in_stock") ||
    lower.includes("ready to ship") ||
    lower.includes("ships today")
  ) {
    return "InStock";
  }

  if (
    lower.includes("outofstock") ||
    lower.includes("out of stock") ||
    lower.includes("sold out") ||
    lower.includes("soldout") ||
    lower.includes("currently unavailable") ||
    lower.includes("back in stock soon")
  ) {
    return "OutOfStock";
  }

  if (
    lower.includes("preorder") ||
    lower.includes("pre-order") ||
    lower.includes("coming soon")
  ) {
    return "PreOrder";
  }

  return "Unknown";
}

/**
 * Cleans extracted product titles (strips boilerplate site brand suffixes)
 */
function cleanTitle(rawTitle) {
  if (!rawTitle) return "Untitled Product";
  let title = String(rawTitle).replace(/\s+/g, " ").trim();

  // Strip trailing " | Site Name", " - Store Name"
  const splitSeparators = [" | ", " - ", " — ", " :: "];
  for (const sep of splitSeparators) {
    if (title.includes(sep)) {
      const parts = title.split(sep);
      if (parts[0].length >= 3) {
        title = parts[0].trim();
      }
    }
  }

  return title || "Untitled Product";
}

/**
 * Universal Multi-Tier Product Data Extractor:
 * Supports JSON-LD, Microdata, OpenGraph/Twitter, Standard E-commerce Classes, and DOM Heuristics.
 */
export function extractProductData(html, customSelectors = {}) {
  const $ = cheerio.load(html);

  let title = null;
  let price = null;
  let currency = null;
  let availability = null;
  let imageUrl = null;

  // ==========================================
  // TIER 1: Schema.org JSON-LD Structured Data
  // ==========================================
  $('script[type="application/ld+json"]').each((_, elem) => {
    try {
      const content = $(elem).text().trim();
      if (!content) return;
      const data = JSON.parse(content);
      const items = Array.isArray(data) ? data : [data];

      for (const item of items) {
        const type = item["@type"];
        const isProduct =
          type === "Product" ||
          (Array.isArray(type) && type.includes("Product")) ||
          item["@graph"] !== undefined;

        const productObj = item["@graph"]
          ? item["@graph"].find((g) => g["@type"] === "Product") || item
          : item;

        if (productObj) {
          if (!title && productObj.name) title = cleanTitle(productObj.name);
          if (!imageUrl && productObj.image) {
            imageUrl = Array.isArray(productObj.image) ? productObj.image[0] : productObj.image;
            if (typeof imageUrl === "object" && imageUrl?.url) imageUrl = imageUrl.url;
          }

          if (productObj.offers) {
            const offer = Array.isArray(productObj.offers) ? productObj.offers[0] : productObj.offers;
            if (offer && offer.price !== undefined && !price) {
              price = parsePrice(offer.price);
            }
            if (offer && offer.priceCurrency && !currency) {
              currency = parseCurrency(offer.priceCurrency);
            }
            if (offer && offer.availability && !availability) {
              availability = parseAvailability(offer.availability);
            }
          }
        }
      }
    } catch {
      // Ignore invalid JSON
    }
  });

  // ==========================================
  // TIER 2: HTML Microdata Attributes
  // ==========================================
  if (!price) {
    const itemPropPrice = $('[itemprop="price"]').first();
    if (itemPropPrice.length) {
      const val = itemPropPrice.attr("content") || itemPropPrice.text();
      price = parsePrice(val);
      if (!currency) {
        const itemPropCurr = $('[itemprop="priceCurrency"]').first().attr("content") || val;
        currency = parseCurrency(itemPropCurr);
      }
    }
  }

  if (!availability) {
    const itemPropAvail = $('[itemprop="availability"]').first().attr("content") || $('[itemprop="availability"]').first().text();
    if (itemPropAvail) availability = parseAvailability(itemPropAvail);
  }

  // ==========================================
  // TIER 3: OpenGraph & Twitter Meta Tags
  // ==========================================
  if (!title) {
    const metaTitle =
      $('meta[property="og:title"]').attr("content") ||
      $('meta[name="twitter:title"]').attr("content");
    if (metaTitle) title = cleanTitle(metaTitle);
  }

  if (!price) {
    const metaPrice =
      $('meta[property="product:price:amount"]').attr("content") ||
      $('meta[property="og:price:amount"]').attr("content") ||
      $('meta[name="twitter:data1"]').attr("content");
    if (metaPrice) price = parsePrice(metaPrice);
  }

  if (!currency) {
    const metaCurrency =
      $('meta[property="product:price:currency"]').attr("content") ||
      $('meta[property="og:price:currency"]').attr("content");
    if (metaCurrency) currency = parseCurrency(metaCurrency);
  }

  if (!imageUrl) {
    imageUrl =
      $('meta[property="og:image"]').attr("content") ||
      $('meta[name="twitter:image"]').attr("content") ||
      null;
  }

  // ==========================================
  // TIER 4: Standard E-Commerce Class Selectors
  // ==========================================
  if (!price) {
    const commonPriceSelectors = [
      ".price_color", // Books to Scrape / Oscar
      ".price", // WooCommerce / Magento / Shopify standard
      ".current-price",
      ".product-price",
      ".offer-price",
      ".sale-price",
      ".price-current",
      ".woocommerce-Price-amount",
      "[data-price]",
      ".item-price",
      ".special-price",
    ];

    for (const selector of commonPriceSelectors) {
      const elem = $(selector).first();
      if (elem.length) {
        const text = elem.attr("data-price") || elem.text();
        const detected = parsePrice(text);
        if (detected) {
          price = detected;
          if (!currency) currency = parseCurrency(text);
          break;
        }
      }
    }
  }

  // Fallback for Title: h1 or .product-title
  if (!title || title === "Untitled Product") {
    const h1 = $("h1").first().text().trim();
    if (h1) {
      title = cleanTitle(h1);
    } else {
      const classTitle = $(".product-title, .product_title, .entry-title").first().text().trim();
      if (classTitle) title = cleanTitle(classTitle);
    }
  }

  // Fallback for Availability
  if (!availability || availability === "Unknown") {
    const commonAvailSelectors = [
      ".availability",
      ".stock",
      ".in-stock",
      ".out-of-stock",
      ".product-stock",
      ".product-availability",
    ];

    for (const sel of commonAvailSelectors) {
      const text = $(sel).first().text().trim();
      if (text) {
        const parsed = parseAvailability(text);
        if (parsed !== "Unknown") {
          availability = parsed;
          break;
        }
      }
    }
  }

  // Fallback for Product Image
  if (!imageUrl) {
    const commonImgSelectors = [
      ".item.active img",
      "#product_gallery img",
      ".product-image img",
      ".woocommerce-product-gallery__image img",
      ".product-featured-image",
      "main img",
      "article img",
    ];

    for (const sel of commonImgSelectors) {
      const src = $(sel).first().attr("src");
      if (src && !src.startsWith("data:") && !src.includes("logo") && !src.includes("icon")) {
        imageUrl = src;
        break;
      }
    }
  }

  // ==========================================
  // TIER 5: Custom Configured Selectors (if any)
  // ==========================================
  if (!price && customSelectors.priceSelector) {
    const selectorText = $(customSelectors.priceSelector).first().text();
    price = parsePrice(selectorText);
    if (!currency) currency = parseCurrency(selectorText);
  }

  if (customSelectors.titleSelector) {
    const selectorText = $(customSelectors.titleSelector).first().text().trim();
    if (selectorText) title = cleanTitle(selectorText);
  }

  if (customSelectors.imageSelector) {
    const src = $(customSelectors.imageSelector).first().attr("src");
    if (src) imageUrl = src;
  }

  return {
    title: title || cleanTitle($("title").text()) || "Untitled Product",
    price: price || null,
    currency: currency || "USD",
    availability: availability || "Unknown",
    imageUrl: imageUrl || null,
  };
}
