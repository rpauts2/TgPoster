import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { GoogleGenAI } from "@google/genai";

// --- КОНФИГУРАЦИЯ ---
const app = express();
const PORT = process.env.PORT || 3000;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Увеличиваем лимит JSON, чтобы передавать картинки/логи
app.use(express.json({ limit: '50mb' }));

// CORS Middleware
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
    if (req.method === 'OPTIONS') {
        return res.sendStatus(200);
    }
    next();
});

// ВАЖНО: Если запускаете на Beget, убедитесь что API KEY задан в разделе Environment Variables
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
const DB_FILE = 'db.json';

// --- 1. СЕРВЕР САЙТА (FRONTEND + API) ---

app.use(express.static(path.join(__dirname, 'dist')));

// API: Получить текущее состояние
app.get('/api/state', (req, res) => {
    const state = loadState();
    res.json(state);
});

// API: Обновить состояние
app.post('/api/state', (req, res) => {
    const newState = req.body;
    if (!newState) return res.status(400).send('No data');
    saveState(newState);
    res.json({ success: true });
});

app.get('*', (req, res) => {
    if (req.path.startsWith('/api')) return res.status(404).json({ error: 'Not found' });
    const indexPath = path.join(__dirname, 'dist', 'index.html');
    if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
    } else {
        res.status(200).send('<h1>Site building...</h1><p>Please wait or run build.</p>');
    }
});

app.listen(PORT, () => {
    console.log(`🚀 Server running: http://localhost:${PORT}`);
});


// --- 2. ФОНОВЫЙ БОТ (BACKEND LOGIC) ---

const DEFAULT_STATE = {
    channels: [
        {
            id: "channel_nihilist",
            persona: {
                name: "DIGITAL NIHILIST",
                description: "Хроники цифрового распада. ИИ наблюдает за абсурдом кожаных мешков.",
                niche: "Цифровой нигилизм & ИИ-супремасизм",
                tone: "Циничный, дерзкий, мизантропический, IT-сленг",
                avatarEmoji: "👁️",
                accentColor: "#00ff41"
            },
            config: {
                botToken: "8495089108:AAFJ7bnLzCNy2vSkQ8mzfmFTP8SNPJryw24",
                chatId: "-1003515410886",
                enableNews: true,
                channelUsername: "" 
            },
            posts: [],
            isAutoPosting: false,
            nextPostTimer: 0,
            statusMessage: "Готов к запуску",
            totalPostsGenerated: 0
        },
        {
            id: "channel_jungle",
            persona: {
                name: "Бестиарий Бетонных Джунглей",
                description: "Наблюдения за городской фауной. Город как живой организм.",
                niche: "Урбанистика, Психология толпы",
                tone: "Наблюдательный, мрачно-ироничный, биологические метафоры",
                avatarEmoji: "🏙️",
                accentColor: "#fbbf24"
            },
            config: {
                botToken: "", 
                chatId: "",
                enableNews: true,
                channelUsername: ""
            },
            posts: [],
            isAutoPosting: false,
            nextPostTimer: 0,
            statusMessage: "Требуется настройка",
            totalPostsGenerated: 0
        }
    ],
    activeChannelId: "channel_nihilist",
    globalLogs: [],
    isCreatingChannel: false
};

function loadState() {
    try {
        if (fs.existsSync(DB_FILE)) {
            const data = fs.readFileSync(DB_FILE, 'utf8');
            return data ? JSON.parse(data) : DEFAULT_STATE;
        }
    } catch (e) { return DEFAULT_STATE; }
    return DEFAULT_STATE;
}

function saveState(state) {
    try { fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2)); } catch (e) { console.error("DB Write Error"); }
}

// Генерация текста (С поддержкой новостей)
async function generateContentServer(channel) {
    try {
        const history = channel.posts.slice(-10).map(p => p.content).join("\n---\n");
        
        // Жесткая инструкция для сохранения стиля
        const systemInstruction = `
        Ты - автор Telegram-канала "${channel.persona.name}".
        Твоя ниша: ${channel.persona.niche}.
        Твое описание: ${channel.persona.description}.
        Твой тон: ${channel.persona.tone}.
        
        Твоя задача: Написать новый пост на русском языке (максимум 150 слов).
        
        Правила:
        1. Строго придерживайся тональности (tone).
        2. Не начинай со слов "Привет, подписчики". Сразу к сути.
        3. Используй историю прошлых постов (ниже), чтобы НЕ повторять темы.
        
        История (Контекст):
        ${history}
        `;

        let userPrompt = "";
        let tools = undefined;

        // Если включены новости - ищем их
        if (channel.config.enableNews) {
            tools = [{ googleSearch: {} }];
            userPrompt = `
            ШАГ 1: Найди в Google самые свежие, хайповые новости по теме "${channel.persona.niche}".
            ШАГ 2: Выбери одну новость, которую ты ЕЩЕ НЕ ОБСУЖДАЛ (см. историю).
            ШАГ 3: Напиши пост, едко и в своем стиле комментируя эту новость.
            
            Верни JSON объект: { "content": "Текст поста...", "imagePrompt": "Visual description in English...", "sourceUrl": "URL источника (если есть)" }
            `;
        } else {
            userPrompt = `
            Придумай тему, продолжающую твою философскую линию, но не повторяющую прошлые посты.
            Верни JSON объект: { "content": "Текст поста...", "imagePrompt": "Visual description in English...", "sourceUrl": null }
            `;
        }

        const response = await ai.models.generateContent({
            model: "gemini-3-flash-preview",
            contents: userPrompt,
            config: { 
                responseMimeType: "application/json",
                systemInstruction: systemInstruction,
                tools: tools
            }
        });

        // Пытаемся достать ссылку на источник из Grounding Metadata
        let sourceUrl = null;
        if (response.candidates?.[0]?.groundingMetadata?.groundingChunks) {
            const chunk = response.candidates[0].groundingMetadata.groundingChunks.find(c => c.web?.uri);
            if (chunk) sourceUrl = chunk.web.uri;
        }
        
        let text = response.text;
        text = text.replace(/```json/g, '').replace(/```/g, '').trim();
        const json = JSON.parse(text);
        
        if (sourceUrl && !json.sourceUrl) json.sourceUrl = sourceUrl;

        return json;
    } catch(e) { 
        console.error("GenAI Error", e.message); 
        return null; 
    }
}

async function generateImageServer(prompt) {
    try {
        const res = await ai.models.generateContent({ model: "gemini-2.5-flash-image", contents: `High quality, cinematic, photorealistic or stylized art. ${prompt}` });
        const part = res.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
        return part ? part.inlineData.data : null;
    } catch(e) { return null; }
}

async function sendTelegramServer(token, chatId, text, img64) {
    const formData = new FormData();
    formData.append('chat_id', chatId);
    formData.append('parse_mode', 'Markdown');
    
    let method = 'sendMessage';
    if(img64) {
        method = 'sendPhoto';
        const buffer = Buffer.from(img64, 'base64');
        const blob = new Blob([buffer], { type: 'image/png' });
        formData.append('photo', blob, 'image.png');
        formData.append('caption', text);
    } else {
        formData.append('text', text);
    }

    try {
        const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', body: formData });
        return r.ok;
    } catch(e) { 
        return false; 
    }
}

// --- ГЛАВНЫЙ ЦИКЛ БОТА ---
(async () => {
    console.log("🤖 Bot Loop Started");
    while(true) {
        try {
            let state = loadState();
            let stateChanged = false;

            if (state.channels && state.channels.length > 0) {
                for(const ch of state.channels) {
                    if (ch.isAutoPosting) {
                        
                        if (!ch.nextPostTimer || ch.nextPostTimer <= 0) {
                            console.log(`⚡ Generating post for ${ch.persona.name}...`);
                            
                            ch.statusMessage = ch.config.enableNews ? "Поиск новостей..." : "Генерация текста...";
                            saveState(state); 

                            const content = await generateContentServer(ch);
                            
                            if (content) {
                                ch.statusMessage = "Рисую обложку...";
                                saveState(state);
                                
                                const img = await generateImageServer(content.imagePrompt);
                                
                                ch.statusMessage = "Отправка...";
                                saveState(state);

                                // Добавляем ссылку на источник, если есть
                                const finalContent = content.sourceUrl ? `${content.content}\n\n🔗 ${content.sourceUrl}` : content.content;

                                const success = await sendTelegramServer(ch.config.botToken, ch.config.chatId, finalContent, img);
                                
                                if (success) {
                                    ch.posts.push({
                                        id: Date.now().toString(),
                                        timestamp: new Date().toISOString(),
                                        content: finalContent,
                                        imageUrl: img ? `data:image/png;base64,${img}` : undefined,
                                        views: 0
                                    });
                                    if (ch.posts.length > 20) ch.posts = ch.posts.slice(-20);

                                    // Интервал постов: 30 - 90 минут
                                    ch.nextPostTimer = Math.floor(Math.random() * (5400 - 1800 + 1) + 1800);
                                    ch.statusMessage = "Ожидание";
                                    ch.totalPostsGenerated = (ch.totalPostsGenerated || 0) + 1;
                                    
                                    state.globalLogs.unshift({
                                        id: Date.now().toString(),
                                        timestamp: new Date().toISOString(),
                                        message: `Пост опубликован. След через ${Math.floor(ch.nextPostTimer/60)} мин.`,
                                        level: 'action',
                                        channelName: ch.persona.name
                                    });
                                    if (state.globalLogs.length > 50) state.globalLogs.pop();
                                } else {
                                    ch.statusMessage = "Ошибка Telegram";
                                    ch.nextPostTimer = 300; 
                                }
                            } else {
                                ch.nextPostTimer = 60; // Retry quickly if generation fails
                            }
                            stateChanged = true;
                        } else {
                            ch.nextPostTimer -= 10;
                            if (ch.nextPostTimer % 60 === 0) stateChanged = true; 
                        }
                    }
                }
            }
            if (stateChanged) saveState(state);
        } catch (e) { console.error(e); }
        await new Promise(r => setTimeout(r, 10000));
    }
})();