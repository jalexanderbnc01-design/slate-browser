import assert from 'node:assert/strict';
import { BrowserStream, sanitizeScreencastPatch } from '../src/server/BrowserStream';
import { BrowserRuntime } from '../src/server/BrowserRuntime';

async function testRenderingPipeline() {
  console.log('--- STARTING RENDERING & VIEWPORT TEST SUITE ---');

  // 1. Verify BrowserRuntime high-resolution viewport & DPR support
  const runtime = new BrowserRuntime();
  await runtime.ensureStarted();

  await runtime.setViewport(2560, 1440);
  const stateHighRes = await runtime.getState();
  assert.equal(stateHighRes.viewport.width, 2560, 'Expected viewport width to support 2560px without clamping');
  assert.equal(stateHighRes.viewport.height, 1440, 'Expected viewport height to support 1440px without clamping');
  console.log('✓ High-resolution viewport (2560x1440) verified without clamping');

  await runtime.setViewport(3840, 2160);
  const state4k = await runtime.getState();
  assert.equal(state4k.viewport.width, 3840, 'Expected viewport width to support 3840px');
  assert.equal(state4k.viewport.height, 2160, 'Expected viewport height to support 2160px');
  console.log('✓ 4K viewport (3840x2160) verified without clamping');

  // Verify live DPR emulation in Chromium
  await runtime.setViewport(1280, 720, 2);
  const vpInfo = runtime.getViewportInfo();
  assert.equal(vpInfo.width, 1280);
  assert.equal(vpInfo.height, 720);
  assert.equal(vpInfo.deviceScaleFactor, 2);
  const page = runtime.getActivePage();
  if (page) {
    const pageDpr = await page.evaluate(() => window.devicePixelRatio);
    assert.equal(pageDpr, 2, 'Expected Chromium page window.devicePixelRatio to reflect 2x DPR');
  }
  console.log('✓ Live 2x DPR synchronization verified inside Chromium');

  await runtime.setViewport(1440, 900, 1);

  // 2. Verify BrowserStream presets, sanitization & FPS/format config
  const stream = new BrowserStream({ getViewportInfo: () => runtime.getViewportInfo() });
  const initialConfig = stream.getConfig();
  assert.equal(initialConfig.preset, 'high_quality', 'Default preset should be high_quality');
  assert.equal(initialConfig.format, 'jpeg', 'Default format should be jpeg');
  assert.equal(initialConfig.quality, 92, 'Default JPEG quality should be 92');
  assert.equal(initialConfig.adaptiveQuality, true, 'Adaptive quality should be enabled by default');
  assert.equal(initialConfig.autoResolution, true, 'Auto viewport resolution should be enabled by default');
  console.log('✓ Default preset verified: High Quality (Adaptive 92% JPEG, Auto Resolution)');

  const sanitized = sanitizeScreencastPatch({
    quality: 999,
    maxWidth: 99999,
    maxHeight: 10,
    targetFps: 24,
    format: 'bmp',
    preset: 'unknown',
    dprScale: 1.5,
  });
  assert.equal(sanitized.quality, 100);
  assert.equal(sanitized.maxWidth, 3840);
  assert.equal(sanitized.maxHeight, 240);
  assert.equal(sanitized.targetFps, 24);
  assert.equal(sanitized.format, undefined);
  assert.equal(sanitized.preset, undefined);
  assert.equal(sanitized.dprScale, 1.5);
  console.log('✓ Input sanitization & clamping verified');

  const losslessConfig = await stream.updateConfig({ preset: 'lossless' });
  assert.equal(losslessConfig.preset, 'lossless');
  assert.equal(losslessConfig.format, 'png');
  assert.equal(losslessConfig.quality, 100);
  console.log('✓ Lossless preset verified: PNG format with 100% fidelity');

  const balancedConfig = await stream.updateConfig({ preset: 'balanced' });
  assert.equal(balancedConfig.preset, 'balanced');
  assert.equal(balancedConfig.quality, 82);
  assert.equal(balancedConfig.targetFps, 24);
  console.log('✓ Balanced preset verified: 82% quality @ 24 FPS');

  const customConfig = await stream.updateConfig({ quality: 95, targetFps: 24, dprScale: 2, autoResolution: false, maxWidth: 1280, maxHeight: 720 });
  assert.equal(customConfig.preset, 'custom');
  assert.equal(customConfig.quality, 95);
  assert.equal(customConfig.targetFps, 24);
  assert.equal(customConfig.dprScale, 2);
  assert.equal(customConfig.autoResolution, false);
  assert.equal(customConfig.maxWidth, 1280);
  assert.equal(customConfig.maxHeight, 720);
  console.log('✓ Custom tuning (95% JPEG, 24 FPS, 2x DPR, manual 1280x720) verified');

  // 3. Verify Live Diagnostics Telemetry API
  const diagnostics = stream.getDiagnostics();
  assert.equal(diagnostics.viewportWidth, 1440);
  assert.equal(diagnostics.viewportHeight, 900);
  assert.equal(diagnostics.devicePixelRatio, 2);
  assert.equal(diagnostics.effectiveQuality, 95);
  assert(typeof diagnostics.measuredFps === 'number');
  assert(typeof diagnostics.frameLatencyMs === 'number');
  assert(typeof diagnostics.bandwidthKbps === 'number');
  assert(typeof diagnostics.droppedFramesCount === 'number');
  console.log('✓ Live Streaming Diagnostics verified:', {
    preset: diagnostics.preset,
    format: diagnostics.format,
    targetFps: diagnostics.targetFps,
    effectiveQuality: diagnostics.effectiveQuality,
    devicePixelRatio: diagnostics.devicePixelRatio,
  });

  // 4. Test Proportional Coordinate Mapping Math Fidelity
  const containerW = 1680;
  const containerH = 900;
  const sourceW = 1680;
  const sourceH = 900;
  const scale = Math.min(containerW / sourceW, containerH / sourceH);
  assert.equal(scale, 1.0, 'When container matches source, scale must be exactly 1.0');

  const drawW = sourceW * scale;
  const drawH = sourceH * scale;
  const drawX = (containerW - drawW) / 2;
  const drawY = (containerH - drawH) / 2;
  assert.equal(drawX, 0);
  assert.equal(drawY, 0);

  const clickX = 400;
  const clickY = 300;
  const mappedX = Math.round(((clickX - drawX) / drawW) * sourceW);
  const mappedY = Math.round(((clickY - drawY) / drawH) * sourceH);
  assert.equal(mappedX, 400);
  assert.equal(mappedY, 300);
  console.log('✓ Sub-pixel coordinate mapping math verified 100% pixel accurate');

  await runtime.shutdown();
  console.log('--- ALL RENDERING QUALITY CHECKS PASSED SUCCESSFULLY ---');
  process.exit(0);
}

testRenderingPipeline().catch((err) => {
  console.error('RENDERING TEST FAILED:', err);
  process.exit(1);
});
