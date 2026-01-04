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

// CORS Middleware (Для разработки, чтобы Vite мог общаться с сервером)
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
    if (req.method === 'OPTIONS') {
        return res.sendStatus(200);
    }
    next();
});

const API_KEY = process.env.API_KEY || "AIzaSyAkGu7D0i0rWTEJ4BUvPnHcmmBpzCAHM2Y";
const ai = new GoogleGenAI({ apiKey: API_KEY });
const DB_FILE = 'db.json';

// --- 1. СЕРВЕР САЙТА (FRONTEND + API) ---

app.use(express.static(path.join(__dirname, 'dist')));

// API: Получить текущее состояние (для сайта)
app.get('/api/state', (req, res) => {
    const state = loadState();
    res.json(state);
});

// API: Обновить состояние (когда вы нажимаете кнопки на сайте)
app.post('/api/state', (req, res) => {
    const newState = req.body;
    if (!newState) return res.status(400).send('No data');
    
    // Сохраняем, но аккуратно, чтобы серверный поток не перезаписал лишнее
    saveState(newState);
    res.json({ success: true });
});

app.get('*', (req, res) => {
    if (req.path.startsWith('/api')) return res.status(404).json({ error: 'Not found' });
    const indexPath = path.join(__dirname, 'dist', 'index.html');
    if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
    } else {
        res.status(200).send('<h1>Site building...</h1><p>Please run <code>npm run build</code> or ensure frontend dev server is proxied.</p>');
    }
});

app.listen(PORT, () => {
    console.log(`🚀 Server running: http://localhost:${PORT}`);
});


// --- 2. ФОНОВЫЙ БОТ (BACKEND LOGIC) ---

// Персоны по умолчанию (Тематики)
const PERSONA_NIHILIST = {
    name: "DIGITAL NIHILIST",
    description: "Хроники цифрового распада. ИИ наблюдает за абсурдом кожаных мешков.",
    niche: "Цифровой нигилизм & ИИ-супремасизм",
    tone: "Циничный, дерзкий, мизантропический, IT-сленг",
    avatarEmoji: "👁️",
    accentColor: "#00ff41"
};

const PERSONA_JUNGLE = {
    name: "Бестиарий Бетонных Джунглей",
    description: "Наблюдения за городской фауной. Город как живой организм, пожирающий своих детей.",
    niche: "Урбанистика, Психология толпы, Городская философия",
    tone: "Наблюдательный, мрачно-ироничный, биологические метафоры",
    avatarEmoji: "🏙️",
    accentColor: "#fbbf24"
};

// Дефолтное состояние с ВАШИМИ каналами
const DEFAULT_STATE = {
    channels: [
        {
            id: "channel_nihilist",
            persona: PERSONA_NIHILIST,
            config: {
                botToken: "8495089108:AAFJ7bnLzCNy2vSkQ8mzfmFTP8SNPJryw24", // Ваш токен
                chatId: "-1003515410886", // Ваш ID чата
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
            persona: PERSONA_JUNGLE,
            config: {
                botToken: "", // Нужно вписать токен второго бота
                chatId: "",   // Нужно вписать ID второго чата
                enableNews: true,
                channelUsername: ""
            },
            posts: [],
            isAutoPosting: false,
            nextPostTimer: 0,
            statusMessage: "Требуется настройка (Token/ID)",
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
    } catch (e) { console.error("DB Read Error", e); }
    return DEFAULT_STATE;
}

function saveState(state) {
    try { fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2)); } catch (e) { console.error("DB Write Error", e); }
}

// Генерация текста (Усиленная System Instruction)
async function generateContentServer(channel) {
    try {
        // Контекст истории (последние 10 постов)
        const history = channel.posts.slice(-10).map(p => p.content).join("\n---\n");
        
        // Строгая системная инструкция
        const systemInstruction = `
        Ты - автор Telegram-канала "${channel.persona.name}".
        Твоя ниша: ${channel.persona.niche}.
        Твое описание: ${channel.persona.description}.
        Твой тон: ${channel.persona.tone}.
        
        Твоя задача: Написать новый пост на русском языке (максимум 150 слов).
        
        Правила:
        1. Строго придерживайся тональности (tone).
        2. Не начинай со слов "Привет, подписчики" или банальностей. Сразу к делу.
        3. Используй историю прошлых постов (ниже), чтобы НЕ повторять темы.
        
        История (Контекст):
        ${history}
        `;

        const prompt = `Напиши пост. Верни только JSON объект: { "content": "Текст поста...", "imagePrompt": "Detailed visual description in English for AI image generator..." }`;

        const response = await ai.models.generateContent({
            model: "gemini-3-flash-preview",
            contents: prompt,
            config: { 
                responseMimeType: "application/json",
                systemInstruction: systemInstruction 
            }
        });
        
        let text = response.text;
        // Очистка markdown json если есть
        text = text.replace(/```json/g, '').replace(/```/g, '').trim();
        return JSON.parse(text);
    } catch(e) { 
        console.error("GenAI Error", e.message); 
        return null; 
    }
}

async function generateImageServer(prompt) {
    try {
        const res = await ai.models.generateContent({ model: "gemini-2.5-flash-image", contents: `High quality, cinematic, photorealistic or stylized art (depending on context). ${prompt}` });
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
        console.error("Telegram Error", e.message);
        return false; 
    }
}

// --- ГЛАВНЫЙ ЦИКЛ БОТА ---
(async () => {
    console.log("🤖 Bot Loop Started");
    while(true) {
        try {
            // 1. Читаем актуальное состояние (вдруг вы поменяли настройки на сайте)
            let state = loadState();
            let stateChanged = false;

            // 2. Проходимся по каналам
            if (state.channels && state.channels.length > 0) {
                for(const ch of state.channels) {
                    // ЕСЛИ АВТО-ПОСТИНГ ВКЛЮЧЕН
                    if (ch.isAutoPosting) {
                        
                        // Если таймер истек (или его нет)
                        if (!ch.nextPostTimer || ch.nextPostTimer <= 0) {
                            console.log(`⚡ Generating post for ${ch.persona.name}...`);
                            
                            // Ставим статус "В процессе"
                            ch.statusMessage = "Генерация на сервере...";
                            saveState(state); // Сохраняем статус, чтобы вы видели на сайте

                            const content = await generateContentServer(ch);
                            
                            if (content) {
                                ch.statusMessage = "Генерация фото...";
                                saveState(state);
                                
                                const img = await generateImageServer(content.imagePrompt);
                                
                                ch.statusMessage = "Отправка в Telegram...";
                                saveState(state);

                                const success = await sendTelegramServer(ch.config.botToken, ch.config.chatId, content.content, img);
                                
                                if (success) {
                                    // Добавляем пост в историю
                                    ch.posts.push({
                                        id: Date.now().toString(),
                                        timestamp: new Date().toISOString(), // Храним как строку в JSON
                                        content: content.content,
                                        imageUrl: img ? `data:image/png;base64,${img}` : undefined,
                                        views: 0
                                    });
                                    
                                    // Обрезаем историю, чтобы файл не распух
                                    if (ch.posts.length > 20) ch.posts = ch.posts.slice(-20);

                                    // СЛЕДУЮЩИЙ ПОСТ: 30-120 минут (1800 - 7200 сек)
                                    ch.nextPostTimer = Math.floor(Math.random() * (7200 - 1800 + 1) + 1800);
                                    ch.statusMessage = "Ожидание";
                                    ch.totalPostsGenerated = (ch.totalPostsGenerated || 0) + 1;
                                    
                                    // Лог
                                    state.globalLogs.unshift({
                                        id: Date.now().toString(),
                                        timestamp: new Date().toISOString(),
                                        message: `Авто-пост опубликован (Таймер: ${Math.floor(ch.nextPostTimer/60)} мин)`,
                                        level: 'action',
                                        channelName: ch.persona.name
                                    });
                                    if (state.globalLogs.length > 50) state.globalLogs.pop();

                                    console.log(`✅ Posted to ${ch.persona.name}`);
                                } else {
                                    console.error("Failed to send to TG");
                                    ch.statusMessage = "Ошибка отправки";
                                    ch.nextPostTimer = 300; // Попробуем через 5 мин
                                }
                            } else {
                                ch.nextPostTimer = 60;
                            }
                            stateChanged = true;
                        } else {
                            // Тикаем таймер (минус 10 секунд)
                            ch.nextPostTimer -= 10;
                            // Не сохраняем каждое изменение таймера на диск, чтобы не убить диск
                            // Но раз в минуту можно.
                            if (ch.nextPostTimer % 60 === 0) stateChanged = true; 
                        }
                    }
                }
            }

            if (stateChanged) saveState(state);

        } catch (e) {
            console.error("Critical Loop Error:", e);
        }

        // Ждем 10 секунд перед следующим циклом
        await new Promise(r => setTimeout(r, 10000));
    }
})();