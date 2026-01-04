import React, { useState, useEffect, useCallback, useRef } from 'react';
import ControlPanel from './components/ControlPanel';
import TelegramUI from './components/TelegramUI';
import { getDigitalNihilistPersona, getBettonJunglePersona, generateRandomPersona, generatePostText, generatePostImage } from './services/geminiService';
import { publishToTelegram } from './services/telegramService';
import { AppState, Channel, LogEntry, Post, LogLevel, ChannelConfig } from './types';

const generateId = () => Math.random().toString(36).substr(2, 9);

const App: React.FC = () => {
  // --- STATE ---
  // Изначально пустое, ждем загрузки с сервера
  const [state, setState] = useState<AppState>({
      channels: [],
      activeChannelId: null,
      isCreatingChannel: false,
      creationStep: 'idle',
      pendingPersona: null,
      globalLogs: []
  });

  const [isLoading, setIsLoading] = useState(true);
  const [newChannelConfig, setNewChannelConfig] = useState({ token: '', chatId: '', channelUsername: '' });

  // --- API SYNC FUNCTIONS ---

  // Загрузить состояние с сервера
  const fetchState = async () => {
      try {
          const res = await fetch('/api/state');
          
          if (!res.ok) {
              throw new Error(`Server returned ${res.status}`);
          }

          // Проверка что вернулся JSON, а не HTML (например 404 страница Vite)
          const contentType = res.headers.get("content-type");
          if (!contentType || !contentType.includes("application/json")) {
             console.warn("Received non-JSON response from API. Server might be starting or proxy is misconfigured.");
             return; 
          }

          const data = await res.json();
          
          // Восстанавливаем типы Date (JSON возвращает строки)
          if (data.channels) {
              data.channels.forEach((c: any) => {
                  if (c.posts) c.posts.forEach((p: any) => p.timestamp = new Date(p.timestamp));
              });
          }
          if (data.globalLogs) {
              data.globalLogs.forEach((l: any) => l.timestamp = new Date(l.timestamp));
          }
          
          // Если это первая загрузка или есть изменения, обновляем UI
          setState(prev => {
             // Чтобы UI не дергался, можно сравнивать, но для простоты обновляем
             // Сохраняем локальные UI флаги (например, isCreatingChannel), если нужно
             return { ...data, isCreatingChannel: prev.isCreatingChannel, creationStep: prev.creationStep, pendingPersona: prev.pendingPersona };
          });
      } catch (e) {
          console.error("Sync error:", e);
      } finally {
          setIsLoading(false);
      }
  };

  // Отправить состояние на сервер (сохранить настройки)
  const pushState = async (newState: AppState) => {
      // Обновляем локально сразу (оптимистичный UI)
      setState(newState);
      try {
          await fetch('/api/state', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(newState)
          });
      } catch (e) {
          console.error("Save error:", e);
          alert("Ошибка сохранения на сервер!");
      }
  };

  // --- POLLING (Синхронизация каждые 5 сек) ---
  useEffect(() => {
      fetchState(); // Первый раз сразу
      const interval = setInterval(fetchState, 5000); // Потом каждые 5 сек
      return () => clearInterval(interval);
  }, []);


  // --- HELPERS ---
  const addLog = useCallback((message: string, level: LogLevel = 'info', channelName?: string) => {
    setState(prev => {
        const newState = {
            ...prev,
            globalLogs: [{
                id: generateId(),
                channelName,
                timestamp: new Date(),
                message,
                level
            }, ...prev.globalLogs].slice(0, 100)
        };
        pushState(newState); // Логи тоже сохраняем на сервер
        return newState;
    });
  }, []);

  const updateChannel = (channelId: string, updates: Partial<Channel>) => {
      setState(prev => {
          const updatedChannels = prev.channels.map(c => c.id === channelId ? { ...c, ...updates } : c);
          const newState = { ...prev, channels: updatedChannels };
          pushState(newState);
          return newState;
      });
  };

  // --- ACTIONS ---

  const handleToggleAuto = (channelId: string) => {
      const ch = state.channels.find(c => c.id === channelId);
      if (ch) {
          const newStatus = !ch.isAutoPosting;
          updateChannel(channelId, { 
              isAutoPosting: newStatus,
              statusMessage: newStatus ? 'Запуск сервера...' : 'Остановлен',
              nextPostTimer: newStatus ? 10 : 0 // Если включили, ставим таймер на 10 сек для старта
          });
      }
  };

  const handleToggleNews = (channelId: string) => {
      const ch = state.channels.find(c => c.id === channelId);
      if (ch) {
          updateChannel(channelId, { 
              config: { ...ch.config, enableNews: !ch.config.enableNews } 
          });
      }
  };

  // Ручной пост (выполняется в браузере, но результат отправляется на сервер)
  const handleManualPost = async (channelId: string) => {
      const ch = state.channels.find(c => c.id === channelId);
      if (!ch) return;

      updateChannel(channelId, { statusMessage: 'Ручная генерация...' });

      try {
          // 1. Генерируем текст (в браузере)
          const history = ch.posts.slice(-10).map(p => p.content).join("\n");
          const textData = await generatePostText(ch.persona, history, ch.config.enableNews);
          
          // 2. Генерируем фото (в браузере)
          updateChannel(channelId, { statusMessage: 'Рисую...' });
          const img = await generatePostImage(textData.imagePrompt);

          // 3. Отправляем в ТГ (из браузера)
          updateChannel(channelId, { statusMessage: 'Отправляю...' });
          const finalContent = textData.sourceUrl ? `${textData.content}\n\nИсточник: ${textData.sourceUrl}` : textData.content;
          
          const success = await publishToTelegram(ch.config.botToken, ch.config.chatId, finalContent, img);

          if (success) {
              // 4. Обновляем стейт и пушим на сервер
              setState(prev => {
                  const newPost: Post = {
                      id: generateId(),
                      timestamp: new Date(),
                      content: finalContent,
                      imageUrl: img,
                      views: 1
                  };
                  const updatedCh = prev.channels.map(c => c.id === channelId ? {
                      ...c,
                      posts: [...c.posts, newPost],
                      statusMessage: 'Готово',
                      totalPostsGenerated: c.totalPostsGenerated + 1
                  } : c);
                  
                  const newState = { ...prev, channels: updatedCh };
                  pushState(newState); // Сохраняем успех на сервер
                  return newState;
              });
          } else {
               updateChannel(channelId, { statusMessage: 'Ошибка отправки' });
          }

      } catch (e) {
          console.error(e);
          updateChannel(channelId, { statusMessage: 'Ошибка генерации' });
      }
  };

  // --- CREATION FLOW ---
  const startCreation = async () => {
      setState(s => ({ ...s, isCreatingChannel: true, creationStep: 'generating' }));
      try {
          const persona = await generateRandomPersona();
          setState(s => ({ ...s, creationStep: 'review', pendingPersona: persona }));
      } catch (e) {
          setState(s => ({ ...s, isCreatingChannel: false }));
          alert("Ошибка генерации персоны");
      }
  };

  const confirmCreation = () => {
      if (!state.pendingPersona) return;
      const newCh: Channel = {
          id: generateId(),
          persona: state.pendingPersona,
          config: { 
              botToken: newChannelConfig.token, 
              chatId: newChannelConfig.chatId, 
              channelUsername: newChannelConfig.channelUsername,
              enableNews: true 
          },
          posts: [],
          isAutoPosting: false,
          nextPostTimer: 0,
          statusMessage: 'Готов',
          totalPostsGenerated: 0
      };
      
      const newState = { 
          ...state, 
          channels: [...state.channels, newCh],
          activeChannelId: newCh.id,
          isCreatingChannel: false,
          creationStep: 'idle' as const,
          pendingPersona: null
      };
      
      pushState(newState);
      setNewChannelConfig({ token: '', chatId: '', channelUsername: '' });
  };


  // --- RENDER ---
  const activeChannel = state.channels.find(c => c.id === state.activeChannelId);

  if (isLoading && state.channels.length === 0) {
      return <div className="flex h-screen items-center justify-center bg-slate-900 text-white">Подключение к серверу...</div>;
  }

  return (
    <div className="flex flex-col lg:flex-row h-screen w-full overflow-hidden bg-slate-950 text-slate-200">
      <ControlPanel 
        state={state}
        activeChannel={activeChannel}
        onSwitchChannel={(id) => setState(s => ({ ...s, activeChannelId: id }))}
        onStartCreation={startCreation}
        onToggleAuto={handleToggleAuto} // Теперь это включает серверный таймер
        onManualPost={handleManualPost}
        onToggleNews={handleToggleNews}
        onUpdateConfig={(id, cfg) => updateChannel(id, { config: { ...state.channels.find(c=>c.id===id)!.config, ...cfg } })}
        onImportState={(s) => pushState(s)} // Импорт файла -> сразу на сервер
        isCreating={state.isCreatingChannel}
        creationStep={state.creationStep}
        pendingPersona={state.pendingPersona}
        newChannelConfig={newChannelConfig}
        setNewChannelConfig={setNewChannelConfig}
        onCancelCreation={() => setState(s => ({ ...s, isCreatingChannel: false }))}
        onConfirmCreation={confirmCreation}
      />

      <div className="flex-1 h-full bg-[#0e1621] relative flex flex-col items-center justify-center p-0 lg:p-4">
        {activeChannel ? (
          <TelegramUI 
            persona={activeChannel.persona} 
            posts={activeChannel.posts} 
            isLoading={activeChannel.statusMessage.includes('...')}
            statusMessage={activeChannel.statusMessage}
          />
        ) : (
          <div className="text-center opacity-50">
             {state.channels.length === 0 ? "Нет каналов. Создайте новый." : "Выберите канал"}
          </div>
        )}
      </div>
    </div>
  );
};

export default App;