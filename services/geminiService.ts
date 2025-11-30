import { GoogleGenAI, Type, Modality } from "@google/genai";
import { Task, TaskUrgency, AnalyticsData, FileDocument } from "../types";

const apiKey = process.env.API_KEY || '';
const ai = new GoogleGenAI({ apiKey });

// Models configuration
const MODEL_FAST = 'gemini-2.5-flash-lite';
const MODEL_STD = 'gemini-2.5-flash';
const MODEL_PRO = 'gemini-3-pro-preview';
const MODEL_TTS = 'gemini-2.5-flash-preview-tts';
const MODEL_IMG = 'gemini-3-pro-image-preview';

// --- Task Organization (Fast) ---
export const organizeTasksWithAI = async (rawTasks: string[]): Promise<Task[]> => {
  if (!apiKey) throw new Error("API Key missing");

  const prompt = `
    Analyze these tasks and organize them. 
    Assign urgency based on the Eisenhower Matrix principles.
    Provide a short, 1-sentence strategic suggestion for each.
    Estimate time required.
    Tasks: ${JSON.stringify(rawTasks)}
  `;

  try {
    // Use Flash-Lite for low-latency responses
    const response = await ai.models.generateContent({
      model: MODEL_FAST,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              urgency: { type: Type.STRING, enum: [TaskUrgency.CRITICAL, TaskUrgency.HIGH, TaskUrgency.MEDIUM, TaskUrgency.LOW] },
              suggestion: { type: Type.STRING },
              estimatedTime: { type: Type.STRING }
            },
            required: ["title", "urgency", "suggestion", "estimatedTime"]
          }
        }
      }
    });

    const data = JSON.parse(response.text || "[]");
    return data.map((item: any, index: number) => ({
      id: `ai-task-${Date.now()}-${index}`,
      completed: false,
      createdAt: Date.now(),
      ...item
    }));
  } catch (error) {
    console.error("AI Task Organization failed:", error);
    return [];
  }
};

// --- Assistant Chat (Pro with Thinking & Search) ---
export const getAssistantResponse = async (
  history: {role: string, parts: {text: string}[]}[], 
  newMessage: string,
  options: { useThinking?: boolean; useSearch?: boolean } = {}
) => {
  if (!apiKey) throw new Error("API Key missing");
  
  const config: any = {
    systemInstruction: `You are a specialized productivity coach and time management expert. 
    Your SOLE purpose is to help users organize their lives and boost efficiency.
    
    RESPONSE FORMATTING RULES:
    1. **Structure**: Use Markdown headings (##) to separate distinct ideas.
    2. **Readability**: Use bullet points or numbered lists for steps and tips.
    3. **Emphasis**: Use **bold** for key concepts or action verbs.
    4. **Tone**: Be encouraging, professional, but visually engaging. Use emojis 🚀✨📅 appropriately to make the text feel alive.
    5. **Conciseness**: Keep paragraphs short (2-3 lines max).
    
    Do NOT output raw blocks of text. Always format beautifully.`
  };

  // Feature: Think more when needed
  if (options.useThinking) {
    config.thinkingConfig = { thinkingBudget: 32768 }; // Max for Gemini 3 Pro
  }

  // Feature: Use Google Search data
  if (options.useSearch) {
    config.tools = [{ googleSearch: {} }];
  }

  const chat = ai.chats.create({
    model: MODEL_PRO, // Use Gemini 3 Pro for chatbot
    history: history,
    config: config
  });

  const response = await chat.sendMessage({ message: newMessage });
  return response.text;
};

// --- Image Analysis (Scan Notes) ---
export const analyzeImageForTasks = async (base64Image: string, mimeType: string): Promise<Task[]> => {
  if (!apiKey) throw new Error("API Key missing");

  const prompt = "Analyze this image. If it contains handwritten notes, whiteboard brainstorming, or a document with tasks, extract them. Return a JSON array of tasks with title, urgency (CRITICAL, HIGH, MEDIUM, LOW), and estimatedTime.";

  const response = await ai.models.generateContent({
    model: MODEL_IMG,
    contents: {
      parts: [
        { inlineData: { mimeType: mimeType, data: base64Image } },
        { text: prompt }
      ]
    },
    config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              urgency: { type: Type.STRING, enum: [TaskUrgency.CRITICAL, TaskUrgency.HIGH, TaskUrgency.MEDIUM, TaskUrgency.LOW] },
              estimatedTime: { type: Type.STRING }
            },
            required: ["title", "urgency", "estimatedTime"]
          }
        }
    }
  });

  const data = JSON.parse(response.text || "[]");
  return data.map((item: any, index: number) => ({
    id: `scan-task-${Date.now()}-${index}`,
    completed: false,
    createdAt: Date.now(),
    suggestion: "Extracted from image",
    ...item
  }));
};

// --- Video Understanding ---
export const analyzeVideoContent = async (base64Video: string, mimeType: string, filename: string): Promise<{category: string, summary: string}> => {
    // Note: In a real app, large videos should be uploaded via File API URI, not base64. 
    // This supports small clips (< 20MB approx) for demo purposes.
    
    const prompt = `Analyze this video file (${filename}). 
    1. Categorize the content (e.g., Meeting Recording, Tutorial, Presentation).
    2. Provide a summary of the key points or action items discussed.`;

    const response = await ai.models.generateContent({
        model: MODEL_PRO, // Gemini 3 Pro for video
        contents: {
            parts: [
                { inlineData: { mimeType: mimeType, data: base64Video } },
                { text: prompt }
            ]
        },
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    category: { type: Type.STRING },
                    summary: { type: Type.STRING }
                }
            }
        }
    });

    return JSON.parse(response.text || "{\"category\": \"Unknown\", \"summary\": \"Could not analyze video.\"}");
};

// --- Text to Speech (Daily Briefing) ---
export const generateSpeech = async (text: string): Promise<string> => {
    if (!apiKey) throw new Error("API Key missing");

    const response = await ai.models.generateContent({
        model: MODEL_TTS,
        contents: {
            parts: [{ text: text }]
        },
        config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
                voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: 'Kore' },
                },
            },
        },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) throw new Error("No audio generated");
    return base64Audio;
};

// --- Email Auto-Reply ---
export const generateEmailReply = async (emailBody: string, sender: string): Promise<string> => {
  if (!apiKey) return "API Key missing. Cannot generate reply.";

  const prompt = `
    Draft a professional, polite, and concise reply to the following email from ${sender}.
    If the email asks for a meeting, propose times. If it's a complaint, be empathetic.
    Email Body: "${emailBody}"
  `;

  const response = await ai.models.generateContent({
    model: MODEL_STD,
    contents: prompt
  });

  return response.text || "Could not generate reply.";
};

// --- File Categorization ---
export const analyzeAndCategorizeFile = async (fileName: string, contentSnippet: string): Promise<Partial<FileDocument>> => {
  if (!apiKey) throw new Error("API Key missing");

  const prompt = `
    Analyze this file content.
    1. Categorize it (e.g., Invoice, Contract, Report, Personal, Code).
    2. Write a 1-sentence summary.
    File Name: ${fileName}
    Content Snippet: ${contentSnippet.substring(0, 1000)}...
  `;

  const response = await ai.models.generateContent({
    model: MODEL_STD,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          summary: { type: Type.STRING }
        },
        required: ["category", "summary"]
      }
    }
  });

  return JSON.parse(response.text || "{}");
};

// --- Analytics ---
export const generateProductivityAnalytics = async (): Promise<AnalyticsData> => {
  if (!apiKey) throw new Error("API Key missing");

  // In a real app, we would pass actual user logs. Here we simulate the AI analyzing "recent patterns".
  const prompt = `
    Generate a JSON report representing a productivity analysis for a user who has been working hard but distracted in the afternoons.
    Include a focus score (0-100), most productive time of day, main distraction cause, and a weekly progress array (Mon-Sun) with task counts.
  `;

  const response = await ai.models.generateContent({
    model: MODEL_STD,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          focusScore: { type: Type.NUMBER },
          mostProductiveTime: { type: Type.STRING },
          distractionLevel: { type: Type.STRING },
          weeklyProgress: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                day: { type: Type.STRING },
                tasks: { type: Type.NUMBER }
              }
            }
          }
        }
      }
    }
  });

  return JSON.parse(response.text || "{}");
};

// --- Voice to Note ---
export const transcribeAudioNote = async (base64Audio: string, mimeType: string): Promise<string> => {
  if (!apiKey) throw new Error("API Key missing");

  const response = await ai.models.generateContent({
    model: MODEL_STD,
    contents: {
      parts: [
        { inlineData: { mimeType: mimeType, data: base64Audio } },
        { text: "Transcribe this audio note. If it contains tasks, format them as a bulleted list. If it's a thought, summarize it." }
      ]
    }
  });

  return response.text || "";
};