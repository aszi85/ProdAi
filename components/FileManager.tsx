import React, { useState } from 'react';
import { FileDocument } from '../types';
import { analyzeAndCategorizeFile, analyzeVideoContent } from '../services/geminiService';
import { FileText, Upload, FolderOpen, Video, FileVideo } from 'lucide-react';

const FileManager: React.FC = () => {
  const [files, setFiles] = useState<FileDocument[]>([]);
  const [processing, setProcessing] = useState(false);

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setProcessing(true);
    const isVideo = file.type.startsWith('video/');
    
    const reader = new FileReader();
    
    if (isVideo) {
        // Handle Video
        reader.onloadend = async () => {
             const base64Data = (reader.result as string).split(',')[1];
             try {
                 const analysis = await analyzeVideoContent(base64Data, file.type, file.name);
                 const newDoc: FileDocument = {
                    id: Date.now().toString(),
                    name: file.name,
                    category: analysis.category || "Video",
                    summary: analysis.summary || "Video content analyzed.",
                    content: "Video File",
                    uploadedAt: Date.now()
                  };
                  setFiles(prev => [...prev, newDoc]);
             } catch (err) {
                 alert("Failed to analyze video. It might be too large for this demo.");
             } finally {
                 setProcessing(false);
             }
        };
        reader.readAsDataURL(file);
    } else {
        // Handle Text
        reader.onload = async (e) => {
          const text = e.target?.result as string;
          try {
            // AI Analysis
            const analysis = await analyzeAndCategorizeFile(file.name, text);
            
            const newDoc: FileDocument = {
              id: Date.now().toString(),
              name: file.name,
              category: analysis.category || "Uncategorized",
              summary: analysis.summary || "No summary available.",
              content: text.substring(0, 100), // Store snippet
              uploadedAt: Date.now()
            };
    
            setFiles(prev => [...prev, newDoc]);
          } catch (err) {
            alert("Failed to analyze file. Check API Key.");
          } finally {
            setProcessing(false);
          }
        };
        reader.readAsText(file);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-slate-800">Smart File Organizer</h1>
        
        <label className="cursor-pointer bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 shadow-sm transition">
          {processing ? (
             <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
             <Upload className="w-5 h-5" />
          )}
          <span>Upload File (Text/Video)</span>
          <input type="file" className="hidden" accept=".txt,.md,.csv,.json,.js,.py,.mp4,.mov" onChange={handleFileUpload} disabled={processing} />
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {files.length === 0 && (
          <div className="col-span-full text-center py-20 border-2 border-dashed border-slate-300 rounded-xl">
            <FolderOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-500">Upload text or video files to automatically categorize them.</p>
          </div>
        )}

        {files.map((file) => (
          <div key={file.id} className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 hover:shadow-md transition">
            <div className="flex items-start justify-between mb-3">
              <div className={`p-2 rounded-lg ${file.category.toLowerCase().includes('video') ? 'bg-purple-100 text-purple-600' : 'bg-orange-100 text-orange-600'}`}>
                {file.category.toLowerCase().includes('video') ? <FileVideo className="w-6 h-6" /> : <FileText className="w-6 h-6" />}
              </div>
              <span className="text-xs font-bold px-2 py-1 bg-slate-100 text-slate-600 rounded uppercase tracking-wider">
                {file.category}
              </span>
            </div>
            <h3 className="font-semibold text-slate-800 truncate mb-1" title={file.name}>{file.name}</h3>
            <p className="text-sm text-slate-500 line-clamp-3 leading-relaxed">
              {file.summary}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};

export default FileManager;