import React from 'react';
import { Shield, X, Lock, SlidersHorizontal } from 'lucide-react';
import type { AgentPermissions } from '../types';
import type { BrowserDiagnostics, RenderingDiagnostics, RenderingPreset, RenderingSettings } from '../services/browserSession';

interface PermissionsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  permissions: AgentPermissions;
  onUpdatePermissions: (newPerms: AgentPermissions) => void;
  diagnostics?: BrowserDiagnostics;
  renderingSettings?: RenderingSettings | null;
  renderingDiagnostics?: RenderingDiagnostics | null;
  onUpdateRenderingSettings?: (newSettings: Partial<RenderingSettings>) => void;
}

export const PermissionsDrawer: React.FC<PermissionsDrawerProps> = ({
  isOpen,
  onClose,
  permissions,
  onUpdatePermissions,
  diagnostics,
  renderingSettings,
  renderingDiagnostics,
  onUpdateRenderingSettings,
}) => {
  if (!isOpen) return null;

  const toggle = (key: keyof AgentPermissions) => {
    onUpdatePermissions({
      ...permissions,
      [key]: !permissions[key],
    });
  };

  const currentPreset: RenderingPreset = renderingSettings?.preset || 'high_quality';
  const currentFormat = renderingSettings?.format || 'jpeg';
  const currentQuality = renderingSettings?.quality ?? 92;
  const currentTargetFps: number = renderingSettings?.targetFps ?? renderingDiagnostics?.targetFps ?? 30;
  const currentAutoRes = renderingSettings?.autoResolution ?? true;
  const currentMaxWidth = renderingSettings?.maxWidth ?? 1440;
  const currentMaxHeight = renderingSettings?.maxHeight ?? 900;
  const currentDprScale = renderingSettings?.dprScale ?? 0;
  const currentAdaptive = renderingSettings?.adaptiveQuality ?? true;
  const currentThrottleInactive = renderingSettings?.throttleInactive ?? true;

  const handleSelectPreset = (preset: RenderingPreset) => {
    onUpdateRenderingSettings?.({ preset });
  };

  const rows: Array<{
    key: keyof AgentPermissions;
    title: string;
    desc: string;
    highImpact?: boolean;
  }> = [
    {
      key: 'navigate',
      title: 'Navigate to URLs',
      desc: 'Allow the AI assistant to open new pages and follow links',
    },
    {
      key: 'search',
      title: 'Perform web searches',
      desc: 'Allow submitting search queries on your behalf',
    },
    {
      key: 'readPages',
      title: 'Read page content',
      desc: 'Allow inspecting page text, links, and accessibility structure',
    },
    {
      key: 'openTabs',
      title: 'Open and switch tabs',
      desc: 'Allow creating and switching browser tabs during tasks',
    },
    {
      key: 'fillForms',
      title: 'Fill form inputs',
      desc: 'Allow typing text into search boxes and form fields',
    },
    {
      key: 'submitApplications',
      title: 'Submit high-impact forms',
      desc: 'Requires explicit approval unless enabled here',
      highImpact: true,
    },
    {
      key: 'makePurchases',
      title: 'Complete purchases or transactions',
      desc: 'Always confirm payment or checkout actions',
      highImpact: true,
    },
    {
      key: 'deleteData',
      title: 'Delete external data',
      desc: 'Require explicit approval before deleting remote records',
      highImpact: true,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[4px] flex justify-end">
      <div className="w-full max-w-md bg-[#222427]/95 backdrop-blur-[18px] border-l border-white/[0.09] p-5 flex flex-col justify-between h-full shadow-2xl text-[#ECEDEF]">
        <div className="space-y-4 overflow-y-auto pr-1 slate-scrollbar">
          <div className="flex items-center justify-between border-b border-white/[0.09] pb-3.5">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#FF8A24]" />
              <h2 className="text-[14px] font-semibold">
                Settings & AI Permissions
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="p-1 rounded-[6px] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-[12.5px] text-[#96999F] leading-relaxed">
            Control Chromium rendering fidelity, real-time screencast presets, and autonomous AI permissions.
          </p>

          <div className="space-y-3">
            {/* Rendering & Display Quality Section */}
            <div className="p-3.5 rounded-[10px] bg-[#17191C] border border-white/[0.09] space-y-3">
              <div className="text-[13px] font-semibold text-[#FF8A24] flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Rendering & Display Quality
                </span>
                <span className="text-[11px] font-mono text-[#96999F] uppercase">
                  {currentPreset.replace('_', ' ')} · {currentFormat.toUpperCase()} {currentFormat === 'png' ? 'Lossless' : `${currentQuality}%`}
                </span>
              </div>

              {/* Presets Segmented Buttons */}
              <div className="space-y-1.5">
                <div className="text-[11px] text-[#96999F] font-medium">Rendering Presets:</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'high_quality', label: 'High Quality', desc: 'Adaptive 92% JPEG · 30 FPS' },
                      { id: 'lossless', label: 'Lossless', desc: 'PNG · Zero Compression' },
                      { id: 'balanced', label: 'Balanced', desc: '82% JPEG · 24 FPS' },
                      { id: 'performance', label: 'Performance', desc: '70% JPEG · 15 FPS · 1× DPR' },
                    ] as const
                  ).map((preset) => {
                    const active = currentPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset.id)}
                        className={`p-2 rounded-[7px] text-left border transition-all ${
                          active
                            ? 'bg-[#FF8A24]/10 border-[#FF8A24] text-[#ECEDEF]'
                            : 'bg-[#222427]/60 border-white/[0.06] text-[#96999F] hover:border-white/[0.15] hover:text-[#ECEDEF]'
                        }`}
                      >
                        <div className="text-[11.5px] font-medium flex items-center justify-between">
                          <span>{preset.label}</span>
                          {active && <span className="w-1.5 h-1.5 rounded-full bg-[#FF8A24]" />}
                        </div>
                        <div className="text-[10px] text-[#96999F] mt-0.5">{preset.desc}</div>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectPreset('custom')}
                  className={`w-full px-2.5 py-1.5 rounded-[7px] text-left border text-[11px] flex items-center justify-between transition-all ${
                    currentPreset === 'custom'
                      ? 'bg-[#FF8A24]/10 border-[#FF8A24] text-[#ECEDEF]'
                      : 'bg-[#222427]/40 border-white/[0.06] text-[#96999F] hover:border-white/[0.15]'
                  }`}
                >
                  <span>Custom Manual Tuning</span>
                  <span className="font-mono text-[10px] uppercase">{currentPreset === 'custom' ? 'Active' : 'Select'}</span>
                </button>
              </div>

              {/* Frame Format Selector */}
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="text-[#96999F]">Frame Format:</span>
                <div className="flex items-center gap-1">
                  {(['jpeg', 'png'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => onUpdateRenderingSettings?.({ format: fmt, preset: 'custom' })}
                      className={`px-2.5 py-0.5 text-[11px] rounded font-mono uppercase ${
                        currentFormat === fmt
                          ? 'bg-[#FF8A24] text-[#111214] font-semibold'
                          : 'bg-[#222427] text-[#96999F] hover:text-[#ECEDEF]'
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>

              {/* JPEG Quality Slider */}
              {currentFormat === 'jpeg' && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11.5px]">
                    <span className="text-[#96999F]">JPEG Compression Quality:</span>
                    <span className="font-mono text-[#ECEDEF]">
                      {currentQuality}%
                      {renderingDiagnostics?.effectiveQuality !== undefined &&
                        renderingDiagnostics.effectiveQuality !== currentQuality && (
                          <span className="text-[#FF8A24]"> (Adaptive: {renderingDiagnostics.effectiveQuality}%)</span>
                        )}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={100}
                    step={1}
                    value={currentQuality}
                    aria-label="JPEG Compression Quality"
                    onChange={(e) => onUpdateRenderingSettings?.({ quality: Number(e.target.value), preset: 'custom' })}
                    className="w-full accent-[#FF8A24] cursor-pointer h-1.5 bg-[#35383C] rounded-lg"
                  />
                </div>
              )}

              {/* Target Frame Rate */}
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="text-[#96999F]">Target Frame Rate:</span>
                <div className="flex items-center gap-1">
                  {[15, 24, 30].map((fps) => {
                    const active = currentTargetFps === fps;
                    return (
                      <button
                        key={fps}
                        type="button"
                        onClick={() => onUpdateRenderingSettings?.({ targetFps: fps, everyNthFrame: fps <= 15 ? 2 : 1, preset: 'custom' })}
                        className={`px-2 py-0.5 text-[11px] rounded font-mono ${
                          active ? 'bg-[#FF8A24] text-[#111214] font-semibold' : 'bg-[#222427] text-[#96999F] hover:text-[#ECEDEF]'
                        }`}
                      >
                        {fps} FPS
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Device Pixel Ratio (DPR) */}
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="text-[#96999F]">Device Pixel Ratio:</span>
                <div className="flex items-center gap-1">
                  {[
                    { value: 0, label: 'Auto' },
                    { value: 1, label: '1×' },
                    { value: 1.5, label: '1.5×' },
                    { value: 2, label: '2×' },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => onUpdateRenderingSettings?.({ dprScale: opt.value, preset: 'custom' })}
                      className={`px-2 py-0.5 text-[11px] rounded font-mono ${
                        currentDprScale === opt.value
                          ? 'bg-[#FF8A24] text-[#111214] font-semibold'
                          : 'bg-[#222427] text-[#96999F] hover:text-[#ECEDEF]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Viewport Resolution Mode (Automatic vs Manual) */}
              <div className="space-y-2 pt-1 border-t border-white/[0.06]">
                <label className="flex items-center justify-between text-[11.5px] cursor-pointer">
                  <span className="text-[#96999F]">Automatic viewport resolution</span>
                  <input
                    type="checkbox"
                    checked={currentAutoRes}
                    onChange={(e) => onUpdateRenderingSettings?.({ autoResolution: e.target.checked, preset: 'custom' })}
                    aria-label="Automatic viewport resolution"
                    className="w-3.5 h-3.5 accent-[#FF8A24] cursor-pointer"
                  />
                </label>

                {!currentAutoRes && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[11px] text-[#96999F] space-y-1">
                      <span>Width (px)</span>
                      <input
                        type="number"
                        min={320}
                        max={3840}
                        step={10}
                        value={currentMaxWidth}
                        onChange={(e) => onUpdateRenderingSettings?.({ maxWidth: Number(e.target.value), autoResolution: false, preset: 'custom' })}
                        className="w-full h-7 px-2 rounded bg-[#222427] border border-white/[0.09] font-mono text-[#ECEDEF] text-[11.5px]"
                      />
                    </label>
                    <label className="text-[11px] text-[#96999F] space-y-1">
                      <span>Height (px)</span>
                      <input
                        type="number"
                        min={240}
                        max={2160}
                        step={10}
                        value={currentMaxHeight}
                        onChange={(e) => onUpdateRenderingSettings?.({ maxHeight: Number(e.target.value), autoResolution: false, preset: 'custom' })}
                        className="w-full h-7 px-2 rounded bg-[#222427] border border-white/[0.09] font-mono text-[#ECEDEF] text-[11.5px]"
                      />
                    </label>
                  </div>
                )}

                <label className="flex items-center justify-between text-[11.5px] cursor-pointer">
                  <span className="text-[#96999F]">Adaptive streaming quality</span>
                  <input
                    type="checkbox"
                    checked={currentAdaptive}
                    onChange={(e) => onUpdateRenderingSettings?.({ adaptiveQuality: e.target.checked, preset: 'custom' })}
                    aria-label="Adaptive streaming quality"
                    className="w-3.5 h-3.5 accent-[#FF8A24] cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between text-[11.5px] cursor-pointer">
                  <span className="text-[#96999F]">Throttle inactive tab stream</span>
                  <input
                    type="checkbox"
                    checked={currentThrottleInactive}
                    onChange={(e) => onUpdateRenderingSettings?.({ throttleInactive: e.target.checked, preset: 'custom' })}
                    aria-label="Throttle inactive tab stream"
                    className="w-3.5 h-3.5 accent-[#FF8A24] cursor-pointer"
                  />
                </label>
              </div>

              {/* Live Rendering Telemetry Summary */}
              {renderingDiagnostics && (
                <div className="pt-2 border-t border-white/[0.06] text-[11px] font-mono grid grid-cols-2 gap-x-3 gap-y-1 text-[#96999F]">
                  <div className="flex justify-between">
                    <span>Viewport:</span>
                    <span className="text-[#ECEDEF]">{renderingDiagnostics.viewportWidth}×{renderingDiagnostics.viewportHeight}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Captured:</span>
                    <span className="text-[#ECEDEF]">{renderingDiagnostics.frameWidth}×{renderingDiagnostics.frameHeight}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Displayed:</span>
                    <span className="text-[#ECEDEF]">{renderingDiagnostics.displayWidth}×{renderingDiagnostics.displayHeight}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>DPR / Scale:</span>
                    <span className="text-[#ECEDEF]">{renderingDiagnostics.devicePixelRatio}× · {renderingDiagnostics.scalingRatio}×</span>
                  </div>
                  <div className="flex justify-between">
                    <span>FPS (Meas/Tgt):</span>
                    <span className="text-[#ECEDEF]">{renderingDiagnostics.measuredFps}/{renderingDiagnostics.targetFps}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Latency:</span>
                    <span className="text-[#ECEDEF]">{renderingDiagnostics.frameLatencyMs} ms</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Avg Frame:</span>
                    <span className="text-[#ECEDEF]">{Math.max(1, Math.round(renderingDiagnostics.avgFrameSizeBytes / 1024))} KB</span>
                  </div>
                  <div className="flex justify-between">
                    <span>BW / Dropped:</span>
                    <span className="text-[#ECEDEF]">{renderingDiagnostics.bandwidthKbps} KB/s · {renderingDiagnostics.droppedFramesCount}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Chromium Engine & Profile Isolation Panel */}
            <div className="p-3.5 rounded-[10px] bg-[#17191C] border border-white/[0.09] space-y-2">
              <div className="text-[13px] font-semibold text-[#FF8A24] flex items-center gap-1.5">
                <span>Browser Engine & Profile Isolation (Chromium)</span>
              </div>
              <div className="text-[12px] text-[#96999F] space-y-1">
                <div className="flex justify-between gap-2">
                  <span>Engine:</span>
                  <span className="font-mono text-[#ECEDEF] truncate">
                    {diagnostics?.engine || 'Playwright Core Chromium'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Profile Name:</span>
                  <span className="font-mono text-[#ECEDEF] truncate">
                    {diagnostics?.profileName || 'slate-default'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Isolation Status:</span>
                  <span className="font-mono text-[#ECEDEF] truncate">
                    {diagnostics?.isolationStatus || 'Persistent Isolated Context'}
                  </span>
                </div>
                {diagnostics?.profilePath && (
                  <div className="flex justify-between gap-2">
                    <span>Profile Path:</span>
                    <span className="font-mono text-[#ECEDEF] truncate max-w-[210px]" title={diagnostics.profilePath}>
                      {diagnostics.profilePath}
                    </span>
                  </div>
                )}
                {typeof diagnostics?.processId === 'number' && (
                  <div className="flex justify-between gap-2">
                    <span>Process ID:</span>
                    <span className="font-mono text-[#ECEDEF] tabular-nums">
                      {diagnostics.processId}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Stored Site Authorization */}
            <div className="p-3 rounded-[9px] bg-[#17191C] border border-white/[0.09] flex items-center justify-between gap-3">
              <div>
                <div className="text-[13px] font-medium flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#96999F]" />
                  <span>Use stored site authorization</span>
                </div>
                <p className="text-[12px] text-[#96999F] mt-0.5 leading-snug">
                  Allow sending cookies saved in the dedicated Slate browser profile.
                </p>
              </div>
              <input
                type="checkbox"
                checked={permissions.useStoredAuthorization}
                onChange={() => toggle('useStoredAuthorization')}
                aria-label="Use stored site authorization"
                className="w-4 h-4 accent-[#FF8A24] cursor-pointer shrink-0"
              />
            </div>

            {rows.map((row) => (
              <label
                key={row.key}
                className="p-3 rounded-[9px] bg-[#17191C] border border-white/[0.09] flex items-center justify-between gap-3 cursor-pointer hover:bg-[#35383C]/30 transition-colors"
              >
                <div>
                  <div className="text-[13px] font-medium text-[#ECEDEF]">
                    {row.title}
                  </div>
                  <div className="text-[12px] text-[#96999F]">{row.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={permissions[row.key]}
                  onChange={() => toggle(row.key)}
                  className="w-4 h-4 accent-[#FF8A24] cursor-pointer shrink-0"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-white/[0.09]">
          <button
            type="button"
            onClick={onClose}
            className="w-full h-9 rounded-[8px] bg-[#FF8A24] text-[#111214] font-medium text-[13px] hover:opacity-90"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
