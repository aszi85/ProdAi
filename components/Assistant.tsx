import React, { useState, useEffect, useRef } from 'react';
import { getAssistantResponse, transcribeAudioNote } from '../services/geminiService';
import { ChatMessage } from '../types';
import { Send, User, Bot, Mic, Square, BrainCircuit, Globe, Radio } from 'lucide-react';
import { GoogleGenAI, Modality, LiveServerMessage } from "@google/genai";
import Markdown from 'react-markdown';

const Assistant: React.FC = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: '1', role: 'model', text: 'Hello! 👋 I am your productivity assistant.\n\nI can help you:\n* 📋 Organize tasks\n* ⏱️ Manage time\n* 💡 Boost motivation\n\nHow can I help today?', timestamp: Date.now() }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  
  // AI Feature Toggles
  const [useThinking, setUseThinking] = useState(false);
  const [useSearch, setUseSearch] = useState(false);
  const [isLiveMode, setIsLiveMode] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  
  // Live API Refs
  const liveSessionRef = useRef<Promise<any> | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Clean up Live Session on unmount
  useEffect(() => {
    return () => {
      if(liveSessionRef.current) {
        liveSessionRef.current.then(session => session.close()).catch(() => {});
      }
      if(audioContextRef.current) {
        audioContextRef.current.close();
      }
      if(inputAudioContextRef.current) {
        inputAudioContextRef.current.close();
      }
    };
  }, []);

  const handleSend = async () => {
    if (!input.trim() || loading) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      text: input,
      timestamp: Date.now()
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const history = messages.map(m => ({
        role: m.role,
        parts: [{ text: m.text }]
      }));

      const responseText = await getAssistantResponse(history, userMsg.text, {
        useThinking,
        useSearch
      });
      
      const aiMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: responseText || "I'm thinking...",
        timestamp: Date.now()
      };
      setMessages(prev => [...prev, aiMsg]);
    } catch (error) {
      console.error(error);
      setMessages(prev => [...prev, { id: Date.now().toString(), role: 'model', text: 'Sorry, I encountered an error. Please check your API key.', timestamp: Date.now() }]);
    } finally {
      setLoading(false);
    }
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
          setLoading(true);
          try {
            const transcription = await transcribeAudioNote(base64Audio, 'audio/webm');
            setInput(prev => prev + " " + transcription);
          } catch (e) {
            console.error("Transcription failed", e);
            alert("Transcription failed.");
          } finally {
            setLoading(false);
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

  // --- Live API Logic ---
  const toggleLiveMode = async () => {
    if (isLiveMode) {
      // Stop Session
      if (liveSessionRef.current) {
        liveSessionRef.current.then(s => s.close()).catch(e => console.error(e));
        liveSessionRef.current = null;
      }
      audioContextRef.current?.close();
      inputAudioContextRef.current?.close();
      setIsLiveMode(false);
      
      // Stop all playing sources
      sourcesRef.current.forEach(s => s.stop());
      sourcesRef.current.clear();
      
    } else {
      // Start Session
      setIsLiveMode(true);
      try {
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });
        
        // Setup Audio Contexts
        const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
        
        // Input Context (16kHz for model preference, though browser resampling usually works, sticking to 16k is safer for raw pcm)
        const inputCtx = new AudioContext({sampleRate: 16000});
        inputAudioContextRef.current = inputCtx;

        // Output Context (24kHz for Gemini model output)
        const outputCtx = new AudioContext({sampleRate: 24000});
        audioContextRef.current = outputCtx;
        nextStartTimeRef.current = 0;
        
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        
        // Connect
        const sessionPromise = ai.live.connect({
          model: 'gemini-2.5-flash-native-audio-preview-09-2025',
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {prebuiltVoiceConfig: {voiceName: 'Zephyr'}},
            },
            systemInstruction: "You are a friendly and energetic productivity coach. Keep responses short and motivating.",
          },
          callbacks: {
            onopen: () => {
                console.log("Live Session Connected");
                // Stream audio from mic
                const source = inputCtx.createMediaStreamSource(stream);
                const processor = inputCtx.createScriptProcessor(4096, 1, 1);
                
                processor.onaudioprocess = (e) => {
                    const inputData = e.inputBuffer.getChannelData(0);
                    const pcmBlob = createPcmBlob(inputData);
                    sessionPromise.then(session => {
                        session.sendRealtimeInput({ media: pcmBlob });
                    });
                };
                
                source.connect(processor);
                processor.connect(inputCtx.destination);
            },
            onmessage: async (msg: LiveServerMessage) => {
                const base64Audio = msg.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
                if (base64Audio) {
                    try {
                        const buffer = await decodeAudioData(base64Audio, outputCtx);
                        const source = outputCtx.createBufferSource();
                        source.buffer = buffer;
                        source.connect(outputCtx.destination);
                        
                        const startTime = Math.max(nextStartTimeRef.current, outputCtx.currentTime);
                        source.start(startTime);
                        nextStartTimeRef.current = startTime + buffer.duration;
                        
                        source.onended = () => sourcesRef.current.delete(source);
                        sourcesRef.current.add(source);
                    } catch (e) {
                        console.error("Audio decoding error", e);
                    }
                }
                
                if (msg.serverContent?.interrupted) {
                    sourcesRef.current.forEach(s => s.stop());
                    sourcesRef.current.clear();
                    nextStartTimeRef.current = 0;
                }
            },
            onclose: () => {
                console.log("Live Session Closed");
                setIsLiveMode(false);
            },
            onerror: (err) => {
                console.error("Live Session Error", err);
                setIsLiveMode(false);
            }
          }
        });

        liveSessionRef.current = sessionPromise;

      } catch (err) {
        console.error("Live Mode Error", err);
        setIsLiveMode(false);
        alert("Could not connect to Live API. Check console for details.");
      }
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-6rem)] bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
      <div className="bg-slate-50 p-4 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center ${isLiveMode ? 'bg-red-100 animate-pulse' : 'bg-indigo-100'}`}>
            {isLiveMode ? <Radio className="w-6 h-6 text-red-600" /> : <Bot className="w-6 h-6 text-indigo-600" />}
            </div>
            <div>
            <h2 className="font-semibold text-slate-800">{isLiveMode ? "Live Coach" : "AI Mentor"}</h2>
            <p className="text-xs text-slate-500">{isLiveMode ? "Listening..." : "Always online"}</p>
            </div>
        </div>
        <button
            onClick={toggleLiveMode}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition flex items-center gap-2 ${
                isLiveMode ? 'bg-red-500 text-white hover:bg-red-600' : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
            }`}
        >
            {isLiveMode ? "End Session" : "Start Live Call"}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4 relative">
        {isLiveMode && (
            <div className="absolute inset-0 bg-white/90 z-10 flex flex-col items-center justify-center text-center p-8">
                <div className="w-24 h-24 bg-red-50 rounded-full flex items-center justify-center mb-6 animate-pulse">
                    <Mic className="w-10 h-10 text-red-500" />
                </div>
                <h3 className="text-xl font-bold text-slate-800">Live Voice Mode Active</h3>
                <p className="text-slate-500 max-w-md mt-2">Speak naturally to your AI coach. The assistant is listening and will respond in real-time.</p>
                <button onClick={toggleLiveMode} className="mt-8 px-6 py-2 border border-slate-300 rounded-lg hover:bg-slate-50">
                    Switch to Text Chat
                </button>
            </div>
        )}

        {messages.map((msg) => (
          <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] rounded-2xl px-5 py-4 shadow-sm ${
              msg.role === 'user' 
                ? 'bg-gradient-to-br from-blue-600 to-indigo-600 text-white rounded-br-none' 
                : 'bg-white border border-slate-100 text-slate-800 rounded-bl-none'
            }`}>
              {/* Rich Markdown Rendering */}
              {msg.role === 'user' ? (
                <p className="whitespace-pre-wrap">{msg.text}</p>
              ) : (
                <Markdown
                    components={{
                        h1: ({node, ...props}) => <h1 className="text-xl font-bold mb-3 mt-1" {...props} />,
                        h2: ({node, ...props}) => <h2 className="text-lg font-bold mb-2 mt-4 text-slate-800" {...props} />,
                        h3: ({node, ...props}) => <h3 className="text-md font-semibold mb-2 mt-3 text-slate-700" {...props} />,
                        p: ({node, ...props}) => <p className="mb-3 last:mb-0 leading-relaxed" {...props} />,
                        ul: ({node, ...props}) => <ul className="list-disc pl-5 mb-3 space-y-1.5" {...props} />,
                        ol: ({node, ...props}) => <ol className="list-decimal pl-5 mb-3 space-y-1.5" {...props} />,
                        li: ({node, ...props}) => <li className="pl-1" {...props} />,
                        strong: ({node, ...props}) => <span className="font-bold text-slate-900" {...props} />,
                        blockquote: ({node, ...props}) => <div className="border-l-4 border-blue-200 pl-4 py-1 my-3 bg-blue-50/50 italic text-slate-600 rounded-r-lg" {...props} />,
                        code: ({node, ...props}) => <code className="bg-slate-100 px-1.5 py-0.5 rounded text-sm font-mono text-pink-600" {...props} />,
                    }}
                >
                    {msg.text}
                </Markdown>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
             <div className="bg-white border border-slate-100 rounded-2xl rounded-bl-none px-5 py-4 shadow-sm flex gap-1.5 items-center">
                <span className="w-2 h-2 bg-blue-400 rounded-full animate-bounce"></span>
                <span className="w-2 h-2 bg-blue-400 rounded-full animate-bounce delay-100"></span>
                <span className="w-2 h-2 bg-blue-400 rounded-full animate-bounce delay-200"></span>
             </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="p-4 bg-white border-t border-slate-200">
        <div className="flex items-center gap-2 mb-3">
             <button 
                onClick={() => setUseThinking(!useThinking)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                    useThinking ? 'bg-purple-100 text-purple-700 border-purple-200' : 'bg-slate-50 text-slate-500 border-slate-200'
                }`}
                title="Use Gemini 3 Pro Reasoning"
             >
                <BrainCircuit className="w-3 h-3" /> Deep Think
             </button>
             <button 
                onClick={() => setUseSearch(!useSearch)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                    useSearch ? 'bg-blue-100 text-blue-700 border-blue-200' : 'bg-slate-50 text-slate-500 border-slate-200'
                }`}
                title="Enable Google Search Grounding"
             >
                <Globe className="w-3 h-3" /> Web Search
             </button>
        </div>

        <div className="flex gap-2">
          <button
            onClick={isRecording ? stopRecording : startRecording}
            className={`p-3 rounded-xl transition ${isRecording ? 'bg-red-500 hover:bg-red-600 text-white' : 'bg-slate-100 hover:bg-slate-200 text-slate-600'}`}
            title={isRecording ? "Stop Recording" : "Record Voice Note"}
          >
            {isRecording ? <Square className="w-5 h-5 fill-current" /> : <Mic className="w-5 h-5" />}
          </button>
          
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Ask for advice..."
            className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          
          <button
            onClick={handleSend}
            disabled={loading || (!input.trim())}
            className="bg-blue-600 hover:bg-blue-700 text-white p-3 rounded-xl transition disabled:opacity-50"
          >
            <Send className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};

// --- Audio Helpers ---

function createPcmBlob(data: Float32Array): { data: string; mimeType: string } {
  const l = data.length;
  const int16 = new Int16Array(l);
  for (let i = 0; i < l; i++) {
    int16[i] = data[i] * 32768;
  }
  let binary = '';
  const bytes = new Uint8Array(int16.buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return {
    data: btoa(binary),
    mimeType: 'audio/pcm;rate=16000',
  };
}

async function decodeAudioData(
  base64: string,
  ctx: AudioContext
): Promise<AudioBuffer> {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  const dataInt16 = new Int16Array(bytes.buffer);
  const buffer = ctx.createBuffer(1, dataInt16.length, 24000); // 24kHz for Gemini 2.5/3.0 audio out
  const channelData = buffer.getChannelData(0);
  for (let i = 0; i < dataInt16.length; i++) {
      channelData[i] = dataInt16[i] / 32768.0;
  }
  return buffer;
}

export default Assistant;