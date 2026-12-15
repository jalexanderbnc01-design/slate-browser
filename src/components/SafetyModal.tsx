import React from 'react';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import type { PendingSafetyApproval } from '../types';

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
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[4px] flex items-center justify-center p-4">
      <div className="bg-[#222427]/95 backdrop-blur-[18px] border border-white/[0.09] rounded-[14px] max-w-md w-full p-5 space-y-4 shadow-[0_24px_60px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)] text-[#ECEDEF]">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-[9px] bg-[#17191C] border border-white/[0.09] text-[#FF8A24] flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[12px] font-medium text-[#FF8A24]">
              Approval required
            </div>
            <h3 className="text-[14px] font-semibold text-[#ECEDEF] mt-0.5">
              {pendingApproval.title}
            </h3>
          </div>
        </div>

        <div className="bg-[#17191C] border border-white/[0.09] rounded-[9px] p-3.5 space-y-2 text-[12.5px]">
          <p className="text-[#ECEDEF] leading-relaxed">
            {pendingApproval.description}
          </p>

          <div className="pt-2 border-t border-white/[0.09] space-y-1 text-[#96999F]">
            <div>
              <span>Action: </span>
              <span className="text-[#ECEDEF] font-medium">
                {pendingApproval.action.type}
              </span>
            </div>
            {pendingApproval.action.selector && (
              <div className="truncate">
                <span>Target: </span>
                <span className="font-mono text-[#ECEDEF]">
                  {pendingApproval.action.selector}
                </span>
              </div>
            )}
            {pendingApproval.action.text && (
              <div className="truncate">
                <span>Input: </span>
                <span className="text-[#ECEDEF]">
                  {pendingApproval.action.text}
                </span>
              </div>
            )}
            <div>
              <span>Impact level: </span>
              <span className="text-[#FF8A24] capitalize font-medium">
                {pendingApproval.riskLevel}
              </span>
            </div>
          </div>
        </div>

        <p className="text-[12px] text-[#96999F]">
          High-impact browser actions require your confirmation before execution.
        </p>

        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => onDeny(pendingApproval.id)}
            className="flex-1 h-9 rounded-[8px] bg-[#292B2F] hover:bg-[#35383C] border border-white/[0.09] text-[#ECEDEF] font-medium text-[13px] flex items-center justify-center gap-1.5"
          >
            <XCircle className="w-4 h-4 text-[#96999F]" />
            <span>Deny</span>
          </button>

          <button
            type="button"
            onClick={() => onApprove(pendingApproval.id)}
            className="flex-1 h-9 rounded-[8px] bg-[#FF8A24] text-[#111214] font-medium text-[13px] hover:opacity-90 flex items-center justify-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Approve & execute</span>
          </button>
        </div>
      </div>
    </div>
  );
};
