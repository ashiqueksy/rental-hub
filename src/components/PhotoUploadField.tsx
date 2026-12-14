import { useId, useRef, useState } from 'react';
import { ImagePlus, RotateCcw, Upload } from 'lucide-react';
import { compressImageToDataUrl } from '../utils/imageCompression';

interface PhotoUploadFieldProps {
  label: string;
  hint?: string;
  previewUrl: string | null;
  hasCustomPhoto: boolean;
  removeLabel?: string;
  onChangeDataUrl: (dataUrl: string | null) => void;
}

export function PhotoUploadField({
  label,
  hint,
  previewUrl,
  hasCustomPhoto,
  removeLabel = 'Remove Photo',
  onChangeDataUrl,
}: PhotoUploadFieldProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressing(true);
    setError(null);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      onChangeDataUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process selected photo.');
    } finally {
      setCompressing(false);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="block text-xs font-medium text-slate-700">
          {label}
        </label>
        {hint && <span className="text-[11px] text-slate-500">{hint}</span>}
      </div>

      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center gap-4">
        <div className="w-20 h-16 rounded-lg border border-slate-200 bg-white overflow-hidden flex items-center justify-center shrink-0">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={`${label} preview`}
              className="w-full h-full object-cover"
            />
          ) : (
            <ImagePlus className="w-5 h-5 text-slate-400" />
          )}
        </div>

        <div className="flex-1 min-w-[180px] space-y-2">
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept="image/*"
            onChange={(e) => void handleFileChange(e)}
            className="sr-only"
          />
          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor={inputId}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer transition-colors whitespace-nowrap ${
                compressing ? 'opacity-60 pointer-events-none' : ''
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              {compressing
                ? 'Compressing...'
                : hasCustomPhoto
                  ? 'Change Photo'
                  : 'Upload Photo'}
            </label>

            {hasCustomPhoto && (
              <button
                type="button"
                disabled={compressing}
                onClick={() => {
                  setError(null);
                  onChangeDataUrl(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 bg-white border border-slate-200 hover:border-red-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {removeLabel}
              </button>
            )}
          </div>
          <p className="text-[11px] text-slate-500">
            JPG, PNG or WebP — auto-compressed under 115 KB for instant cloud sync.
          </p>
        </div>
      </div>

      {error && (
        <p className="text-xs font-medium text-red-700">{error}</p>
      )}
    </div>
  );
}
