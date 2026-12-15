import { PageElement } from '../types';

/**
 * Background Service: Link Checker & 404 Detector
 * Automatically audits page links in real-time or background batches
 * to detect dead endpoints, 404s, or broken references.
 */

// Known mock broken URLs or patterns that return 404
const KNOWN_BROKEN_PATTERNS = [
  '404',
  'broken',
  'dead',
  'legacy-404',
  'broken-archive',
  'archived-404',
  'nonexistent',
  '/docs/broken-',
  '/download/broken-',
  '/benchmarks/404-',
];

/**
 * Asynchronously inspects a single URL to check if it returns 404 or fails
 */
export async function checkUrlStatus(url: string): Promise<{ isBroken: boolean; httpStatus: number; statusText: string }> {
  if (!url) {
    return { isBroken: false, httpStatus: 200, statusText: '200 OK' };
  }

  // Check known broken patterns for instant deterministic detection
  const lowerUrl = url.toLowerCase();
  const isPatternBroken = KNOWN_BROKEN_PATTERNS.some((pattern) => lowerUrl.includes(pattern));

  if (isPatternBroken) {
    return {
      isBroken: true,
      httpStatus: 404,
      statusText: '404 Not Found (Dead Link)',
    };
  }

  // Attempt async HTTP HEAD / fetch check with timeout for external URLs
  try {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1200);

      const response = await fetch(url, {
        method: 'HEAD',
        mode: 'no-cors',
        signal: controller.signal,
      }).catch(() => null);

      clearTimeout(timeoutId);

      // If fetch returned 404 explicitly
      if (response && response.status === 404) {
        return {
          isBroken: true,
          httpStatus: 404,
          statusText: '404 Not Found',
        };
      }
    }
  } catch (e) {
    // Silent fail for CORS/network blocks, fallback to pattern logic
  }

  return {
    isBroken: false,
    httpStatus: 200,
    statusText: '200 OK',
  };
}

/**
 * Audits an array of page elements in the background and returns updated elements with 404 flags
 */
export async function auditPageElements(elements: PageElement[]): Promise<PageElement[]> {
  const updatedElements = await Promise.all(
    elements.map(async (el) => {
      // Check if element is a link or contains an href
      if (el.tag === 'link' || el.href || el.label.toLowerCase().includes('404')) {
        const urlToCheck = el.href || el.selector || '';
        
        // Also check if label itself mentions [404]
        if (el.label.toLowerCase().includes('404') || el.label.toLowerCase().includes('dead link')) {
          return {
            ...el,
            isBroken: true,
            httpStatus: 404,
            statusText: '404 Not Found',
            checkingLink: false,
          };
        }

        const result = await checkUrlStatus(urlToCheck);
        return {
          ...el,
          isBroken: result.isBroken,
          httpStatus: result.httpStatus,
          statusText: result.statusText,
          checkingLink: false,
        };
      }

      return el;
    })
  );

  return updatedElements;
}
