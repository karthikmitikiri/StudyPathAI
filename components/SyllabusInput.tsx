import React, { useState, useRef } from 'react';
import { Upload, FileText, ArrowRight, Loader2, BookOpen, Check, AlertTriangle } from 'lucide-react';
import { SyllabusData } from '../types';
import { extractTextFromFile } from './FileProcessor';

interface SyllabusInputProps {
  onSubmit: (syllabus: SyllabusData) => void;
  isLoading: boolean;
}

const SyllabusInput: React.FC<SyllabusInputProps> = ({ onSubmit, isLoading }) => {
  const [subjectName, setSubjectName] = useState('');
  const [syllabusText, setSyllabusText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const processFile = async (file: File) => {
    setIsProcessing(true);
    setError(null);
    try {
      const text = await extractTextFromFile(file);
      if (!text.trim()) {
        throw new Error('No readable text was found in this file.');
      }
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'Untitled Subject';
      setFileName(file.name);
      setSubjectName(baseName);
      setSyllabusText(text);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to read file.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) await processFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) await processFile(file);
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-8">
        <div className="relative">
          <div className="absolute inset-0 bg-blue-100 rounded-full animate-ping opacity-75"></div>
          <div className="relative bg-white p-6 rounded-3xl shadow-2xl border border-blue-50">
             <Loader2 className="w-12 h-12 text-blue-600 animate-spin" />
          </div>
        </div>
        <h2 className="mt-8 text-3xl font-black text-slate-800 tracking-tight">Assembling Your Knowledge</h2>
        <p className="mt-4 text-slate-500 max-w-md mx-auto text-lg leading-relaxed">
          Gemini is analyzing your syllabus to construct the most efficient study trajectory.
        </p>
      </div>
    );
  }

  const resolvedName = subjectName.trim() || fileName?.replace(/\.[^.]+$/, '') || 'Untitled Subject';

  return (
    <div className="max-w-4xl mx-auto space-y-10">
      <div className="text-center">
        <span className="text-xs font-bold text-blue-600 uppercase tracking-widest mb-4 block">Knowledge Ingestion</span>
        <h1 className="text-5xl font-extrabold text-slate-900 tracking-tight">Upload Your <span className="text-blue-600">Syllabus</span></h1>
        <p className="text-lg text-slate-500 mt-4 max-w-2xl mx-auto">PDF, DOCX, or Text. We handle the heavy lifting of reading through the documents.</p>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-8">
        <label className="text-sm font-bold text-slate-700 uppercase tracking-widest mb-4 flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-blue-600" /> Subject Name
        </label>
        <input
          type="text"
          value={subjectName}
          onChange={(e) => setSubjectName(e.target.value)}
          placeholder="e.g. Data Structures & Algorithms"
          className="w-full bg-slate-50 border-none rounded-2xl p-4 text-sm font-bold text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsDragging(false); }}
          onDrop={handleDrop}
          className={`bg-white border-2 border-dashed rounded-3xl p-10 text-center transition-all cursor-pointer group flex flex-col items-center justify-center ${
            isDragging
              ? 'border-blue-500 bg-blue-50 drag-over'
              : 'border-slate-200 hover:border-blue-400 hover:bg-blue-50'
          }`}
        >
          <input type="file" ref={fileInputRef} className="hidden" accept=".pdf,.docx,.txt" onChange={handleFileChange} />
          {isProcessing ? (
            <Loader2 className="w-12 h-12 text-blue-600 animate-spin mb-4" />
          ) : (
            <div className="w-20 h-20 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform shadow-lg shadow-blue-100">
              <Upload className="w-10 h-10" />
            </div>
          )}
          <h3 className="text-xl font-bold text-slate-800">{isDragging ? 'Drop to upload' : 'Drop your file here'}</h3>
          <p className="text-slate-400 mt-2">Supports PDF, DOCX, TXT</p>
          {fileName && (
            <div className="mt-6 flex items-center gap-2 bg-green-50 text-green-700 px-4 py-2 rounded-xl font-bold border border-green-100 animate-in zoom-in-95 duration-300 max-w-full">
              <Check className="w-5 h-5 shrink-0" /> <span className="truncate">{fileName}</span>
            </div>
          )}
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-8 flex flex-col">
          <label className="text-sm font-bold text-slate-700 uppercase tracking-widest mb-4 flex items-center gap-2">
            <FileText className="w-4 h-4 text-blue-600" /> Manual Input / Preview
          </label>
          <textarea
            className="flex-1 w-full bg-slate-50 border-none rounded-2xl p-4 text-sm text-slate-600 leading-relaxed focus:ring-2 focus:ring-blue-500 outline-none resize-none min-h-[200px]"
            placeholder="Or paste the content directly..."
            value={syllabusText}
            onChange={(e) => setSyllabusText(e.target.value)}
          />
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-3 bg-rose-50 border border-rose-100 text-rose-700 px-6 py-4 rounded-2xl text-sm font-bold">
          <AlertTriangle className="w-5 h-5 shrink-0" /> {error}
        </div>
      )}

      <div className="flex justify-center">
        <button
          onClick={() => onSubmit({
            content: syllabusText,
            fileName: fileName || `${resolvedName}.txt`,
            subjectName: resolvedName,
          })}
          disabled={!syllabusText.trim() || isProcessing}
          className="flex items-center gap-3 bg-slate-900 text-white px-12 py-5 rounded-2xl font-black text-xl shadow-2xl hover:bg-blue-600 hover:-translate-y-1 transition-all disabled:opacity-20"
        >
          Confirm Syllabus <ArrowRight className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
};

export default SyllabusInput;
