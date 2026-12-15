import React, { useState } from 'react';
import { FileJson, Sparkles, X, ArrowRight } from 'lucide-react';
import type { CustomSchema } from '../types';
import { getOsirisApiBase } from '../services/browserSession';

interface CustomSchemaModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplySchema: (schema: CustomSchema) => void;
  initialPrompt?: string;
}

export const CustomSchemaModal: React.FC<CustomSchemaModalProps> = ({
  isOpen,
  onClose,
  onApplySchema,
  initialPrompt = 'Extract every model, manufacturer, price, specifications, and source URL.',
}) => {
  const [promptInput, setPromptInput] = useState(initialPrompt);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedSchema, setGeneratedSchema] = useState<CustomSchema>({
    name: 'Structured Extraction Schema',
    entityKey: 'items',
    prompt: initialPrompt,
    fields: ['name', 'category', 'details', 'source'],
    jsonTemplate: JSON.stringify(
      {
        items: [
          {
            name: '',
            category: '',
            details: '',
            source: '',
          },
        ],
      },
      null,
      2
    ),
  });

  if (!isOpen) return null;

  const handleGenerateSchema = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!promptInput.trim()) return;

    setIsGenerating(true);
    try {
      const res = await fetch(`${getOsirisApiBase()}/api/schema/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ promptText: promptInput.trim() }),
      });
      const data = await res.json();
      if (data && data.fields) {
        setGeneratedSchema({
          name: data.name || 'Custom Extractor Schema',
          entityKey: data.entityKey || 'entities',
          prompt: promptInput.trim(),
          fields: data.fields || [],
          jsonTemplate: data.jsonTemplate || JSON.stringify(data, null, 2),
        });
      }
    } catch {
      const words = promptInput
        .toLowerCase()
        .replace(/[^a-z0-9 ]/g, '')
        .split(' ');
      const entityKey = words.includes('aircraft')
        ? 'aircraft'
        : words.includes('fusion')
        ? 'reactors'
        : 'items';
      const sampleFields = words.filter((w) =>
        [
          'model',
          'manufacturer',
          'price',
          'range',
          'speed',
          'source',
          'budget',
          'location',
          'type',
          'status',
          'company',
        ].includes(w)
      );
      const fields =
        sampleFields.length > 0
          ? sampleFields
          : ['name', 'category', 'details', 'source'];

      const templateObj: Record<string, any> = {};
      templateObj[entityKey] = [
        fields.reduce(
          (acc, f) => ({
            ...acc,
            [f]: f === 'price' || f === 'budget' ? null : '',
          }),
          {}
        ),
      ];

      setGeneratedSchema({
        name: `Custom ${entityKey} schema`,
        entityKey,
        prompt: promptInput.trim(),
        fields,
        jsonTemplate: JSON.stringify(templateObj, null, 2),
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleApply = () => {
    onApplySchema(generatedSchema);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-[4px] z-50 flex items-center justify-center p-4">
      <div className="bg-[#222427]/95 backdrop-blur-[18px] border border-white/[0.09] rounded-[14px] w-full max-w-2xl overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)] flex flex-col space-y-4 p-5 text-[#ECEDEF]">
        <div className="flex items-center justify-between border-b border-white/[0.09] pb-3">
          <div className="flex items-center gap-2.5">
            <FileJson className="w-4 h-4 text-[#FF8A24]" />
            <div>
              <h2 className="text-[14px] font-semibold">
                Data Extraction Schema
              </h2>
              <p className="text-[12px] text-[#96999F]">
                Describe the fields you want to extract into a structured dataset
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close schema modal"
            className="p-1 rounded-[6px] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleGenerateSchema} className="space-y-2">
          <label className="text-[12px] font-medium text-[#96999F] block">
            Extraction instructions
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder="e.g. Extract product name, price, rating, and link"
              className="flex-1 h-9 bg-[#292B2F] border border-white/[0.09] focus:border-[#FF8A24] focus:shadow-[0_0_0_2px_rgba(255,138,36,0.12)] rounded-[8px] px-3 text-[13px] text-[#ECEDEF] placeholder:text-[#96999F] focus:outline-none transition-all"
            />
            <button
              type="submit"
              disabled={isGenerating}
              className="h-9 bg-[#FF8A24] text-[#111214] font-medium px-3.5 rounded-[8px] text-[13px] flex items-center gap-1.5 hover:opacity-90 shrink-0 disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isGenerating ? 'Generating...' : 'Generate'}</span>
            </button>
          </div>
        </form>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[12px] text-[#96999F]">
            <span>Schema preview</span>
            <span className="font-mono text-[11.5px]">Fields: {generatedSchema.fields.join(', ')}</span>
          </div>
          <pre className="bg-[#17191C] border border-white/[0.09] p-3.5 rounded-[9px] font-mono text-[12.5px] text-[#ECEDEF] overflow-x-auto max-h-56 leading-relaxed slate-scrollbar">
            {generatedSchema.jsonTemplate}
          </pre>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-white/[0.09] pt-3">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 rounded-[8px] text-[13px] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="h-9 bg-[#FF8A24] text-[#111214] font-medium px-4 rounded-[8px] text-[13px] flex items-center gap-1.5 hover:opacity-90"
          >
            <span>Apply schema</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
