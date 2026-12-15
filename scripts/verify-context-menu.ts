import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { BrowserRuntime } from '../src/server/BrowserRuntime';

const BASE_URL = 'http://localhost:3000';

function resolveTestChromium(): string | undefined {
  const candidates = [
    process.env.OSIRIS_CHROMIUM_PATH,
    (() => {
      try {
        return chromium.executablePath();
      } catch {
        return '';
      }
    })(),
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ].filter(Boolean) as string[];
  const msRoot = '/ms-playwright';
  if (fs.existsSync(msRoot)) {
    for (const entry of fs.readdirSync(msRoot)) {
      candidates.push(
        path.join(msRoot, entry, 'chrome-linux64', 'chrome'),
        path.join(msRoot, entry, 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
      );
    }
  }
  return candidates.find((p) => fs.existsSync(p));
}

async function verifyRuntimeInputAndContextMenu() {
  console.log('--- PART 1: RUNTIME MOUSE INPUT & CONTEXT MENU VERIFICATION ---');
  process.env.OSIRIS_PROFILE_PATH = `/tmp/slate-ctx-test-${process.pid}`;
  const runtime = new BrowserRuntime();
  await runtime.ensureStarted();
  assert.equal(runtime.isVirtualMode(), false, 'Expected live Playwright Chromium runtime');

  await runtime.setViewport(1280, 820, 1);
  const state = await runtime.navigate(undefined, `${BASE_URL}/test-site/context`);
  const tabId = state.activeTabId;
  const page = runtime.getActivePage()!;
  await page.waitForSelector('#custom-ctx-zone');

  const boxOf = async (selector: string) => {
    const b = await page.locator(selector).first().boundingBox();
    assert(b, `Missing bounding box for ${selector}`);
    return {
      cx: Math.round(b.x + Math.min(b.width / 2, 40)),
      cy: Math.round(b.y + b.height / 2),
      box: b,
    };
  };

  // 1. Verify right-click forwards button=2 without navigating or converting to left-click
  const linkPos = await boxOf('#ctx-link');
  await runtime.pointer({ tabId, action: 'down', x: linkPos.cx, y: linkPos.cy, button: 2 });
  await runtime.pointer({ tabId, action: 'up', x: linkPos.cx, y: linkPos.cy, button: 2 });
  await page.waitForTimeout(40);
  const afterRightUrl = page.url();
  assert(afterRightUrl.endsWith('/test-site/context'), `Right-click must NOT navigate link; got ${afterRightUrl}`);
  const rightButtonSeen = await page.locator('#mouse-log').getAttribute('data-last-button');
  assert.equal(rightButtonSeen, '2', 'Expected right-click mousedown button === 2');
  console.log('✓ Right-click reached Chromium with button=2 and did not convert to left-click');

  // 2. Verify middle-click forwards button=1 (auxclick)
  const bgPos = await boxOf('#ctx-heading');
  await runtime.pointer({ tabId, action: 'down', x: bgPos.cx, y: bgPos.cy, button: 1 });
  await runtime.pointer({ tabId, action: 'up', x: bgPos.cx, y: bgPos.cy, button: 1 });
  const auxClicks = Number(await page.locator('#mouse-log').getAttribute('data-auxclicks'));
  const auxBtn = await page.locator('#mouse-log').getAttribute('data-aux-button');
  assert(auxClicks >= 1 && auxBtn === '1', `Expected middle-click auxclick button=1, got count=${auxClicks} btn=${auxBtn}`);
  console.log('✓ Middle-click forwarding verified (auxclick button=1)');

  // 3. Verify double-click (clickCount=1 -> clickCount=2)
  await runtime.pointer({ tabId, action: 'down', x: bgPos.cx, y: bgPos.cy, button: 0, clickCount: 1 });
  await runtime.pointer({ tabId, action: 'up', x: bgPos.cx, y: bgPos.cy, button: 0, clickCount: 1 });
  await runtime.pointer({ tabId, action: 'down', x: bgPos.cx, y: bgPos.cy, button: 0, clickCount: 2 });
  await runtime.pointer({ tabId, action: 'up', x: bgPos.cx, y: bgPos.cy, button: 0, clickCount: 2 });
  const dblClicks = Number(await page.locator('#mouse-log').getAttribute('data-dblclicks'));
  assert(dblClicks >= 1, `Expected dblclick count >= 1, got ${dblClicks}`);
  console.log('✓ Double-click (clickCount=2) forwarding verified');

  // 4. Verify modifier keys (Shift + Ctrl)
  await runtime.pointer({ tabId, action: 'down', x: bgPos.cx, y: bgPos.cy, button: 0, shiftKey: true, ctrlKey: true });
  await runtime.pointer({ tabId, action: 'up', x: bgPos.cx, y: bgPos.cy, button: 0, shiftKey: true, ctrlKey: true });
  assert.equal(await page.locator('#mouse-log').getAttribute('data-shift-key'), 'true');
  assert.equal(await page.locator('#mouse-log').getAttribute('data-ctrl-key'), 'true');
  console.log('✓ Modifier keys (Shift + Ctrl) forwarded accurately');

  // 5. Verify click-and-drag text selection + selection hit-test
  const textBox = (await boxOf('#ctx-selectable')).box;
  await runtime.pointer({ tabId, action: 'move', x: textBox.x + 4, y: textBox.y + 8, button: 0, buttons: 0 });
  await runtime.pointer({ tabId, action: 'down', x: textBox.x + 4, y: textBox.y + 8, button: 0, buttons: 1 });
  await runtime.pointer({ tabId, action: 'move', x: textBox.x + 220, y: textBox.y + 10, button: 0, buttons: 1 });
  await runtime.pointer({ tabId, action: 'up', x: textBox.x + 220, y: textBox.y + 10, button: 0, buttons: 0 });
  const ctxSelection = await runtime.inspectContextMenu(tabId, textBox.x + 60, textBox.y + 8);
  assert(ctxSelection.selectedText.length > 5, `Expected drag selection text, got "${ctxSelection.selectedText}"`);
  assert(ctxSelection.targetTypes.includes('selection'), 'Expected targetTypes to include selection');
  assert.equal(ctxSelection.canCopy, true);
  console.log(`✓ Click-and-drag selection verified ("${ctxSelection.selectedText.slice(0, 32)}...")`);

  // Clear selection before remaining hit-tests
  await page.evaluate(() => window.getSelection()?.removeAllRanges());

  // 6. Element hit-testing across link, image, linked image, input, password, editable, video, audio, iframe, background
  const ctxLink = await runtime.inspectContextMenu(tabId, linkPos.cx, linkPos.cy);
  assert(ctxLink.targetTypes.includes('link') && ctxLink.linkHref?.includes('/test-site/research'));

  const imgPos = await boxOf('#ctx-image');
  const ctxImg = await runtime.inspectContextMenu(tabId, imgPos.cx, imgPos.cy);
  assert(ctxImg.targetTypes.includes('image') && ctxImg.imageSrc?.includes('/test-site/sample-image.png'));

  const linkedImgPos = await boxOf('#ctx-linked-image');
  const ctxLinkedImg = await runtime.inspectContextMenu(tabId, linkedImgPos.cx, linkedImgPos.cy);
  assert(ctxLinkedImg.targetTypes.includes('link') && ctxLinkedImg.targetTypes.includes('image'));

  const inputPos = await boxOf('#ctx-input');
  const ctxInput = await runtime.inspectContextMenu(tabId, inputPos.cx, inputPos.cy);
  assert(ctxInput.targetTypes.includes('input') && ctxInput.isInput && ctxInput.isEditable && ctxInput.canPaste);

  const passPos = await boxOf('#ctx-password');
  const ctxPass = await runtime.inspectContextMenu(tabId, passPos.cx, passPos.cy);
  assert.equal(ctxPass.sensitive, true);
  assert.equal(ctxPass.canCopy, false);
  assert.equal(ctxPass.canCut, false);

  const editPos = await boxOf('#ctx-editable');
  const ctxEditable = await runtime.inspectContextMenu(tabId, editPos.cx, editPos.cy);
  assert(ctxEditable.targetTypes.includes('editable') && ctxEditable.isEditable);

  const videoPos = await boxOf('#ctx-video');
  const ctxVideo = await runtime.inspectContextMenu(tabId, videoPos.cx, videoPos.cy);
  assert(ctxVideo.targetTypes.includes('video') && Boolean(ctxVideo.videoSrc));

  const audioPos = await boxOf('#ctx-audio');
  const ctxAudio = await runtime.inspectContextMenu(tabId, audioPos.cx, audioPos.cy);
  assert(ctxAudio.targetTypes.includes('audio') && Boolean(ctxAudio.audioSrc));

  const framePos = await boxOf('#ctx-iframe');
  const ctxFrame = await runtime.inspectContextMenu(tabId, framePos.cx, framePos.cy);
  assert.equal(ctxFrame.isFrame, true);
  assert(ctxFrame.frameSrc?.includes('/test-site/research'));

  const ctxBg = await runtime.inspectContextMenu(tabId, 8, 8);
  assert(ctxBg.targetTypes.includes('background'));
  console.log('✓ Element detection verified for link, image, linked-image, input, password(redacted), contenteditable, video, audio, iframe, background');

  // 7. Verify custom webpage context menu detection on right-click
  const customZonePos = await boxOf('#custom-ctx-zone');
  await runtime.pointer({ tabId, action: 'down', x: customZonePos.cx, y: customZonePos.cy, button: 2 });
  await runtime.pointer({ tabId, action: 'up', x: customZonePos.cx, y: customZonePos.cy, button: 2 });
  const ctxCustom = await runtime.inspectContextMenu(tabId, customZonePos.cx, customZonePos.cy);
  assert.equal(ctxCustom.customMenuHandled, true, 'Expected customMenuHandled=true when page prevents default contextmenu');
  const customMenuVisible = await page.locator('#custom-page-menu').isVisible();
  assert.equal(customMenuVisible, true, 'Expected custom webpage menu to render inside Chromium');
  console.log('✓ Webpage-defined custom context menu preserved & detected');

  // 8. Verify real context actions (select_all, copy, cut, paste, blocked password copy, save_resource, source, pdf, media, open_new_window)
  const selRes = await runtime.contextEditAction(tabId, 'select_all', { selector: '#ctx-input' });
  assert.equal(selRes.ok, true);
  const copyRes = await runtime.contextEditAction(tabId, 'copy', { selector: '#ctx-input' });
  assert.equal(copyRes.text, 'Editable context input value');
  const cutRes = await runtime.contextEditAction(tabId, 'cut', { selector: '#ctx-input' });
  assert.equal(cutRes.ok, true);
  assert.equal(await page.locator('#ctx-input').inputValue(), '');
  const pasteRes = await runtime.contextEditAction(tabId, 'paste', { selector: '#ctx-input', text: 'Pasted context value' });
  assert.equal(pasteRes.ok, true);
  assert.equal(await page.locator('#ctx-input').inputValue(), 'Pasted context value');

  await page.locator('#ctx-password').focus();
  const passCopyRes = await runtime.contextEditAction(tabId, 'copy', { selector: '#ctx-password' });
  assert.equal(passCopyRes.ok, false, 'Password copy must be blocked');

  const dlArtifact = await runtime.saveResourceAs(tabId, `${BASE_URL}/test-site/sample-image.png`, 'ctx-test.png');
  const storedFile = decodeURIComponent(dlArtifact.fileRef!.split('/').pop()!);
  const confined = runtime.resolveConfinedDownloadPath(storedFile);
  assert(confined && fs.existsSync(confined) && fs.readFileSync(confined).subarray(0, 4).toString('hex') === '89504e47');

  const source = await runtime.getPageSource(tabId);
  assert(source.html.includes('Slate Context &amp; Mouse Input Fixture'));

  const pdf = await runtime.printPagePdf(tabId);
  assert.equal(pdf.buffer.subarray(0, 5).toString('utf8'), '%PDF-');

  const mediaRes = await runtime.mediaAction(tabId, 'toggle_mute', videoPos.cx, videoPos.cy);
  assert.equal(mediaRes.ok, true);
  assert.equal(mediaRes.muted, true);

  const openedWin = await runtime.openLinkInNewWindow(`${BASE_URL}/test-site/research`);
  assert(openedWin.tabId && openedWin.url.includes('/test-site/research'));
  await runtime.activateTab(tabId);

  // 9. Verify scrolling + zoom/viewport resize accuracy
  await runtime.wheel({ tabId, deltaX: 0, deltaY: 900 });
  await page.waitForTimeout(120);
  const scrolledLinkPos = await boxOf('#ctx-bottom-link');
  const ctxScrolled = await runtime.inspectContextMenu(tabId, scrolledLinkPos.cx, scrolledLinkPos.cy);
  assert(ctxScrolled.linkHref?.endsWith('/test-site'), `Expected bottom scrolled link, got ${ctxScrolled.linkHref}`);

  await runtime.setViewport(960, 620, 1.5);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(80);
  const resizedLinkPos = await boxOf('#ctx-link');
  const ctxResized = await runtime.inspectContextMenu(tabId, resizedLinkPos.cx, resizedLinkPos.cy);
  assert(ctxResized.linkHref?.includes('/test-site/research'));
  console.log('✓ All edit/save/source/PDF/media/window/scroll/resize actions verified');

  await runtime.shutdown();
}

async function verifyLiveUiContextMenu() {
  console.log('\n--- PART 2: LIVE FRONTEND UI CONTEXT MENU VERIFICATION ---');
  const executablePath = resolveTestChromium();
  assert(executablePath, 'No Chromium executable available for UI verification');

  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox'],
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const uiPage = await context.newPage();

  const consoleErrors: string[] = [];
  uiPage.on('pageerror', (err) => consoleErrors.push(err.message));

  await uiPage.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  const addressBar = uiPage.locator('[data-slate-address-bar="true"]');
  await addressBar.waitFor({ state: 'visible', timeout: 15_000 });
  await addressBar.fill(`${BASE_URL}/test-site/context`);
  await addressBar.press('Enter');

  // Wait for LiveBrowserSurface canvas & server observation of /test-site/context
  const viewportEl = uiPage.locator('[aria-label="Browser viewport"]');
  await viewportEl.waitFor({ state: 'visible', timeout: 15_000 });
  await uiPage.waitForFunction(
    () => (document.querySelector('[data-slate-address-bar="true"]') as HTMLInputElement)?.value.includes('/test-site/context'),
    undefined,
    { timeout: 15_000 },
  );
  await uiPage.waitForTimeout(700);

  // Open AI sidebar & a second Slate tab, then switch back to the fixture tab
  await uiPage.locator('button[title*="AI Assistant"]').first().click();
  await uiPage.waitForTimeout(250);
  await uiPage.locator('button[aria-label="New Tab"]').click();
  await uiPage.waitForTimeout(400);

  // Switch back to the /test-site/context tab in Slate UI
  const contextTabEl = uiPage.locator('div[draggable]:has-text("Slate Context")').first();
  await contextTabEl.waitFor({ state: 'visible', timeout: 8_000 });
  await contextTabEl.click();
  await uiPage.waitForTimeout(500);

  // Test zoom change Ctrl+= and reset Ctrl+0, then trigger ResizeObserver sync so active UI owns the backend viewport
  await uiPage.keyboard.press('Control+Equal');
  await uiPage.waitForTimeout(150);
  await uiPage.keyboard.press('Control+0');
  await uiPage.setViewportSize({ width: 1440, height: 899 });
  await uiPage.waitForTimeout(120);
  await uiPage.setViewportSize({ width: 1440, height: 900 });
  await uiPage.waitForTimeout(300);

  // Wait for server activeTabId and viewport to converge with the live UI container
  const canvasBox = await uiPage.locator('[aria-label="Browser viewport"] canvas').boundingBox();
  assert(canvasBox && canvasBox.width > 400, 'Expected visible viewport canvas');

  let stateRes: any = null;
  for (let i = 0; i < 15; i += 1) {
    stateRes = await fetch(`${BASE_URL}/api/browser/state`).then((r) => r.json());
    if (Math.abs((stateRes.state.viewport?.width || 0) - canvasBox.width) <= 4) break;
    await uiPage.waitForTimeout(150);
  }
  const ctxTab = (stateRes.state.tabs as Array<any>).find((t) => String(t.url).includes('/test-site/context'));
  assert(ctxTab, `Expected a tab on /test-site/context, got ${JSON.stringify(stateRes.state.tabs.map((t: any) => t.url))}`);
  const activeTabId = ctxTab.id as string;
  const srcW = stateRes.state.viewport?.width || canvasBox.width;
  const srcH = stateRes.state.viewport?.height || canvasBox.height;
  const domRes = await fetch(`${BASE_URL}/api/browser/observe?tabId=${encodeURIComponent(activeTabId)}`).then((r) => r.json());
  const linkEl = (domRes.observation.elements as Array<any>).find((e) => e.selector === '#ctx-link');
  assert(linkEl?.bounding, 'Expected #ctx-link bounding box in live DOM observation');

  const scale = Math.min(canvasBox.width / srcW, canvasBox.height / srcH);
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  const drawX = canvasBox.x + (canvasBox.width - drawW) / 2;
  const drawY = canvasBox.y + (canvasBox.height - drawH) / 2;

  const linkClientX = drawX + (linkEl.bounding.x + Math.min(40, linkEl.bounding.width / 2)) * scale;
  const linkClientY = drawY + (linkEl.bounding.y + linkEl.bounding.height / 2) * scale;

  await uiPage.mouse.click(linkClientX, linkClientY, { button: 'right' });
  const menu = uiPage.locator('[data-slate-context-menu="true"]');
  await menu.waitFor({ state: 'visible', timeout: 5_000 });
  const menuText = await menu.innerText();
  assert(menuText.includes('Open link in new tab'), `Expected link action in menu, got: ${menuText}`);
  assert(menuText.includes('Slate AI'), 'Expected Slate AI section in context menu');
  assert(menuText.includes('Send to Slate Evidence'), 'Expected Slate Evidence action');
  assert(menuText.includes('Offline'), 'Expected Offline badge when Slate Evidence is not connected');

  const menuBox = await menu.boundingBox();
  assert(menuBox && menuBox.x >= 0 && menuBox.y >= 0 && menuBox.x + menuBox.width <= 1440 && menuBox.y + menuBox.height <= 900);
  console.log('✓ UI right-click opened Slate Graphite & Amber context menu for link within viewport bounds');

  // Verify Escape closes context menu
  await uiPage.keyboard.press('Escape');
  await menu.waitFor({ state: 'hidden', timeout: 3_000 });
  console.log('✓ Escape dismissed Slate context menu cleanly');

  // Verify Inspect element opens Developer Panel and highlights element
  await uiPage.mouse.click(linkClientX, linkClientY, { button: 'right' });
  await menu.waitFor({ state: 'visible', timeout: 5_000 });
  await menu.getByRole('menuitem', { name: /Inspect element/i }).click();
  await menu.waitFor({ state: 'hidden', timeout: 3_000 });
  const inspectedCard = uiPage.locator('text=Inspected Node');
  await inspectedCard.waitFor({ state: 'visible', timeout: 5_000 });
  console.log('✓ Inspect element opened Developer Panel with Inspected Node details');

  // Verify bottom-right edge right-click clamps menu inside viewport
  await uiPage.mouse.click(canvasBox.x + canvasBox.width - 12, canvasBox.y + canvasBox.height - 12, { button: 'right' });
  await menu.waitFor({ state: 'visible', timeout: 5_000 });
  const edgeMenuBox = await menu.boundingBox();
  assert(
    edgeMenuBox &&
      edgeMenuBox.x + edgeMenuBox.width <= 1440 - 4 &&
      edgeMenuBox.y + edgeMenuBox.height <= 900 - 4,
    `Expected clamped menu box inside viewport, got ${JSON.stringify(edgeMenuBox)}`,
  );
  await uiPage.keyboard.press('Escape');
  await menu.waitFor({ state: 'hidden', timeout: 3_000 });
  console.log('✓ Context menu boundary clamping verified near bottom-right corner');

  // Verify right-click on webpage custom context menu zone suppresses Slate menu in the live UI
  const editableEl = (domRes.observation.elements as Array<any>).find((e) => e.selector === '#ctx-editable');
  if (editableEl?.bounding) {
    const customX = drawX + (editableEl.bounding.x + Math.min(80, editableEl.bounding.width / 2)) * scale;
    const customY = drawY + (editableEl.bounding.y + editableEl.bounding.height + 22) * scale;
    await uiPage.mouse.click(customX, customY, { button: 'right' });
    await uiPage.waitForTimeout(250);
    const isMenuVisibleOnCustomZone = await menu.isVisible().catch(() => false);
    assert.equal(isMenuVisibleOnCustomZone, false, 'Expected Slate context menu to stay hidden when webpage handles custom contextmenu');
    console.log('✓ UI right-click on webpage custom contextmenu zone preserved page menu & suppressed Slate menu');
  }

  // Connect Slate Evidence consumer using local token & verify context menu reflects live connection + sends artifact
  const tokenRes = await fetch(`${BASE_URL}/api/auth/local-token`).then((r) => r.json());
  assert(tokenRes.token, 'Expected local token for Slate Evidence consumer');
  const regRes = await fetch(`${BASE_URL}/api/slate/evidence/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Slate-Local-Token': tokenRes.token,
      'X-Slate-Consumer': 'Slate Evidence',
    },
    body: JSON.stringify({ connected: true }),
  }).then((r) => r.json());
  assert.equal(regRes.connected, true);

  await uiPage.mouse.click(linkClientX, linkClientY, { button: 'right' });
  await menu.waitFor({ state: 'visible', timeout: 5_000 });
  const evidenceItem = menu.getByRole('menuitem', { name: /Send to Slate Evidence/i });
  await assert.doesNotReject(() => evidenceItem.click({ timeout: 3_000 }));
  await menu.waitFor({ state: 'hidden', timeout: 3_000 });
  await uiPage.waitForTimeout(300);

  const evidenceStatusAfter = await fetch(`${BASE_URL}/api/slate/evidence/status`, {
    headers: { 'X-Slate-Local-Token': tokenRes.token },
  }).then((r) => r.json());
  assert(evidenceStatusAfter.sentCount >= 1, `Expected sentCount >= 1 after Send to Slate Evidence, got ${evidenceStatusAfter.sentCount}`);
  console.log('✓ Slate Evidence connection state & Send to Slate Evidence action verified live');

  // Cleanup Evidence registration state back to env default
  await fetch(`${BASE_URL}/api/slate/evidence/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Slate-Local-Token': tokenRes.token,
      'X-Slate-Consumer': 'Slate Evidence',
    },
    body: JSON.stringify({ connected: false }),
  });

  assert.equal(consoleErrors.length, 0, `Unexpected browser pageerrors: ${consoleErrors.join('; ')}`);
  await browser.close();
}

async function main() {
  await verifyRuntimeInputAndContextMenu();
  await verifyLiveUiContextMenu();
  console.log('\n--- ALL MOUSE INPUT & CONTEXT MENU VERIFICATION CHECKS PASSED ---');
  process.exit(0);
}

main().catch((err) => {
  console.error('CONTEXT MENU VERIFICATION FAILED:', err);
  process.exit(1);
});
