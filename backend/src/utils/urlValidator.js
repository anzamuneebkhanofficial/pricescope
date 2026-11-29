import dns from "node:dns/promises";
import net from "node:net";

const TRACKING_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "gclid",
  "fbclid",
  "mc_eid",
  "_hsenc",
  "_hsmi",
  "ref",
]);

/**
 * Normalizes URL: removes tracking parameters, trailing slash, hashes, downcases hostname.
 */
export function normalizeUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.username || parsed.password) {
      throw new Error("Credentials embedded in URLs are not permitted.");
    }
    parsed.hash = "";

    // Delete tracking search parameters
    const keysToDelete = [];
    for (const [key] of parsed.searchParams.entries()) {
      if (TRACKING_PARAMS.has(key.toLowerCase()) || key.startsWith("utm_")) {
        keysToDelete.push(key);
      }
    }
    keysToDelete.forEach((key) => parsed.searchParams.delete(key));

    // Sort query parameters for consistent hash
    parsed.searchParams.sort();

    let pathname = parsed.pathname;
    if (pathname.length > 1 && pathname.endsWith("/")) {
      pathname = pathname.slice(0, -1);
    }
    parsed.pathname = pathname;

    return parsed.toString();
  } catch {
    throw new Error("Invalid URL format");
  }
}

/**
 * Extracts and normalizes hostname/domain from a URL
 */
export function extractDomain(rawUrl) {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    throw new Error("Invalid URL format for domain extraction");
  }
}

/**
 * Checks if target domain belongs to registered competitor domain
 */
export function isDomainAllowed(productUrl, competitorDomain) {
  try {
    const productHost = new URL(productUrl).hostname.toLowerCase().replace(/^www\./, "");
    const cleanCompDomain = competitorDomain.toLowerCase().replace(/^www\./, "");
    return productHost === cleanCompDomain || productHost.endsWith(`.${cleanCompDomain}`);
  } catch {
    return false;
  }
}

/**
 * Tests if an IP address belongs to private/reserved ranges
 */
export function isPrivateIp(ip) {
  if (!ip) return true;

  // IPv4 Private & Loopback Checks
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number);
    if (parts.length !== 4) return true;

    // 0.0.0.0/8 (current network)
    if (parts[0] === 0) return true;
    // 10.0.0.0/8 (private)
    if (parts[0] === 10) return true;
    // 127.0.0.0/8 (loopback)
    if (parts[0] === 127) return true;
    // 169.254.0.0/16 (link-local & AWS metadata 169.254.169.254)
    if (parts[0] === 169 && parts[1] === 254) return true;
    // 172.16.0.0/12 (private)
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    // 192.168.0.0/16 (private)
    if (parts[0] === 192 && parts[1] === 168) return true;
    // 100.64.0.0/10 (carrier-grade NAT)
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    // 192.0.0.0/24 (IETF protocol assignments)
    if (parts[0] === 192 && parts[1] === 0 && parts[2] === 0) return true;
    // 192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24 (documentation)
    if (parts[0] === 192 && parts[1] === 0 && parts[2] === 2) return true;
    if (parts[0] === 198 && parts[1] === 51 && parts[2] === 100) return true;
    if (parts[0] === 203 && parts[1] === 0 && parts[2] === 113) return true;
    // 198.18.0.0/15 (benchmarking)
    if (parts[0] === 198 && (parts[1] === 18 || parts[1] === 19)) return true;
    // 192.88.99.0/24 (deprecated relay)
    if (parts[0] === 192 && parts[1] === 88 && parts[2] === 99) return true;
    // 224.0.0.0/4 (multicast) and 240.0.0.0/4 (reserved)
    if (parts[0] >= 224) return true;

    return false;
  }

  // IPv6 Private & Loopback Checks
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    // Unspecified and loopback
    if (lower === "::" || lower === "::1" || lower === "0:0:0:0:0:0:0:1") return true;
    // Unique local address fc00::/7
    if (lower.startsWith("fc") || lower.startsWith("fd")) return true;
    // Link local fe80::/10
    if (lower.startsWith("fe8") || lower.startsWith("fe9") || lower.startsWith("fea") || lower.startsWith("feb")) return true;
    // IPv4-mapped IPv6 addresses
    if (lower.includes("::ffff:")) {
      const ipv4Part = lower.split("::ffff:")[1];
      if (net.isIPv4(ipv4Part)) return isPrivateIp(ipv4Part);
      const words = ipv4Part.split(":");
      if (words.length === 2) {
        const high = Number.parseInt(words[0], 16);
        const low = Number.parseInt(words[1], 16);
        if (Number.isFinite(high) && Number.isFinite(low)) {
          return isPrivateIp([
            high >> 8,
            high & 255,
            low >> 8,
            low & 255,
          ].join("."));
        }
      }
      return true;
    }
    // IPv6 multicast, documentation, NAT64 and 6to4 transition ranges
    if (lower.startsWith("ff") || lower.startsWith("2001:db8:") || lower.startsWith("64:ff9b:") || lower.startsWith("2002:")) return true;
    return false;
  }

  return true;
}

/**
 * Performs DNS resolution and verifies destination IP is public
 */
export async function assertSafeUrl(rawUrl, options = {}) {
  const { allowLocalhost = false } = options;

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid URL syntax.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Forbidden protocol: ${parsed.protocol}. Only http: and https: are allowed.`);
  }

  if (parsed.username || parsed.password) {
    throw new Error("Embedded authentication credentials in URL are prohibited.");
  }

  const hostname = parsed.hostname.toLowerCase();

  // Local names are only allowed in explicit fixture mode; other private addresses remain blocked.
  if (!allowLocalhost && (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  )) {
    throw new Error(`Hostname ${hostname} resolves to local network and is rejected.`);
  }

  const isAllowedLoopback = (ip) => allowLocalhost && (
    (net.isIPv4(ip) && ip.startsWith("127.")) ||
    (net.isIPv6(ip) && (ip === "::1" || ip === "0:0:0:0:0:0:0:1"))
  );

  // If hostname is directly an IP
  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname) && !isAllowedLoopback(hostname)) {
      throw new Error(`Target IP ${hostname} is in a reserved or private address range.`);
    }
    return parsed.toString();
  }

  // Resolve DNS records
  try {
    const addresses = await dns.lookup(hostname, { all: true, verbatim: true });
    if (!addresses || addresses.length === 0) {
      throw new Error(`Could not resolve DNS records for ${hostname}`);
    }
    for (const { address } of addresses) {
      if (isPrivateIp(address) && !isAllowedLoopback(address)) {
        throw new Error(`Hostname ${hostname} resolved to private/reserved IP: ${address}`);
      }
    }
  } catch (err) {
    if (err.code === "ENOTFOUND") {
      throw new Error(`Domain not found: ${hostname}`);
    }
    throw err;
  }

  return parsed.toString();
}
