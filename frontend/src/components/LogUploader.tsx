import React, { useRef, useState } from 'react';
import { FileText, Upload, X } from 'lucide-react';

interface LogUploaderProps {
  rawLog: string;
  onRawLogChange: (val: string) => void;
  selectedFile: File | null;
  onFileSelect: (file: File | null) => void;
}

export function LogUploader({ rawLog, onRawLogChange, selectedFile, onFileSelect }: LogUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  const handleFile = (file: File | null) => {
    setFileError(null);
    if (!file) {
      onFileSelect(null);
      return;
    }
    const name = file.name.toLowerCase();
    if (!name.endsWith('.log') && !name.endsWith('.txt')) {
      setFileError('Only .log and .txt files are allowed.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setFileError('File exceeds 2 MB size limit.');
      return;
    }
    onFileSelect(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onRawLogChange(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0] || null;
    handleFile(file);
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        className={`rounded-xl border border-dashed p-4 text-center cursor-pointer transition-colors ${
          dragOver
            ? 'border-cyan-400 bg-cyan-500/10'
            : 'border-slate-700 bg-slate-900/50 hover:border-cyan-500/50'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".log,.txt"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0] || null)}
        />
        <div className="flex flex-col items-center gap-1.5">
          <Upload className="h-5 w-5 text-cyan-400" />
          <p className="text-xs text-slate-200 font-medium">
            Drop a <span className="font-mono text-cyan-300">.log</span> or{' '}
            <span className="font-mono text-cyan-300">.txt</span> file here, or click to browse
          </p>
          <p className="text-[11px] text-slate-400">
            Max 2 MB • Sensitive tokens & passwords are automatically redacted before AI/memory processing
          </p>
        </div>
      </div>

      {fileError && <p className="text-xs text-rose-400">{fileError}</p>}

      {selectedFile && (
        <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-xs">
          <div className="flex items-center gap-2 text-cyan-200 truncate">
            <FileText className="h-4 w-4 shrink-0" />
            <span className="truncate font-mono">{selectedFile.name}</span>
            <span className="text-slate-400">({(selectedFile.size / 1024).toFixed(1)} KB)</span>
          </div>
          <button
            type="button"
            onClick={() => onFileSelect(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div>
        <label className="block text-xs font-medium text-slate-300 mb-1.5">
          Raw Error Logs
        </label>
        <textarea
          value={rawLog}
          onChange={(e) => onRawLogChange(e.target.value)}
          rows={7}
          placeholder="Paste application stack traces, PostgreSQL/Redis timeouts, HTTP 502 nginx logs, or container exit logs..."
          className="w-full rounded-lg bg-[#070f23] border border-slate-700/80 px-3 py-2.5 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
        />
      </div>
    </div>
  );
}
