import React, { useState, useRef, useMemo } from 'react';
import { Task, TaskUrgency } from '../types';
import { organizeTasksWithAI, transcribeAudioNote, analyzeImageForTasks, generateSpeech } from '../services/geminiService';
import { Plus, Sparkles, CheckCircle2, Circle, Clock, Pencil, X, Check, Mic, Square, Loader2, Trash2, ArrowUpDown, Camera, Play, StopCircle } from 'lucide-react';

interface DashboardProps {
  tasks: Task[];
  setTasks: React.Dispatch<React.SetStateAction<Task[]>>;
}

type SortOption = 'URGENCY' | 'NEWEST' | 'OLDEST';

const Dashboard: React.FC<DashboardProps> = ({ tasks, setTasks }) => {
  const [newTaskInput, setNewTaskInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('NEWEST');

  // Voice Input State
  const [isRecording, setIsRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);

  // Image Scan State
  const [scanning, setScanning] = useState(false);

  // Audio Playback State
  const [isPlayingBriefing, setIsPlayingBriefing] = useState(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);

  // Edit State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{
    title: string;
    urgency: TaskUrgency;
    estimatedTime: string;
  }>({
    title: '',
    urgency: TaskUrgency.MEDIUM,
    estimatedTime: ''
  });

  const playSuccessSound = () => {
    try {
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContext) return;
      
      const ctx = new AudioContext();
      const oscillator = ctx.createOscillator();
      const gainNode = ctx.createGain();
      
      oscillator.connect(gainNode);
      gainNode.connect(ctx.destination);
      
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
      oscillator.frequency.exponentialRampToValueAtTime(1046.5, ctx.currentTime + 0.1); // C6
      
      gainNode.gain.setValueAtTime(0.1, ctx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
      
      oscillator.start();
      oscillator.stop(ctx.currentTime + 0.5);
    } catch (e) {
      console.error("Audio error", e);
    }
  };

  const handleAddTask = () => {
    if (!newTaskInput.trim()) return;
    const newTask: Task = {
      id: Date.now().toString(),
      title: newTaskInput,
      urgency: TaskUrgency.MEDIUM, // Default
      completed: false,
      createdAt: Date.now()
    };
    setTasks(prev => [...prev, newTask]);
    setNewTaskInput('');
  };

  const handleDeleteTask = (id: string) => {
    if (confirm("Are you sure you want to delete this task?")) {
        setTasks(prev => prev.filter(t => t.id !== id));
    }
  };

  const handleAIOrganize = async () => {
    setLoading(true);
    const taskTitles = tasks.filter(t => !t.completed).map(t => t.title);
    if (taskTitles.length === 0) {
      setLoading(false);
      return;
    }
    
    const organizedTasks = await organizeTasksWithAI(taskTitles);
    
    const completedTasks = tasks.filter(t => t.completed);
    setTasks([...completedTasks, ...organizedTasks]);
    setLoading(false);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      const audioChunks: Blob[] = [];

      mediaRecorder.ondataavailable = (event) => {
        audioChunks.push(event.data);
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.readAsDataURL(audioBlob);
        reader.onloadend = async () => {
          const base64Audio = (reader.result as string).split(',')[1];
          setTranscribing(true);
          try {
            const transcription = await transcribeAudioNote(base64Audio, 'audio/webm');
            setNewTaskInput(prev => prev ? prev + " " + transcription : transcription);
          } catch (e) {
            console.error("Transcription failed", e);
            alert("Transcription failed.");
          } finally {
            setTranscribing(false);
          }
        };
      };

      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start();
      setIsRecording(true);
    } catch (err) {
      alert("Microphone access denied or not available.");
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setIsRecording(false);
  };

  // --- Image Scanning ---
  const handleImageScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if(!file) return;

    setScanning(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
        const base64Data = (reader.result as string).split(',')[1];
        try {
            const extractedTasks = await analyzeImageForTasks(base64Data, file.type);
            setTasks(prev => [...prev, ...extractedTasks]);
        } catch(err) {
            alert("Failed to extract tasks from image.");
        } finally {
            setScanning(false);
        }
    };
    reader.readAsDataURL(file);
  };

  // --- TTS Daily Briefing ---
  const handleDailyBriefing = async () => {
    if (isPlayingBriefing) {
        audioSourceRef.current?.stop();
        setIsPlayingBriefing(false);
        return;
    }

    // Generate summary text
    const activeTasks = tasks.filter(t => !t.completed).length;
    const highPriority = tasks.filter(t => !t.completed && (t.urgency === TaskUrgency.CRITICAL || t.urgency === TaskUrgency.HIGH)).length;
    const text = `Good day. You have ${activeTasks} pending tasks. ${highPriority} of them are high priority. Let's get productive!`;

    try {
        setLoading(true);
        const base64Audio = await generateSpeech(text);
        
        // Decode and Play
        const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
        const ctx = new AudioContext();
        audioContextRef.current = ctx;

        // Manual PCM Decoding (Gemini returns raw PCM, not WAV)
        const binaryString = atob(base64Audio);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
            bytes[i] = binaryString.charCodeAt(i);
        }

        const dataInt16 = new Int16Array(bytes.buffer);
        const audioBuffer = ctx.createBuffer(1, dataInt16.length, 24000); // 24kHz default
        const channelData = audioBuffer.getChannelData(0);
        for (let i = 0; i < dataInt16.length; i++) {
            channelData[i] = dataInt16[i] / 32768.0;
        }

        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(ctx.destination);
        source.onended = () => setIsPlayingBriefing(false);
        source.start(0);
        audioSourceRef.current = source;
        
        setIsPlayingBriefing(true);
    } catch(err) {
        console.error(err);
        alert("Could not generate briefing.");
    } finally {
        setLoading(false);
    }
  };

  const toggleComplete = (id: string) => {
    setTasks(prev => prev.map(t => {
      if (t.id === id) {
        const isCompleting = !t.completed;
        if (isCompleting) {
          playSuccessSound();
        }
        return { 
          ...t, 
          completed: isCompleting,
          completedAt: isCompleting ? Date.now() : undefined
        };
      }
      return t;
    }));
  };

  const startEditing = (task: Task) => {
    setEditingId(task.id);
    setEditForm({
      title: task.title,
      urgency: task.urgency,
      estimatedTime: task.estimatedTime || ''
    });
  };

  const cancelEditing = () => {
    setEditingId(null);
  };

  const saveEdit = () => {
    if (!editingId || !editForm.title.trim()) return;
    
    setTasks(prev => prev.map(t => 
      t.id === editingId 
        ? { ...t, title: editForm.title, urgency: editForm.urgency, estimatedTime: editForm.estimatedTime } 
        : t
    ));
    setEditingId(null);
  };

  const getUrgencyColor = (u: TaskUrgency) => {
    switch (u) {
      case TaskUrgency.CRITICAL: return 'bg-red-100 text-red-700 border-red-200';
      case TaskUrgency.HIGH: return 'bg-orange-100 text-orange-700 border-orange-200';
      case TaskUrgency.MEDIUM: return 'bg-blue-100 text-blue-700 border-blue-200';
      case TaskUrgency.LOW: return 'bg-green-100 text-green-700 border-green-200';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const sortedTasks = useMemo(() => {
    const urgencyWeight = {
      [TaskUrgency.CRITICAL]: 4,
      [TaskUrgency.HIGH]: 3,
      [TaskUrgency.MEDIUM]: 2,
      [TaskUrgency.LOW]: 1
    };

    return [...tasks].sort((a, b) => {
      // Always put completed tasks at the bottom
      if (a.completed !== b.completed) return a.completed ? 1 : -1;

      if (sortBy === 'URGENCY') {
        const weightA = urgencyWeight[a.urgency];
        const weightB = urgencyWeight[b.urgency];
        if (weightA !== weightB) return weightB - weightA;
      }
      
      if (sortBy === 'NEWEST') {
        return (b.createdAt || 0) - (a.createdAt || 0);
      }
      
      if (sortBy === 'OLDEST') {
        return (a.createdAt || 0) - (b.createdAt || 0);
      }

      return 0;
    });
  }, [tasks, sortBy]);

  return (
    <div className="space-y-6">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Daily Focus</h1>
          <p className="text-slate-500">Organize your day intelligently.</p>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
            {/* Daily Briefing TTS */}
            <button
                onClick={handleDailyBriefing}
                disabled={loading}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition ${
                    isPlayingBriefing 
                        ? 'bg-amber-100 text-amber-700 border border-amber-200' 
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
                title="Daily Briefing (Text-to-Speech)"
            >
                {isPlayingBriefing ? <StopCircle className="w-4 h-4 animate-pulse" /> : <Play className="w-4 h-4" />}
                <span className="hidden sm:inline">Briefing</span>
            </button>

            {/* Scan Image */}
            <label className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition cursor-pointer ${
                scanning ? 'bg-indigo-100 text-indigo-700 border border-indigo-200' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}>
                 {scanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                 <span className="hidden sm:inline">Scan Notes</span>
                 <input type="file" accept="image/*" className="hidden" onChange={handleImageScan} disabled={scanning} />
            </label>

           <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm">
             <ArrowUpDown className="w-4 h-4 text-slate-400" />
             <select 
                value={sortBy} 
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="bg-transparent outline-none text-slate-600 font-medium cursor-pointer"
             >
                <option value="NEWEST">Newest First</option>
                <option value="OLDEST">Oldest First</option>
                <option value="URGENCY">Urgency</option>
             </select>
           </div>
          <button 
            onClick={handleAIOrganize}
            disabled={loading || tasks.length === 0}
            className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-violet-600 to-indigo-600 text-white rounded-lg hover:shadow-lg hover:from-violet-700 hover:to-indigo-700 transition disabled:opacity-50"
          >
            <Sparkles className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Analyzing...' : 'AI Organize'}
          </button>
        </div>
      </header>

      {/* Input Area */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex gap-2 transition-shadow focus-within:shadow-md focus-within:border-blue-300">
        <button
          onClick={isRecording ? stopRecording : startRecording}
          disabled={transcribing}
          className={`p-2 rounded-lg transition shrink-0 ${
            isRecording 
            ? 'bg-red-100 text-red-600 animate-pulse' 
            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
          title={isRecording ? "Stop Recording" : "Record Task"}
        >
          {transcribing ? (
            <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          ) : isRecording ? (
            <Square className="w-5 h-5 fill-current" />
          ) : (
            <Mic className="w-5 h-5" />
          )}
        </button>
        
        <input
          type="text"
          value={newTaskInput}
          onChange={(e) => setNewTaskInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleAddTask()}
          placeholder="Add a new task (e.g., 'Finish Q3 report by 2pm')"
          className="flex-1 bg-transparent outline-none text-slate-700 placeholder-slate-400"
        />
        <button 
          onClick={handleAddTask}
          className="p-2 bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 transition shrink-0 active:scale-95"
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>

      {/* Task List */}
      <div className="grid gap-4">
        {tasks.filter(t => !t.completed).length === 0 && tasks.length > 0 && (
           <div className="p-4 bg-green-50 text-green-700 rounded-lg text-center border border-green-100 animate-in fade-in slide-in-from-top-4 duration-500">
             All tasks completed! Great job.
           </div>
        )}
        
        {tasks.length === 0 && (
          <div className="text-center py-12 text-slate-400">
            <div className="mb-2">No tasks yet.</div>
            <div className="text-sm">Add some tasks and let AI prioritize them for you.</div>
          </div>
        )}

        {sortedTasks.map((task) => (
          <div 
            key={task.id} 
            className={`group bg-white p-4 rounded-xl shadow-sm border border-slate-200 transition-all duration-300 ease-in-out ${
              task.completed 
                ? 'opacity-60 bg-slate-50 border-transparent shadow-none scale-[0.99]' 
                : 'hover:shadow-md hover:border-blue-200 hover:scale-[1.005]'
            }`}
          >
            <div className="flex items-start gap-4">
              <button 
                onClick={() => toggleComplete(task.id)} 
                className="mt-1 rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500/20 active:scale-90 transition-transform duration-200"
                disabled={editingId === task.id}
              >
                <div className={`transition-all duration-300 transform ${
                  task.completed ? 'text-green-500 scale-110 rotate-0' : 'text-slate-300 hover:text-blue-500 hover:scale-110'
                }`}>
                  {task.completed ? (
                    <CheckCircle2 className="w-6 h-6 fill-green-50" />
                  ) : (
                    <Circle className="w-6 h-6" />
                  )}
                </div>
              </button>
              
              <div className="flex-1 transition-opacity duration-300">
                {editingId === task.id ? (
                  /* Edit Mode */
                  <div className="space-y-3 animate-in fade-in duration-200">
                    <input
                      type="text"
                      value={editForm.title}
                      onChange={(e) => setEditForm({...editForm, title: e.target.value})}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-slate-800"
                      autoFocus
                    />
                    <div className="flex flex-wrap gap-2">
                        <select
                          value={editForm.urgency}
                          onChange={(e) => setEditForm({...editForm, urgency: e.target.value as TaskUrgency})}
                          className="px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-700 bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                        >
                          {Object.values(TaskUrgency).map((u) => (
                            <option key={u} value={u}>{u}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={editForm.estimatedTime}
                          onChange={(e) => setEditForm({...editForm, estimatedTime: e.target.value})}
                          placeholder="Est. Time (e.g. 1h)"
                          className="px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-700 focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                    </div>
                  </div>
                ) : (
                  /* View Mode */
                  <>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className={`text-lg font-medium transition-all duration-300 ${
                        task.completed ? 'line-through text-slate-400 decoration-slate-400/50' : 'text-slate-800'
                      }`}>
                        {task.title}
                      </span>
                      {!task.completed && (
                        <span className={`text-xs px-2 py-0.5 rounded-full border font-semibold ${getUrgencyColor(task.urgency)}`}>
                          {task.urgency}
                        </span>
                      )}
                    </div>
                    
                    {!task.completed && (
                      <div className="flex flex-col sm:flex-row sm:items-center gap-3 text-sm text-slate-500 mt-2">
                        {task.estimatedTime && (
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" /> {task.estimatedTime}
                          </span>
                        )}
                        {task.suggestion && (
                          <span className="flex items-start gap-1 text-indigo-600 bg-indigo-50 px-2 py-1 rounded text-xs">
                            <Sparkles className="w-3 h-3 mt-0.5 shrink-0" /> {task.suggestion}
                          </span>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                {editingId === task.id ? (
                  <>
                    <button 
                      onClick={saveEdit} 
                      className="p-1.5 text-green-600 hover:bg-green-50 rounded-lg transition"
                      title="Save"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={cancelEditing} 
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition"
                      title="Cancel"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <>
                    {!task.completed && (
                        <button 
                        onClick={() => startEditing(task)} 
                        className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition transform hover:scale-110"
                        title="Edit"
                        >
                        <Pencil className="w-4 h-4" />
                        </button>
                    )}
                    <button 
                        onClick={() => handleDeleteTask(task.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition transform hover:scale-110"
                        title="Delete"
                    >
                        <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default Dashboard;