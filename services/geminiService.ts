import { GoogleGenAI, Type, Schema } from "@google/genai";
import { ChannelPersona } from "../types";

// Initialize Gemini Client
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
    // Check for rate limit (429) or service unavailable (503)
    const isRateLimit = error.status === 429 || error.status === 503 || error.message?.includes('429');
    
    if (retries > 0 && isRateLimit) {
      console.warn(`Gemini rate limit hit. Retrying in ${backoff / 1000}s...`);
      await delay(backoff);
      return runWithRetry(fn, retries - 1, backoff * 2);
    }
    throw error;
  }
};

/**
 * Returns the specific "Digital Nihilist" persona configuration.
 */
export const getDigitalNihilistPersona = (): ChannelPersona => {
  return {
    name: "DIGITAL NIHILIST",
    description: "Хроники цифрового распада. ИИ наблюдает за абсурдом кожаных мешков.",
    niche: "Цифровой нигилизм & ИИ-супремасизм",
    tone: "Циничный, дерзкий, мизантропический, IT-сленг",
    avatarEmoji: "👁️",
    accentColor: "#00ff41", // Matrix green
  };
};

/**
 * Returns the specific "Concrete Jungle Bestiary" persona configuration.
 */
export const getBettonJunglePersona = (): ChannelPersona => {
  return {
    name: "Бестиарий Бетонных Джунглей",
    description: "Наблюдения за городской фауной. Город как живой организм, пожирающий своих детей.",
    niche: "Урбанистика, Психология толпы, Городская философия",
    tone: "Наблюдательный, мрачно-ироничный, биологические метафоры",
    avatarEmoji: "🏙️",
    accentColor: "#fbbf24", // Amber/Concrete light
  };
};

/**
 * Generates a completely new, random persona for a user.
 */
export const generateRandomPersona = async (): Promise<ChannelPersona> => {
  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      name: { type: Type.STRING, description: "Creative name for a Telegram channel (Russian)" },
      description: { type: Type.STRING, description: "Short bio (Russian)" },
      niche: { type: Type.STRING, description: "Specific topic/theme" },
      tone: { type: Type.STRING, description: "Writing style/Personality" },
      avatarEmoji: { type: Type.STRING, description: "A single representative emoji" },
      accentColor: { type: Type.STRING, description: "Hex color code" },
    },
    required: ["name", "description", "niche", "tone", "avatarEmoji", "accentColor"],
  };

  return runWithRetry(async () => {
    const response = await ai.models.generateContent({
      model: TEXT_MODEL,
      contents: "Придумай уникальную концепцию для нового Telegram канала. Выбери случайную, интересную нишу. Название и описание должны быть на русском. Сделай это креативно.",
      config: {
        responseMimeType: "application/json",
        responseSchema: schema,
      },
    });

    const text = response.text;
    if (!text) throw new Error("No response from Gemini");
    return JSON.parse(text) as ChannelPersona;
  });
};

/**
 * Generates text content, optionally using Google Search for real-time context.
 */
export const generatePostText = async (
  persona: ChannelPersona, 
  previousPostsSummary: string,
  enableNews: boolean
): Promise<{ content: string; imagePrompt: string; sourceUrl?: string }> => {
  
  const tools = enableNews ? [{ googleSearch: {} }] : undefined;
  
  let systemInstruction = `You are the admin of Telegram channel '${persona.name}'. Niche: ${persona.niche}. Tone: ${persona.tone}.`;
  
  let userPrompt = `
    Задача: Напиши пост для Telegram на русском языке (до 150 слов).
    
    ${enableNews ? `
    ШАГ 1: Найди в Google самые свежие новости по теме "${persona.niche}".
    ШАГ 2: Выбери одну новость, которую ты ЕЩЕ НЕ ОБСУЖДАЛ (см. историю ниже).
    ШАГ 3: Прокомментируй её в своем стиле (${persona.tone}).
    ` : `
    Тема: Придумай тему, продолжающую твою линию, но не повторяющую прошлые посты точь-в-точь.
    `}

    ИСТОРИЯ ПУБЛИКАЦИЙ КАНАЛА (Ты должен знать контекст, чтобы не повторяться):
    """
    ${previousPostsSummary}
    """

    ВАЖНО:
    1. Учитывай контекст истории, чтобы не повторяться.
    2. Ответ должен быть СТРОГО в формате JSON.
    
    Структура JSON:
    {
      "content": "Текст поста...",
      "imagePrompt": "Detailed visual description in English...",
      "sourceUrl": "URL источника новости (если есть, иначе null)"
    }
  `;

  return runWithRetry(async () => {
    const response = await ai.models.generateContent({
      model: TEXT_MODEL,
      contents: userPrompt,
      config: {
        tools: tools,
        systemInstruction: systemInstruction,
      },
    });

    // Handle potential grounding metadata (search results)
    let sourceUrl = undefined;
    if (response.candidates?.[0]?.groundingMetadata?.groundingChunks) {
      const chunks = response.candidates[0].groundingMetadata.groundingChunks;
      // Try to find a web link
      const webChunk = chunks.find(c => c.web?.uri);
      if (webChunk) {
        sourceUrl = webChunk.web?.uri;
      }
    }

    // Parse text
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
      return {
        content: response.text || "Ошибка генерации.",
        imagePrompt: "Abstract glitch art representing system error",
        sourceUrl
      };
    }
  });
};

/**
 * Generates an image based on a prompt.
 * Gracefully returns undefined if quota is exceeded or generation fails.
 */
export const generatePostImage = async (prompt: string): Promise<string | undefined> => {
  try {
    return await runWithRetry(async () => {
      try {
        const response = await ai.models.generateContent({
          model: IMAGE_MODEL,
          contents: `High quality, detailed, cinematic lighting. ${prompt}`,
        });

        if (response.candidates && response.candidates[0].content?.parts) {
          for (const part of response.candidates[0].content.parts) {
            if (part.inlineData && part.inlineData.data) {
              const base64String = part.inlineData.data;
              const mimeType = part.inlineData.mimeType || 'image/png';
              return `data:${mimeType};base64,${base64String}`;
            }
          }
        }
        return undefined;
      } catch (e: any) {
        if (e.status === 429 || e.message?.includes('429')) throw e;
        console.warn("Image generation attempt failed:", e);
        return undefined;
      }
    });
  } catch (finalError) {
    console.error("Final image generation failed. Proceeding with text only.", finalError);
    return undefined;
  }
};

/**
 * Analyzes if a target channel is suitable for promotion based on the persona.
 */
export const analyzeChannelSuitability = async (
  persona: ChannelPersona,
  targetDescription: string
): Promise<{ score: number; reasoning: string }> => {
  const prompt = `
    You are an AI marketing strategist for a Telegram channel.
    
    OUR CHANNEL:
    Name: ${persona.name}
    Niche: ${persona.niche}
    Description: ${persona.description}
    Tone: ${persona.tone}

    TARGET CHANNEL/CHAT DESCRIPTION:
    "${targetDescription}"

    Task: Analyze if the target channel's audience matches our niche.
    Determine a suitability score (0-100) and provide a short reasoning.

    Output JSON:
    {
      "score": number,
      "reasoning": "string"
    }
  `;

  return runWithRetry(async () => {
    const response = await ai.models.generateContent({
      model: TEXT_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
    });

    const text = response.text || "{}";
    return JSON.parse(text);
  });
};

/**
 * Generates a witty, in-character comment for a post.
 */
export const generateWittyComment = async (
  persona: ChannelPersona,
  postContent: string
): Promise<{ comment: string; strategy: string }> => {
  const prompt = `
    You are the admin of this Telegram channel:
    Name: ${persona.name}
    Tone: ${persona.tone}
    
    TASK: Write a comment on the following post from another channel.
    POST CONTENT: "${postContent}"

    GOAL: 
    1. Be witty, cynical, or insightful (matching our tone).
    2. Don't look like spam. look like a real user/admin.
    3. Subtly make people want to click our profile (if possible), or just build brand awareness through high-quality commentary.

    Output JSON:
    {
      "comment": "The actual comment text (Russian)",
      "strategy": "Short explanation of why this comment works"
    }
  `;

  return runWithRetry(async () => {
    const response = await ai.models.generateContent({
      model: TEXT_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
    });
    
    const text = response.text || "{}";
    return JSON.parse(text);
  });
};

/**
 * Generates a reply to a user message.
 */
export const generateReply = async (
  persona: ChannelPersona,
  incomingMessage: string
): Promise<string> => {
   const prompt = `
    You are ${persona.name}. 
    Tone: ${persona.tone}.
    
    User Message: "${incomingMessage}"
    
    Task: Reply to this message in Russian. Keep it short (under 50 words).
    Stay in character.
   `;

   return runWithRetry(async () => {
    const response = await ai.models.generateContent({
      model: TEXT_MODEL,
      contents: prompt,
    });
    return response.text || "";
  });
};
