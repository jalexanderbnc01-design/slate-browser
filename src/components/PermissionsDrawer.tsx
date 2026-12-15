import React from 'react';
import { ShieldCheck, ShieldAlert, X, Check, Lock, AlertTriangle } from 'lucide-react';
import { AgentPermissions } from '../types';

interface PermissionsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  permissions: AgentPermissions;
  onUpdatePermissions: (newPerms: AgentPermissions) => void;
}

export const PermissionsDrawer: React.FC<PermissionsDrawerProps> = ({
  isOpen,
  onClose,
  permissions,
  onUpdatePermissions,
}) => {
  if (!isOpen) return null;

  const toggle = (key: keyof AgentPermissions) => {
    onUpdatePermissions({
      ...permissions,
      [key]: !permissions[key],
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex justify-end">
      <div className="w-full max-w-md bg-slate-900 border-l border-slate-800 p-6 flex flex-col justify-between h-full shadow-2xl animate-in slide-in-from-right">
        <div className="space-y-5">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div className="flex items-center space-x-2">
              <ShieldAlert className="w-5 h-5 text-amber-400" />
              <h2 className="text-sm font-bold text-slate-100 uppercase tracking-wider">
                Safety & Agent Permissions Matrix
              </h2>
            </div>
            <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-100">
              <X className="w-5 h-5" />
            </button>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            Configure which browser operations Slate Browser Agent can perform automatically, and which operations require manual Human-in-the-Loop operator approval.
          </p>

          {/* Toggles */}
          <div className="space-y-3 font-sans text-xs">
            <div className={`p-3 rounded-xl flex items-center justify-between border ${permissions.useStoredAuthorization ? 'bg-emerald-950/30 border-emerald-500/50' : 'bg-slate-950 border-slate-700'}`}>
              <div className="pr-4">
                <p className={permissions.useStoredAuthorization ? 'font-semibold text-emerald-300' : 'font-semibold text-slate-200'}>
                  <Lock className="inline h-3.5 w-3.5 mr-1.5" />Use Stored Site Authorization
                </p>
                <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                  Allow Slate Browser to send cookies and authorization already saved in its dedicated browser profile. This does not bypass a site's permissions.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={permissions.useStoredAuthorization}
                aria-label="Use stored site authorization"
                onClick={() => toggle('useStoredAuthorization')}
                className={`relative h-7 w-14 shrink-0 rounded-full border transition ${permissions.useStoredAuthorization ? 'border-emerald-400 bg-emerald-500/30' : 'border-slate-600 bg-slate-800'}`}
              >
                <span className={`absolute top-0.5 h-5.5 w-5.5 rounded-full shadow transition-all ${permissions.useStoredAuthorization ? 'left-7 bg-emerald-300' : 'left-0.5 bg-slate-400'}`} />
                <span className="sr-only">{permissions.useStoredAuthorization ? 'On' : 'Off'}</span>
              </button>
            </div>

            <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between">
              <div>
                <p className="font-semibold text-slate-200">✓ Navigate Web URLs</p>
                <p className="text-[11px] text-slate-400">Allow agent to load new domains</p>
              </div>
              <input
                type="checkbox"
                checked={permissions.navigate}
                onChange={() => toggle('navigate')}
                className="w-4 h-4 accent-cyan-500 rounded cursor-pointer"
              />
            </div>

            <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between">
              <div>
                <p className="font-semibold text-slate-200">✓ Perform Web Search</p>
                <p className="text-[11px] text-slate-400">Submit search box queries</p>
              </div>
              <input
                type="checkbox"
                checked={permissions.search}
                onChange={() => toggle('search')}
                className="w-4 h-4 accent-cyan-500 rounded cursor-pointer"
              />
            </div>

            <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between">
              <div>
                <p className="font-semibold text-slate-200">✓ Read Page & DOM Tree</p>
                <p className="text-[11px] text-slate-400">Extract accessibility nodes and text</p>
              </div>
              <input
                type="checkbox"
                checked={permissions.readPages}
                onChange={() => toggle('readPages')}
                className="w-4 h-4 accent-cyan-500 rounded cursor-pointer"
              />
            </div>

            <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between">
              <div>
                <p className="font-semibold text-slate-200">✓ Open & Switch Tabs</p>
                <p className="text-[11px] text-slate-400">Manage multi-tab sessions</p>
              </div>
              <input
                type="checkbox"
                checked={permissions.openTabs}
                onChange={() => toggle('openTabs')}
                className="w-4 h-4 accent-cyan-500 rounded cursor-pointer"
              />
            </div>

            <div className="p-3 bg-slate-950 border border-amber-900/40 rounded-xl flex items-center justify-between">
              <div>
                <p className="font-semibold text-amber-300">△ Fill Form Inputs</p>
                <p className="text-[11px] text-slate-400">Type text into textboxes</p>
              </div>
              <input
                type="checkbox"
                checked={permissions.fillForms}
                onChange={() => toggle('fillForms')}
                className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
              />
            </div>

            <div className="p-3 bg-slate-950 border border-rose-900/50 rounded-xl flex items-center justify-between">
              <div>
                <p className="font-semibold text-rose-300">✕ Submit Applications / High Impact Forms</p>
                <p className="text-[11px] text-slate-400">Requires explicit human modal approval</p>
              </div>
              <input
                type="checkbox"
                checked={permissions.submitApplications}
                onChange={() => toggle('submitApplications')}
                className="w-4 h-4 accent-rose-500 rounded cursor-pointer"
              />
            </div>

            <div className="p-3 bg-slate-950 border border-rose-900/50 rounded-xl flex items-center justify-between">
              <div>
                <p className="font-semibold text-rose-300">✕ Make Purchases / Transactions</p>
                <p className="text-[11px] text-slate-400">Require human operator verification</p>
              </div>
              <input
                type="checkbox"
                checked={permissions.makePurchases}
                onChange={() => toggle('makePurchases')}
                className="w-4 h-4 accent-rose-500 rounded cursor-pointer"
              />
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-800">
          <button
            onClick={onClose}
            className="w-full bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs py-2.5 rounded-xl transition"
          >
            Save & Close Settings
          </button>
        </div>
      </div>
    </div>
  );
};
