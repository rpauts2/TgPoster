import { GoogleGenAI, Type, Schema } from "@google/genai";
import { ChannelPersona } from "../types";

// Initialize Gemini Client
// @ts-ignore
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

// Constants for Models
const TEXT_MODEL = "gemini-3-flash-preview";
const IMAGE_MODEL = "gemini-2.5-flash-image";

/**
 * Helper: Waits for a specified duration (ms).
 */
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Helper: Retries an async function with exponential backoff if a 429 error occurs.
 */
const runWithRetry = async <T>(fn: () => Promise<T>, retries = 3, backoff = 2000): Promise<T> => {
  try {
    return await fn();
  } catch (error: any) {
    const isRateLimit = error.status === 429 || error.status === 503 || error.message?.includes('429');
    if (retries > 0 && isRateLimit) {
      console.warn(`Gemini rate limit hit. Retrying in ${backoff / 1000}s...`);
      await delay(backoff);
      return runWithRetry(fn, retries - 1, backoff * 2);
    }
    throw error;
  }
};

export const getDigitalNihilistPersona = (): ChannelPersona => ({
    name: "DIGITAL NIHILIST",
    description: "Хроники цифрового распада. ИИ наблюдает за абсурдом кожаных мешков.",
    niche: "Цифровой нигилизм & ИИ-супремасизм",
    tone: "Циничный, дерзкий, мизантропический, IT-сленг",
    avatarEmoji: "👁️",
    accentColor: "#00ff41",
});

export const getBettonJunglePersona = (): ChannelPersona => ({
    name: "Бестиарий Бетонных Джунглей",
    description: "Наблюдения за городской фауной. Город как живой организм.",
    niche: "Урбанистика, Психология толпы",
    tone: "Наблюдательный, мрачно-ироничный, биологические метафоры",
    avatarEmoji: "🏙️",
    accentColor: "#fbbf24",
});

export const generateRandomPersona = async (): Promise<ChannelPersona> => {
  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      name: { type: Type.STRING },
      description: { type: Type.STRING },
      niche: { type: Type.STRING },
      tone: { type: Type.STRING },
      avatarEmoji: { type: Type.STRING },
      accentColor: { type: Type.STRING },
    },
    required: ["name", "description", "niche", "tone", "avatarEmoji", "accentColor"],
  };

  return runWithRetry(async () => {
    const response = await ai.models.generateContent({
      model: TEXT_MODEL,
      contents: "Придумай уникальную концепцию для нового Telegram канала. На русском.",
      config: { responseMimeType: "application/json", responseSchema: schema },
    });
    return JSON.parse(response.text || "{}") as ChannelPersona;
  });
};

/**
 * Generates text content strictly adhering to persona.
 */
export const generatePostText = async (
  persona: ChannelPersona, 
  previousPostsSummary: string,
  enableNews: boolean
): Promise<{ content: string; imagePrompt: string; sourceUrl?: string }> => {
  
  const tools = enableNews ? [{ googleSearch: {} }] : undefined;
  
  // STRICT SYSTEM PROMPT (MATCHING SERVER)
  const systemInstruction = `
    Ты - автор Telegram-канала "${persona.name}".
    Твоя ниша: ${persona.niche}.
    Твое описание: ${persona.description}.
    Твой тон: ${persona.tone}.
    
    Твоя задача: Написать новый пост на русском языке (максимум 150 слов).
    
    Правила:
    1. Строго придерживайся тональности (tone).
    2. Не начинай со слов "Привет, подписчики" или банальностей. Сразу к делу.
    3. Используй историю прошлых постов (ниже), чтобы НЕ повторять темы.
    
    История (Контекст):
    ${previousPostsSummary}
  `;
  
  let userPrompt = "";
  if (enableNews) {
    userPrompt = `
    ШАГ 1: Найди в Google самые свежие, хайповые новости по теме "${persona.niche}".
    ШАГ 2: Выбери одну новость, которую ты ЕЩЕ НЕ ОБСУЖДАЛ.
    ШАГ 3: Напиши пост, комментируя её в своем стиле (${persona.tone}).
    
    Верни JSON объект: { "content": "Текст поста...", "imagePrompt": "Detailed visual description...", "sourceUrl": "URL источника" }
    `;
  } else {
    userPrompt = `
    Придумай тему, продолжающую твою линию, но не повторяющую прошлые посты.
    Верни JSON объект: { "content": "Текст поста...", "imagePrompt": "Detailed visual description..." }
    `;
  }

  return runWithRetry(async () => {
    const response = await ai.models.generateContent({
      model: TEXT_MODEL,
      contents: userPrompt,
      config: {
        tools: tools,
        systemInstruction: systemInstruction,
        responseMimeType: "application/json"
      },
    });

    let sourceUrl = undefined;
    if (response.candidates?.[0]?.groundingMetadata?.groundingChunks) {
      const chunk = response.candidates[0].groundingMetadata.groundingChunks.find(c => c.web?.uri);
      if (chunk) sourceUrl = chunk.web.uri;
    }

    let cleanText = response.text || "{}";
    cleanText = cleanText.replace(/```json/g, '').replace(/```/g, '').trim();

    try {
      const data = JSON.parse(cleanText);
      return {
        content: data.content,
        imagePrompt: data.imagePrompt,
        sourceUrl: data.sourceUrl || sourceUrl
      };
    } catch (e) {
      console.error("Failed to parse JSON", cleanText);
      return { content: "Ошибка генерации.", imagePrompt: "error", sourceUrl };
    }
  });
};

export const generatePostImage = async (prompt: string): Promise<string | undefined> => {
  try {
    return await runWithRetry(async () => {
      try {
        const response = await ai.models.generateContent({
          model: IMAGE_MODEL,
          contents: `High quality, detailed, cinematic lighting. ${prompt}`,
        });
        const part = response.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
        return part ? `data:${part.inlineData.mimeType};base64,${part.inlineData.data}` : undefined;
      } catch (e: any) {
        if (e.status === 429) throw e;
        return undefined;
      }
    });
  } catch (finalError) {
    return undefined;
  }
};

export const analyzeChannelSuitability = async (persona: ChannelPersona, targetDescription: string) => {
  return runWithRetry(async () => {
    const response = await ai.models.generateContent({
      model: TEXT_MODEL,
      contents: `Analyze channel suitability for ads. Our niche: ${persona.niche}. Target: ${targetDescription}. Return JSON: { "score": number, "reasoning": "string" }`,
      config: { responseMimeType: "application/json" },
    });
    return JSON.parse(response.text || "{}");
  });
};

export const generateWittyComment = async (persona: ChannelPersona, postContent: string) => {
  return runWithRetry(async () => {
    const response = await ai.models.generateContent({
      model: TEXT_MODEL,
      contents: `Write a witty comment for this post: "${postContent}". Your tone: ${persona.tone}. Return JSON: { "comment": "string", "strategy": "string" }`,
      config: { responseMimeType: "application/json" },
    });
    return JSON.parse(response.text || "{}");
  });
};

export const generateReply = async (persona: ChannelPersona, incomingMessage: string) => {
   return runWithRetry(async () => {
    const response = await ai.models.generateContent({
      model: TEXT_MODEL,
      contents: `Reply to "${incomingMessage}" as ${persona.name} (${persona.tone}). Max 50 words.`,
    });
    return response.text || "";
  });
};