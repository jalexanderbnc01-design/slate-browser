import React from 'react';
import { ShieldAlert, AlertOctagon, CheckCircle2, XCircle, ExternalLink, ShieldCheck } from 'lucide-react';
import { PendingSafetyApproval } from '../types';

interface SafetyModalProps {
  pendingApproval: PendingSafetyApproval | null;
  onApprove: (approvalId: string) => void;
  onDeny: (approvalId: string) => void;
}

export const SafetyModal: React.FC<SafetyModalProps> = ({
  pendingApproval,
  onApprove,
  onDeny,
}) => {
  if (!pendingApproval) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border-2 border-rose-500/80 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl animate-in fade-in zoom-in-95">
        {/* Header Alert */}
        <div className="flex items-start space-x-3">
          <div className="w-10 h-10 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0 border border-rose-500/40">
            <AlertOctagon className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <span className="text-[10px] font-bold tracking-widest uppercase text-rose-400 bg-rose-950 px-2 py-0.5 rounded border border-rose-800">
              SAFETY GUARDRAIL APPROVAL REQUIRED
            </span>
            <h3 className="text-base font-bold text-slate-100 mt-1">
              {pendingApproval.title}
            </h3>
          </div>
        </div>

        {/* Action Details */}
        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2 text-xs">
          <p className="text-slate-300 leading-relaxed">
            {pendingApproval.description}
          </p>

          <div className="pt-2 border-t border-slate-800/80 font-mono text-[11px] space-y-1 text-slate-400">
            <div>
              <span className="text-slate-500">Target Action:</span>{' '}
              <span className="text-cyan-300 font-bold">{pendingApproval.action.type.toUpperCase()}</span>
            </div>
            {pendingApproval.action.selector && (
              <div>
                <span className="text-slate-500">Selector:</span>{' '}
                <span className="text-amber-300">{pendingApproval.action.selector}</span>
              </div>
            )}
            {pendingApproval.action.text && (
              <div>
                <span className="text-slate-500">Text Payload:</span>{' '}
                <span className="text-slate-200">{pendingApproval.action.text}</span>
              </div>
            )}
            <div>
              <span className="text-slate-500">Risk Assessment:</span>{' '}
              <span className="text-rose-400 font-bold uppercase">{pendingApproval.riskLevel} IMPACT</span>
            </div>
          </div>
        </div>

        {/* Safety Note */}
        <p className="text-[11px] text-slate-400 italic">
          * As configured in Slate Browser permissions, high-impact tasks (purchases, application submissions, data deletion) strictly require human operator confirmation.
        </p>

        {/* Action Buttons */}
        <div className="flex items-center space-x-3 pt-2">
          <button
            onClick={() => onDeny(pendingApproval.id)}
            className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs py-2.5 rounded-xl border border-slate-700 transition flex items-center justify-center space-x-1"
          >
            <XCircle className="w-4 h-4 text-rose-400" />
            <span>Deny & Cancel</span>
          </button>

          <button
            onClick={() => onApprove(pendingApproval.id)}
            className="flex-1 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs py-2.5 rounded-xl shadow-lg transition flex items-center justify-center space-x-1"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Approve & Execute</span>
          </button>
        </div>
      </div>
    </div>
  );
};
