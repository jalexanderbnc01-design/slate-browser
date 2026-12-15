import React, { useState } from 'react';
import { FileJson, Sparkles, X, Check, Code, ArrowRight } from 'lucide-react';
import { CustomSchema } from '../types';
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
  initialPrompt = 'Extract every aircraft model, manufacturer, price, range, speed, and source.',
}) => {
  const [promptInput, setPromptInput] = useState(initialPrompt);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedSchema, setGeneratedSchema] = useState<CustomSchema>({
    name: 'Aircraft Specifications Schema',
    entityKey: 'aircraft',
    prompt: initialPrompt,
    fields: ['model', 'manufacturer', 'price', 'range', 'speed', 'source'],
    jsonTemplate: JSON.stringify(
      {
        aircraft: [
          {
            model: '',
            manufacturer: '',
            price: null,
            range: null,
            speed: null,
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
    } catch (err) {
      // Fallback generator
      const words = promptInput.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ');
      const entityKey = words.includes('aircraft') ? 'aircraft' : words.includes('fusion') ? 'reactors' : 'items';
      const sampleFields = words.filter((w) => ['model', 'manufacturer', 'price', 'range', 'speed', 'source', 'budget', 'location', 'type', 'status', 'company'].includes(w));
      const fields = sampleFields.length > 0 ? sampleFields : ['name', 'category', 'details', 'source'];

      const templateObj: Record<string, any> = {};
      templateObj[entityKey] = [
        fields.reduce((acc, f) => ({ ...acc, [f]: f === 'price' || f === 'budget' ? null : '' }), {}),
      ];

      setGeneratedSchema({
        name: `Custom ${entityKey.toUpperCase()} Schema`,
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
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 font-sans">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col space-y-4 p-5 sm:p-6">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center border border-indigo-500/30">
              <FileJson className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100 font-mono">
                Custom Extraction Schema Generator
              </h2>
              <p className="text-xs text-slate-400">
                Type natural language extraction goals to construct dynamic JSON Schemas
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Input Prompt Form */}
        <form onSubmit={handleGenerateSchema} className="space-y-2">
          <label className="text-xs font-semibold uppercase text-slate-400 font-mono block">
            Natural Language Extraction Request:
          </label>
          <div className="flex items-center space-x-2">
            <input
              type="text"
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder="e.g. Extract every aircraft model, manufacturer, price, range, speed, and source."
              className="flex-1 bg-slate-950 border border-slate-800 focus:border-indigo-500/80 rounded-xl p-2.5 text-xs text-slate-100 font-sans focus:outline-none"
            />
            <button
              type="submit"
              disabled={isGenerating}
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-4 py-2.5 rounded-xl text-xs flex items-center space-x-1.5 transition shrink-0"
            >
              {isGenerating ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Generate Schema</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Generated Schema JSON Preview */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-cyan-400 font-bold uppercase flex items-center space-x-1">
              <Code className="w-3.5 h-3.5" />
              <span>Temporary Generated JSON Schema:</span>
            </span>
            <span className="text-slate-500">
              Fields: {generatedSchema.fields.join(', ')}
            </span>
          </div>

          <pre className="bg-slate-950 border border-slate-800/80 p-3.5 rounded-xl font-mono text-xs text-emerald-400 overflow-x-auto max-h-56 leading-relaxed">
            {generatedSchema.jsonTemplate}
          </pre>
        </div>

        {/* Action Controls */}
        <div className="flex items-center justify-end space-x-3 border-t border-slate-800 pt-3">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-200"
          >
            Cancel
          </button>
          <button
            onClick={handleApply}
            className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-5 py-2 rounded-xl text-xs flex items-center space-x-1.5 shadow-lg transition"
          >
            <span>Apply Schema to SLATE AGENT</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
