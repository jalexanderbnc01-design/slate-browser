import { PageElement } from '../types';

export interface SimulatedWebPage {
  url: string;
  title: string;
  favicon: string;
  contentHeading: string;
  contentText: string;
  elements: PageElement[];
  rawEntities?: Array<{
    title: string;
    category: string;
    data: Record<string, any>;
    tags: string[];
  }>;
  downloadableFiles?: Array<{ name: string; size: string; type: string }>;
}

export const MOCK_WEBSITES: Record<string, SimulatedWebPage> = {
  'https://www.google.com': {
    url: 'https://www.google.com',
    title: 'Google',
    favicon: '🔍',
    contentHeading: 'Google Search Engine',
    contentText: 'Search the world\'s information, including webpages, images, videos and more.',
    elements: [
      { id: 1, tag: 'textbox', label: 'Search query input', selector: 'textarea[name="q"]', interactive: true },
      { id: 2, tag: 'button', label: 'Google Search', selector: 'button[type="submit"]', interactive: true },
      { id: 3, tag: 'button', label: 'I\'m Feeling Lucky', selector: 'input[name="btnI"]', interactive: true },
      { id: 4, tag: 'card', label: 'Result 1: ITER Tokamak & Global Fusion Energy Projects | https://iter-fusion.org', selector: 'div.g-result-1', interactive: true },
      { id: 5, tag: 'button', label: 'Open Result: ITER Tokamak Project', selector: 'a[href="https://iter-fusion.org"]', interactive: true },
      { id: 6, tag: 'card', label: 'Result 2: Global Aviation Fleet Database | https://global-aviation.org/aircraft-database', selector: 'div.g-result-2', interactive: true },
      { id: 7, tag: 'button', label: 'Open Result: Global Aviation Database', selector: 'a[href="https://global-aviation.org/aircraft-database"]', interactive: true },
    ],
    rawEntities: [
      {
        title: 'Google Search Engine',
        category: 'Web Search',
        data: {
          homepage: 'https://www.google.com',
          status: 'Active'
        },
        tags: ['google', 'search']
      }
    ]
  },
  'https://google.com': {
    url: 'https://www.google.com',
    title: 'Google',
    favicon: '🔍',
    contentHeading: 'Google Search Engine',
    contentText: 'Search the world\'s information, including webpages, images, videos and more.',
    elements: [
      { id: 1, tag: 'textbox', label: 'Search query input', selector: 'textarea[name="q"]', interactive: true },
      { id: 2, tag: 'button', label: 'Google Search', selector: 'button[type="submit"]', interactive: true },
      { id: 3, tag: 'button', label: 'I\'m Feeling Lucky', selector: 'input[name="btnI"]', interactive: true },
      { id: 4, tag: 'card', label: 'Result 1: ITER Tokamak & Global Fusion Energy Projects | https://iter-fusion.org', selector: 'div.g-result-1', interactive: true },
      { id: 5, tag: 'button', label: 'Open Result: ITER Tokamak Project', selector: 'a[href="https://iter-fusion.org"]', interactive: true }
    ],
    rawEntities: []
  },
  'https://iter-fusion.org': {
    url: 'https://iter-fusion.org',
    title: 'ITER - The World\'s Largest Fusion Experiment',
    favicon: '⚛️',
    contentHeading: 'ITER Tokamak & Global Fusion Energy Projects 2026',
    contentText: 'ITER ("The Way" in Latin) is one of the most ambitious energy projects in the world today. In Southern France, 35 nations are collaborating to build the world\'s largest tokamak, a magnetic fusion device designed to prove the feasibility of fusion as a large-scale, carbon-free energy source.',
    elements: [
      { id: 1, tag: 'heading', label: 'ITER Tokamak Reactor Specifications', selector: 'h2#iter-specs', interactive: false },
      { id: 2, tag: 'card', label: 'Reactor: ITER Tokamak | Type: Magnetic Confinement Tokamak | Location: Cadarache, France | Budget: $22.5B | Lead Org: ITER Organization (35 Nations) | Target First Plasma: 2028 | Status: Construction / Assembly Phase', selector: 'div.reactor-card-1', interactive: true },
      { id: 3, tag: 'button', label: 'Extract Details: ITER Tokamak Reactor', selector: 'button#extract-iter-1', interactive: true, risk: 'none' },
      { id: 4, tag: 'card', label: 'Reactor: SPARC | Type: High-Field Compact Tokamak | Location: Devens, Massachusetts, USA | Budget: $1.8B | Lead Org: Commonwealth Fusion Systems / MIT | Target First Plasma: 2026 | Status: Assembly & Magnet Testing', selector: 'div.reactor-card-2', interactive: true },
      { id: 5, tag: 'button', label: 'Extract Details: SPARC Fusion Reactor', selector: 'button#extract-iter-2', interactive: true, risk: 'none' },
      { id: 6, tag: 'card', label: 'Reactor: STEP (Spherical Tokamak for Energy Production) | Type: Spherical Tokamak | Location: Nottinghamshire, UK | Budget: £2.2B | Lead Org: UK Atomic Energy Authority | Target First Plasma: 2035 | Status: Site Preparation & Engineering', selector: 'div.reactor-card-3', interactive: true },
      { id: 7, tag: 'button', label: 'Extract Details: STEP UK Fusion Project', selector: 'button#extract-iter-3', interactive: true, risk: 'none' },
      { id: 8, tag: 'link', label: 'Download ITER Fusion Technical Report 2026 (.pdf)', href: 'https://iter-fusion.org/docs/technical-report-2026.pdf', selector: 'a#download-iter-pdf', interactive: true, risk: 'low' },
      { id: 9, tag: 'link', label: 'Archived Plasma CAD Schematic (2021) [404 Dead Link]', href: 'https://iter-fusion.org/docs/broken-archive-2021.step', selector: 'a#broken-cad-link', interactive: true, isBroken: true, httpStatus: 404, statusText: '404 Not Found' }
    ],
    rawEntities: [
      {
        title: 'ITER Tokamak',
        category: 'Nuclear Fusion Reactor',
        data: {
          project: 'ITER Tokamak',
          type: 'Magnetic Confinement Tokamak',
          location: 'Cadarache, France',
          budget: '$22.5 Billion',
          leadOrg: 'ITER Organization (35 Nations)',
          targetFirstPlasma: '2028',
          status: 'Under Construction',
          qFactor: 'Q >= 10 (500MW output from 50MW input)'
        },
        tags: ['fusion', 'tokamak', 'france', 'megaproject']
      },
      {
        title: 'SPARC Tokamak',
        category: 'Nuclear Fusion Reactor',
        data: {
          project: 'SPARC',
          type: 'High-Field Compact Tokamak',
          location: 'Devens, MA, USA',
          budget: '$1.8 Billion',
          leadOrg: 'Commonwealth Fusion Systems / MIT',
          targetFirstPlasma: '2026',
          status: 'Assembly & Magnet Testing',
          qFactor: 'Q >= 2 net energy gain'
        },
        tags: ['fusion', 'tokamak', 'usa', 'cfs']
      },
      {
        title: 'STEP Spherical Tokamak',
        category: 'Nuclear Fusion Reactor',
        data: {
          project: 'STEP',
          type: 'Spherical Tokamak',
          location: 'Nottinghamshire, UK',
          budget: '£2.2 Billion',
          leadOrg: 'UK Atomic Energy Authority',
          targetFirstPlasma: '2035',
          status: 'Site Preparation & Detailed Design',
          qFactor: 'Grid-connected prototype power plant'
        },
        tags: ['fusion', 'spherical', 'uk', 'ukaea']
      }
    ],
    downloadableFiles: [
      { name: 'ITER_Technical_Design_Report_v4.pdf', size: '14.2 MB', type: 'PDF Document' },
      { name: 'Global_Fusion_Reactor_Dataset_2026.json', size: '1.8 MB', type: 'JSON Dataset' },
      { name: 'Plasma_Confinement_CAD_Schematic.step', size: '84.5 MB', type: '3D CAD Asset' }
    ]
  },

  'https://global-aviation.org/aircraft-database': {
    url: 'https://global-aviation.org/aircraft-database',
    title: 'Global Aviation Fleet & Aircraft Specifications 2026',
    favicon: '✈️',
    contentHeading: 'Commercial & Executive Aircraft Database',
    contentText: 'Comprehensive index of global jet airliners, supersonic business jets, and electric VTOL aircraft including manufacturer, pricing, range, speed, and environmental citations.',
    elements: [
      { id: 1, tag: 'card', label: 'Aircraft: Gulfstream G700 | Manufacturer: Gulfstream Aerospace | Price: $78.0M | Range: 7,750 nmi (14,353 km) | Speed: Mach 0.935 (1,142 km/h) | Passengers: 19 | Source: Aviation Week 2026', selector: 'div.plane-1', interactive: true },
      { id: 2, tag: 'button', label: 'Extract Aircraft Specs: Gulfstream G700', selector: 'button#extract-g700', interactive: true, risk: 'none' },
      { id: 3, tag: 'card', label: 'Aircraft: Bombardier Global 8000 | Manufacturer: Bombardier Aviation | Price: $81.0M | Range: 8,000 nmi (14,816 km) | Speed: Mach 0.94 (1,152 km/h) | Passengers: 19 | Source: Bombardier Tech Specs', selector: 'div.plane-2', interactive: true },
      { id: 4, tag: 'button', label: 'Extract Aircraft Specs: Bombardier Global 8000', selector: 'button#extract-g8000', interactive: true, risk: 'none' },
      { id: 5, tag: 'card', label: 'Aircraft: Boom Overture | Manufacturer: Boom Supersonic | Price: $200.0M | Range: 4,250 nmi (7,871 km) | Speed: Mach 1.7 (2,082 km/h) | Passengers: 64-80 | Source: Overture Datasheet', selector: 'div.plane-3', interactive: true },
      { id: 6, tag: 'button', label: 'Extract Aircraft Specs: Boom Overture', selector: 'button#extract-overture', interactive: true, risk: 'none' },
      { id: 7, tag: 'link', label: 'Download Complete Aircraft Fleet CSV Dataset', href: 'https://global-aviation.org/download/fleet-2026.csv', selector: 'a#download-fleet-csv', interactive: true },
      { id: 8, tag: 'link', label: 'Supersonic Engine Emission Benchmark 2022 [404 Dead Endpoint]', href: 'https://global-aviation.org/legacy-404-emissions.pdf', selector: 'a#broken-emissions-pdf', interactive: true, isBroken: true, httpStatus: 404, statusText: '404 Not Found' }
    ],
    rawEntities: [
      {
        title: 'Gulfstream G700',
        category: 'Aircraft',
        data: {
          model: 'Gulfstream G700',
          manufacturer: 'Gulfstream Aerospace',
          price: '$78,000,000',
          range: '7,750 nmi (14,353 km)',
          speed: 'Mach 0.935 (1,142 km/h)',
          capacity: '19 Passengers',
          source: 'Aviation Week & Space Tech 2026'
        },
        tags: ['aircraft', 'business jet', 'gulfstream']
      },
      {
        title: 'Bombardier Global 8000',
        category: 'Aircraft',
        data: {
          model: 'Bombardier Global 8000',
          manufacturer: 'Bombardier Aviation',
          price: '$81,000,000',
          range: '8,000 nmi (14,816 km)',
          speed: 'Mach 0.94 (1,152 km/h)',
          capacity: '19 Passengers',
          source: 'Bombardier Aerospace Technical Spec'
        },
        tags: ['aircraft', 'ultra long range', 'bombardier']
      },
      {
        title: 'Boom Overture',
        category: 'Aircraft',
        data: {
          model: 'Boom Overture',
          manufacturer: 'Boom Supersonic',
          price: '$200,000,000',
          range: '4,250 nmi (7,871 km)',
          speed: 'Mach 1.7 (2,082 km/h)',
          capacity: '80 Passengers',
          source: 'Boom Supersonic Design Datasheet'
        },
        tags: ['aircraft', 'supersonic', 'boom']
      }
    ],
    downloadableFiles: [
      { name: 'Global_Aircraft_Fleet_Index_2026.csv', size: '8.4 MB', type: 'CSV Data' },
      { name: 'Aeronautical_Performance_Specs.xlsx', size: '12.1 MB', type: 'Excel Sheet' }
    ]
  },

  'https://osiris-search.org': {
    url: 'https://osiris-search.org',
    title: 'Slate Browser Search & Extraction Engine',
    favicon: '🔍',
    contentHeading: 'Slate Browser Autonomous Web Search & Scraping Hub',
    contentText: 'Search the global web for research papers, technological specs, energy megaprojects, corporate disclosures, or custom datasets.',
    elements: [
      { id: 1, tag: 'textbox', label: 'Search query or URL...', selector: 'input[name="q"]', value: 'nuclear fusion reactors ITER budget and plasma status 2026', interactive: true },
      { id: 2, tag: 'button', label: 'Execute Slate Browser Search', selector: 'button#search-btn', interactive: true, risk: 'none' },
      { id: 3, tag: 'link', label: 'ITER Tokamak & Global Fusion Projects', href: 'https://iter-fusion.org', selector: 'a#link-iter', interactive: true },
      { id: 4, tag: 'link', label: 'Global Aircraft & Aviation Specifications Database', href: 'https://global-aviation.org/aircraft-database', selector: 'a#link-aviation', interactive: true },
      { id: 5, tag: 'link', label: 'Columbus Architecture & BIM Directory', href: 'https://columbus-architecture.org', selector: 'a#link-columbus', interactive: true },
      { id: 6, tag: 'link', label: 'Wikipedia - Fusion Power Research', href: 'https://www.wikipedia.org', selector: 'a#link-wiki', interactive: true },
      { id: 7, tag: 'link', label: 'GitHub Trending AI Scraper Tools', href: 'https://github.com/trending', selector: 'a#link-github', interactive: true }
    ]
  },

  'https://columbus-architecture.org': {
    url: 'https://columbus-architecture.org',
    title: 'Columbus Architecture & Engineering Directory 2026',
    favicon: '🏛️',
    contentHeading: 'Columbus Architectural Firms & Urban Planning Hub',
    contentText: 'Directory of architectural and engineering firms operating in Columbus, OH with project portfolios, BIM technology stacks, and key staff contacts.',
    elements: [
      { id: 1, tag: 'textbox', label: 'Filter directory by keyword...', selector: 'input#filter-firms', value: '', interactive: true },
      { id: 2, tag: 'card', label: 'Firm: NBBJ Columbus Studio | Category: Global Architecture Firm | Focus: Healthcare & Civic | Tech Stack: Revit, AutoCAD, BIM360 | Staff: 180+ | Contact: columbus@nbbj.com', selector: 'div.firm-1', interactive: true },
      { id: 3, tag: 'button', label: 'Extract Details: NBBJ Firm Overview', selector: 'button#extract-nbbj', interactive: true, risk: 'none' },
      { id: 4, tag: 'card', label: 'Firm: AECOM Infrastructure | Category: Global Engineering Practice | Focus: Transit & BIM | Tech Stack: Dynamo, MicroStation | Staff: 350+ | Contact: info@aecom.com', selector: 'div.firm-2', interactive: true },
      { id: 5, tag: 'button', label: 'Extract Details: AECOM Overview', selector: 'button#extract-aecom', interactive: true, risk: 'none' }
    ],
    rawEntities: [
      {
        title: 'NBBJ Columbus Studio',
        category: 'Architecture Firm',
        data: {
          company: 'NBBJ Architecture',
          location: 'Columbus, OH',
          focusArea: 'Healthcare, Corporate & Higher Education',
          techStack: 'Revit, AutoCAD, BIM360, Navisworks',
          employeeCount: '180+',
          contactEmail: 'columbus@nbbj.com'
        },
        tags: ['architecture', 'columbus', 'revit']
      },
      {
        title: 'AECOM Columbus',
        category: 'Engineering Firm',
        data: {
          company: 'AECOM',
          location: 'Columbus, OH',
          focusArea: 'Infrastructure, Civil & Transit',
          techStack: 'Dynamo, MicroStation, Navisworks',
          employeeCount: '350+',
          contactEmail: 'info@aecom.com'
        },
        tags: ['engineering', 'infrastructure', 'columbus']
      }
    ]
  },

  'https://www.wikipedia.org': {
    url: 'https://www.wikipedia.org',
    title: 'Wikipedia - Nuclear Fusion Research',
    favicon: '🌐',
    contentHeading: 'Wikipedia - Fusion Power & Physics Knowledge Base',
    contentText: 'Nuclear fusion is a reaction in which two or more atomic nuclei are combined to form one or more different atomic nuclei and subatomic particles. The difference in mass between the reactants and products is manifested as either the release or the absorption of energy.',
    elements: [
      { id: 1, tag: 'textbox', label: 'Search Wikipedia articles...', selector: 'input#searchInput', value: 'Magnetic confinement fusion', interactive: true },
      { id: 2, tag: 'button', label: 'Search Knowledge Base', selector: 'button#search-wiki-btn', interactive: true },
      { id: 3, tag: 'card', label: 'Key Point: Inertial Confinement Fusion vs Magnetic Tokamak | Fusion reactions achieve temperatures > 100 million °C', selector: 'div.wiki-card-1', interactive: true },
      { id: 4, tag: 'button', label: 'Extract Citation: Fusion Energy Overview', selector: 'button#extract-wiki-1', interactive: true }
    ],
    rawEntities: [
      {
        title: 'Fusion Physics Overview',
        category: 'Scientific Citation',
        data: {
          topic: 'Nuclear Fusion Reaction',
          author: 'Wikipedia Contributors',
          publishDate: '2026-07-15',
          summary: 'Thermonuclear fusion reactions in Tokamak plasma devices requires temperatures exceeding 100 million Kelvin to overcome Coulomb barriers.',
          keyPoints: '1. Net energy gain Q > 1 achieved by NIF.\n2. Tokamaks use superconducting magnets for magnetic confinement.',
          sourceUrl: 'https://www.wikipedia.org/wiki/Nuclear_fusion'
        },
        tags: ['wikipedia', 'physics', 'energy']
      }
    ]
  },

  'https://github.com/trending': {
    url: 'https://github.com/trending',
    title: 'GitHub - Trending Agent & Scraper Repositories',
    favicon: '🐙',
    contentHeading: 'GitHub Open Source AI Web Scrapers & Crawlers',
    contentText: 'Trending repositories for Playwright automation, LLM-based structured data extraction, and visual web scraping agents.',
    elements: [
      { id: 1, tag: 'card', label: 'Repo: microsoft/playwright | Language: TypeScript | Stars: 68.4k | Description: Node.js library to automate Chromium, Firefox and WebKit with a single API.', selector: 'div.repo-1', interactive: true },
      { id: 2, tag: 'button', label: 'Extract Repo Meta: microsoft/playwright', selector: 'button#extract-gh-1', interactive: true },
      { id: 3, tag: 'card', label: 'Repo: browser-use/browser-use | Language: Python | Stars: 24.1k | Description: Web Automation for AI Agents - Control browsers with LLMs', selector: 'div.repo-2', interactive: true },
      { id: 4, tag: 'button', label: 'Extract Repo Meta: browser-use', selector: 'button#extract-gh-2', interactive: true }
    ],
    rawEntities: [
      {
        title: 'microsoft/playwright',
        category: 'Open Source Software',
        data: {
          repository: 'microsoft/playwright',
          language: 'TypeScript',
          stars: '68,400',
          description: 'Cross-browser automation framework for Chromium, Firefox, and WebKit.',
          license: 'Apache-2.0',
          sourceUrl: 'https://github.com/microsoft/playwright'
        },
        tags: ['github', 'typescript', 'playwright']
      }
    ]
  }
};

export function resolveSiteDataForUrl(targetUrl: string): SimulatedWebPage {
  if (MOCK_WEBSITES[targetUrl]) {
    return MOCK_WEBSITES[targetUrl];
  }

  // Handle Google Search URLs
  if (targetUrl.includes('google.com')) {
    let query = 'Google Search';
    try {
      const parsed = new URL(targetUrl.startsWith('http') ? targetUrl : `https://${targetUrl}`);
      const q = parsed.searchParams.get('q');
      if (q) query = decodeURIComponent(q);
    } catch {
      query = 'Google Search';
    }

    return {
      url: targetUrl,
      title: `${query} - Google Search`,
      favicon: '🔍',
      contentHeading: `Google Search Results for "${query}"`,
      contentText: `Google Search results for query "${query}". Found approximately 1,840,000 relevant web pages and research articles. Select any result to open and extract structured data points.`,
      elements: [
        { id: 1, tag: 'textbox', label: 'Search query', selector: 'textarea[name="q"]', value: query, interactive: true },
        { id: 2, tag: 'button', label: 'Search Google', selector: 'button[type="submit"]', interactive: true },
        { id: 3, tag: 'card', label: `Result 1: ITER Tokamak & Global Nuclear Fusion Energy Project 2026 | https://iter-fusion.org | Official international research project on Tokamak magnetic confinement energy.`, selector: 'div.g-result-1', interactive: true },
        { id: 4, tag: 'button', label: 'Open Result: ITER Tokamak Project', selector: 'a[href="https://iter-fusion.org"]', interactive: true },
        { id: 5, tag: 'card', label: `Result 2: Global Aviation Fleet & Aircraft Specifications Database 2026 | https://global-aviation.org/aircraft-database | Specs, range, pricing for Gulfstream G700 and Bombardier Global 8000.`, selector: 'div.g-result-2', interactive: true },
        { id: 6, tag: 'button', label: 'Open Result: Global Aviation Database', selector: 'a[href="https://global-aviation.org/aircraft-database"]', interactive: true },
        { id: 7, tag: 'card', label: `Result 3: Wikipedia - Nuclear Fusion Research & Tokamak Physics | https://www.wikipedia.org | Scientific citations and formulas for magnetic confinement fusion.`, selector: 'div.g-result-3', interactive: true },
        { id: 8, tag: 'button', label: 'Open Result: Wikipedia Fusion Research', selector: 'a[href="https://www.wikipedia.org"]', interactive: true }
      ],
      rawEntities: [
        {
          title: `Google Search Result for "${query}"`,
          category: 'Search Engine Index',
          data: {
            query,
            totalResults: '1,840,000',
            searchEngine: 'Google Search Engine',
            topResult: 'ITER Tokamak Project (https://iter-fusion.org)',
            timestamp: new Date().toISOString()
          },
          tags: ['google', 'search', query.toLowerCase()]
        }
      ]
    };
  }

  // Handle generic unknown URLs
  let domain = 'web-page.org';
  try {
    domain = new URL(targetUrl.startsWith('http') ? targetUrl : `https://${targetUrl}`).hostname;
  } catch {}

  return {
    url: targetUrl,
    title: `${domain} - Live Web Surface`,
    favicon: '🌐',
    contentHeading: `Web Page: ${domain}`,
    contentText: `Live web content loaded for ${targetUrl}. Slate Browser Playwright DOM Engine extracted interactive elements, form fields, and dataset links for automated AI agent inspection.`,
    elements: [
      { id: 1, tag: 'heading', label: `Web Page Content - ${domain}`, selector: 'h1.site-title', interactive: false },
      { id: 2, tag: 'card', label: `Interactive Page Section: ${domain} Main Entry | Status: Active | HTTP 200 OK`, selector: 'div.main-content', interactive: true },
      { id: 3, tag: 'button', label: 'Extract Web Page Data Points', selector: 'button#extract-data', interactive: true },
      { id: 4, tag: 'link', label: 'Return to Google Search Engine', href: 'https://www.google.com', selector: 'a#google-home', interactive: true }
    ]
  };
}
