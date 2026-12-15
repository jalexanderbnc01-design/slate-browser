import zlib from 'node:zlib';

export interface VirtualPageElement {
  id: number;
  tag: string;
  role?: string;
  label: string;
  selector: string;
  value?: string;
  href?: string;
  interactive: boolean;
  risk?: 'none' | 'low' | 'medium' | 'high';
  bounding: { x: number; y: number; width: number; height: number };
}

export interface VirtualPageSnapshot {
  url: string;
  title: string;
  textSummary: string;
  elements: VirtualPageElement[];
  domTree: Record<string, unknown>;
  httpStatus: number | null;
  scrollY: number;
}

const FONT_5X7: Record<string, string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ',': ['00000', '00000', '00000', '00000', '00100', '00100', '01000'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '_': ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
  '?': ['01110', '10001', '00001', '00110', '00100', '00000', '00100'],
  '=': ['00000', '00000', '11111', '00000', '11111', '00000', '00000'],
  '&': ['01100', '10010', '10100', '01000', '10101', '10010', '01101'],
  '[': ['01110', '01000', '01000', '01000', '01000', '01000', '01110'],
  ']': ['01110', '00010', '00010', '00010', '00010', '00010', '01110'],
  '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
  ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '#': ['01010', '11111', '01010', '01010', '11111', '01010', '00000'],
  '|': ['00100', '00100', '00100', '00100', '00100', '00100', '00100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width: number, height: number, rgb: Uint8Array): Buffer {
  const stride = width * 3 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0;
    const srcStart = y * width * 3;
    raw.set(rgb.subarray(srcStart, srcStart + width * 3), rowStart + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 1 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function fillRect(
  rgb: Uint8Array,
  canvasW: number,
  canvasH: number,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  g: number,
  b: number
) {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(canvasW, Math.ceil(x + w));
  const y1 = Math.min(canvasH, Math.ceil(y + h));
  for (let py = y0; py < y1; py++) {
    let idx = (py * canvasW + x0) * 3;
    for (let px = x0; px < x1; px++) {
      rgb[idx] = r;
      rgb[idx + 1] = g;
      rgb[idx + 2] = b;
      idx += 3;
    }
  }
}

function strokeRect(
  rgb: Uint8Array,
  canvasW: number,
  canvasH: number,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  g: number,
  b: number
) {
  fillRect(rgb, canvasW, canvasH, x, y, w, 1, r, g, b);
  fillRect(rgb, canvasW, canvasH, x, y + h - 1, w, 1, r, g, b);
  fillRect(rgb, canvasW, canvasH, x, y, 1, h, r, g, b);
  fillRect(rgb, canvasW, canvasH, x + w - 1, y, 1, h, r, g, b);
}

function drawText(
  rgb: Uint8Array,
  canvasW: number,
  canvasH: number,
  text: string,
  x: number,
  y: number,
  scale: number,
  r: number,
  g: number,
  b: number,
  maxWidth: number
) {
  const upper = text.toUpperCase();
  const charAdvance = 6 * scale;
  let cursorX = Math.floor(x);
  const limitX = Math.floor(x + maxWidth);
  for (let i = 0; i < upper.length; i++) {
    if (cursorX + 5 * scale > limitX) break;
    const glyph = FONT_5X7[upper[i]] || FONT_5X7[' '];
    for (let row = 0; row < 7; row++) {
      const line = glyph[row];
      for (let col = 0; col < 5; col++) {
        if (line[col] === '1') {
          fillRect(rgb, canvasW, canvasH, cursorX + col * scale, y + row * scale, scale, scale, r, g, b);
        }
      }
    }
    cursorX += charAdvance;
  }
}

export function renderPageFramePng(snapshot: VirtualPageSnapshot, viewport: { width: number; height: number }): Buffer {
  const width = Math.max(320, Math.min(1280, Math.round(viewport.width || 1280)));
  const height = Math.max(240, Math.min(800, Math.round(viewport.height || 800)));
  const scaleX = width / Math.max(1, viewport.width || 1280);
  const scaleY = height / Math.max(1, viewport.height || 800);
  const rgb = new Uint8Array(width * height * 3);

  // Dark slate surface background (#090f1d)
  fillRect(rgb, width, height, 0, 0, width, height, 9, 15, 29);

  // Page header bar
  fillRect(rgb, width, height, 0, 0, width, Math.round(52 * scaleY), 15, 23, 42);
  fillRect(rgb, width, height, 0, Math.round(52 * scaleY), width, 1, 30, 41, 59);
  drawText(
    rgb,
    width,
    height,
    snapshot.title || 'SLATE BROWSER',
    Math.round(24 * scaleX),
    Math.round(14 * scaleY),
    2,
    226,
    232,
    240,
    width - Math.round(48 * scaleX)
  );
  drawText(
    rgb,
    width,
    height,
    snapshot.url,
    Math.round(24 * scaleX),
    Math.round(35 * scaleY),
    1,
    34,
    211,
    238,
    width - Math.round(48 * scaleX)
  );

  // Content summary card
  const contentTop = Math.round(72 * scaleY);
  const contentW = Math.max(200, width - Math.round(48 * scaleX));
  fillRect(rgb, width, height, Math.round(24 * scaleX), contentTop, contentW, Math.round(108 * scaleY), 15, 23, 42);
  strokeRect(rgb, width, height, Math.round(24 * scaleX), contentTop, contentW, Math.round(108 * scaleY), 30, 58, 95);

  const summary = (snapshot.textSummary || 'Enter a URL or search query above to load a live web page.').slice(0, 360);
  const charsPerLine = Math.max(28, Math.floor((contentW - 24) / 6));
  for (let lineIdx = 0; lineIdx < 5; lineIdx++) {
    const slice = summary.slice(lineIdx * charsPerLine, (lineIdx + 1) * charsPerLine).trim();
    if (!slice) break;
    drawText(
      rgb,
      width,
      height,
      slice,
      Math.round(36 * scaleX),
      contentTop + 14 + lineIdx * 16,
      1,
      148,
      163,
      184,
      contentW - 24
    );
  }

  // Interactive elements rendered at scaled bounding positions
  for (const el of snapshot.elements.slice(0, 24)) {
    const bx = Math.round(el.bounding.x * scaleX);
    const by = Math.round((el.bounding.y - snapshot.scrollY) * scaleY);
    const bw = Math.max(40, Math.round(el.bounding.width * scaleX));
    const bh = Math.max(24, Math.round(el.bounding.height * scaleY));
    if (by + bh < contentTop + Math.round(118 * scaleY) || by > height - 12) continue;

    if (el.tag === 'input' || el.tag === 'textarea') {
      fillRect(rgb, width, height, bx, by, bw, bh, 2, 6, 23);
      strokeRect(rgb, width, height, bx, by, bw, bh, 56, 189, 248);
      drawText(rgb, width, height, el.value || el.label || 'Search...', bx + 10, by + Math.max(6, Math.floor((bh - 7) / 2)), 1, 226, 232, 240, bw - 20);
    } else if (el.tag === 'button') {
      fillRect(rgb, width, height, bx, by, bw, bh, 8, 145, 178);
      strokeRect(rgb, width, height, bx, by, bw, bh, 34, 211, 238);
      drawText(rgb, width, height, el.label || 'Action', bx + 10, by + Math.max(6, Math.floor((bh - 7) / 2)), 1, 248, 250, 252, bw - 20);
    } else {
      fillRect(rgb, width, height, bx, by, bw, bh, 17, 24, 39);
      strokeRect(rgb, width, height, bx, by, bw, bh, 51, 65, 85);
      drawText(rgb, width, height, `[${el.id}] ${el.label}`, bx + 10, by + Math.max(6, Math.floor((bh - 7) / 2)), 1, 103, 232, 249, bw - 20);
    }
  }

  return encodePng(width, height, rgb);
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function stripTags(input: string): string {
  return decodeHtmlEntities(input.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
}

export async function fetchVirtualPage(
  url: string,
  viewport: { width: number; height: number }
): Promise<VirtualPageSnapshot> {
  if (!url || url === 'about:blank') {
    return {
      url: 'about:blank',
      title: 'New Tab',
      textSummary: 'Slate Browser Ready. Enter any URL or search query in the address bar.',
      elements: [
        {
          id: 1,
          tag: 'input',
          role: 'searchbox',
          label: 'Search the web or enter URL',
          selector: 'input[name="q"]',
          interactive: true,
          risk: 'none',
          bounding: { x: 40, y: 210, width: Math.min(620, viewport.width - 220), height: 40 },
        },
        {
          id: 2,
          tag: 'button',
          role: 'button',
          label: 'Search Web',
          selector: 'button[type="submit"]',
          interactive: true,
          risk: 'none',
          bounding: { x: Math.min(676, viewport.width - 170), y: 210, width: 130, height: 40 },
        },
        {
          id: 3,
          tag: 'link',
          role: 'link',
          label: 'Wikipedia - Nuclear Fusion',
          selector: 'a[href="https://en.wikipedia.org/wiki/Nuclear_fusion"]',
          href: 'https://en.wikipedia.org/wiki/Nuclear_fusion',
          interactive: true,
          risk: 'none',
          bounding: { x: 40, y: 270, width: Math.min(520, viewport.width - 80), height: 34 },
        },
        {
          id: 4,
          tag: 'link',
          role: 'link',
          label: 'ITER Fusion Energy Project',
          selector: 'a[href="https://www.iter.org"]',
          href: 'https://www.iter.org',
          interactive: true,
          risk: 'none',
          bounding: { x: 40, y: 314, width: Math.min(520, viewport.width - 80), height: 34 },
        },
      ],
      domTree: {
        tag: 'html',
        children: [
          {
            tag: 'body',
            children: [
              { tag: 'input', id: 'search', role: 'searchbox', label: 'Search the web' },
              { tag: 'button', role: 'button', label: 'Search Web' },
            ],
          },
        ],
      },
      httpStatus: 200,
      scrollY: 0,
    };
  }

  let targetFetchUrl = url;
  let searchQuery = '';
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('google.') && parsed.pathname === '/search') {
      searchQuery = parsed.searchParams.get('q') || '';
      if (searchQuery) {
        targetFetchUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(searchQuery)}`;
      }
    }
  } catch {
    // Use raw URL
  }

  let html = '';
  let httpStatus = 200;
  try {
    const response = await fetch(targetFetchUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(8000),
    });
    httpStatus = response.status;
    html = await response.text();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      url,
      title: `Page Fetch Notice - ${url}`,
      textSummary: `Unable to fetch ${url} from the container network (${message}). Try another public HTTPS page or search query.`,
      elements: [
        {
          id: 1,
          tag: 'link',
          label: 'Open New Tab',
          selector: 'a[href="about:blank"]',
          href: 'about:blank',
          interactive: true,
          risk: 'none',
          bounding: { x: 40, y: 210, width: 260, height: 36 },
        },
      ],
      domTree: { tag: 'html', children: [{ tag: 'body', label: message }] },
      httpStatus: 502,
      scrollY: 0,
    };
  }

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const rawTitle = titleMatch ? stripTags(titleMatch[1]) : '';
  const title = searchQuery ? `${searchQuery} - Web Search` : (rawTitle || url);

  const cleanedHtml = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ');

  const textSummary = stripTags(cleanedHtml).slice(0, 4500) || `Loaded ${url}`;

  const elements: VirtualPageElement[] = [];
  let nextY = 205;
  const colWidth = Math.max(260, Math.min(760, viewport.width - 80));

  // Add search box element at top
  elements.push({
    id: 1,
    tag: 'input',
    role: 'searchbox',
    label: searchQuery || 'Search or filter page',
    selector: 'input[type="search"]',
    value: searchQuery || undefined,
    interactive: true,
    risk: 'none',
    bounding: { x: 24, y: nextY, width: Math.max(180, colWidth - 140), height: 36 },
  });
  elements.push({
    id: 2,
    tag: 'button',
    role: 'button',
    label: 'Go',
    selector: 'button[type="submit"]',
    interactive: true,
    risk: 'none',
    bounding: { x: 24 + Math.max(180, colWidth - 140) + 12, y: nextY, width: 110, height: 36 },
  });
  nextY += 48;

  // Parse links from HTML
  const linkRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  const seenHrefs = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = linkRegex.exec(cleanedHtml)) !== null && elements.length < 60) {
    let href = decodeHtmlEntities(match[1].trim());
    const label = stripTags(match[2]).slice(0, 120);
    if (!label || !href || href.startsWith('#') || href.startsWith('javascript:')) continue;

    // Resolve DuckDuckGo redirect links if present
    if (href.includes('uddg=')) {
      try {
        const ddgUrl = new URL(href, 'https://html.duckduckgo.com');
        const uddg = ddgUrl.searchParams.get('uddg');
        if (uddg) href = uddg;
      } catch {
        // ignore
      }
    }

    try {
      href = new URL(href, url).toString();
    } catch {
      continue;
    }

    if (!/^https?:/i.test(href) || seenHrefs.has(href)) continue;
    seenHrefs.add(href);

    const id = elements.length + 1;
    elements.push({
      id,
      tag: 'link',
      role: 'link',
      label,
      selector: `a[href="${href.replace(/"/g, '\\"')}"]`,
      href,
      interactive: true,
      risk: 'none',
      bounding: { x: 24, y: nextY, width: colWidth, height: 32 },
    });
    nextY += 38;
  }

  // Parse headings for DOM visibility
  const headingRegex = /<(h[1-3])\b[^>]*>([\s\S]*?)<\/\1>/gi;
  while ((match = headingRegex.exec(cleanedHtml)) !== null && elements.length < 80) {
    const tag = match[1].toLowerCase();
    const label = stripTags(match[2]).slice(0, 140);
    if (!label) continue;
    const id = elements.length + 1;
    elements.push({
      id,
      tag,
      label,
      selector: `${tag}:nth-of-type(${id})`,
      interactive: false,
      risk: 'none',
      bounding: { x: 24, y: nextY, width: colWidth, height: 28 },
    });
    nextY += 34;
  }

  const domTree = {
    tag: 'html',
    children: [
      { tag: 'head', children: [{ tag: 'title', label: title }] },
      {
        tag: 'body',
        children: elements.slice(0, 20).map((el) => ({
          tag: el.tag,
          role: el.role,
          label: el.label,
          children: [],
        })),
      },
    ],
  };

  return {
    url,
    title,
    textSummary,
    elements,
    domTree,
    httpStatus,
    scrollY: 0,
  };
}
