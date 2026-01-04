import React, { useRef } from 'react';
import { AppState, Channel, ChannelPersona, LogEntry, ChannelConfig } from '../types';
import { format } from 'date-fns';

interface ControlPanelProps {
  state: AppState;
  activeChannel?: Channel;
  onSwitchChannel: (id: string) => void;
  onStartCreation: () => void;
  onToggleAuto: (channelId: string) => void;
  onManualPost: (channelId: string) => void;
  onToggleNews: (channelId: string) => void; 
  onUpdateConfig: (channelId: string, config: Partial<ChannelConfig>) => void;
  onImportState: (newState: AppState) => void; 
  
  // Creation Flow
  isCreating: boolean;
  creationStep: 'idle' | 'generating' | 'review' | 'config';
  pendingPersona: ChannelPersona | null;
  newChannelConfig: { token: string; chatId: string; channelUsername: string };
  setNewChannelConfig: (cfg: { token: string; chatId: string; channelUsername: string }) => void;
  onCancelCreation: () => void;
  onConfirmCreation: () => void;
}

const ControlPanel: React.FC<ControlPanelProps> = ({ 
  state, 
  activeChannel, 
  onSwitchChannel,
  onStartCreation,
  onToggleAuto,
  onManualPost,
  onToggleNews,
  onUpdateConfig,
  onImportState,
  isCreating,
  creationStep,
  pendingPersona,
  newChannelConfig,
  setNewChannelConfig,
  onCancelCreation,
  onConfirmCreation
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  // --- EXPORT FUNCTION ---
  const handleExport = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(state));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", `gemini_channels_backup_${format(new Date(), 'yyyy-MM-dd')}.json`);
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  // --- IMPORT FUNCTION ---
  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const fileObj = event.target.files && event.target.files[0];
    if (!fileObj) {
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const json = e.target?.result;
        if (typeof json === 'string') {
          const parsedState = JSON.parse(json);
          // Basic validation could go here
          if (parsedState.channels) {
             onImportState(parsedState);
             alert("Настройки успешно восстановлены!");
          } else {
             alert("Ошибка: Неверный формат файла.");
          }
        }
      } catch (err) {
        console.error("Import failed", err);
        alert("Ошибка при чтении файла.");
      }
    };
    reader.readAsText(fileObj);
    // Reset input
    event.target.value = ''; 
  };

  // Helper to determine display status
  const getAutoStatusText = (channel: Channel) => {
    if (!channel.isAutoPosting) return 'На паузе';
    
    // If working or timer is 0, show the detailed status message instead of "0 min"
    if (channel.statusMessage.includes('...') || channel.nextPostTimer <= 0) {
        return channel.statusMessage.includes('...') ? channel.statusMessage : 'Запуск...';
    }
    
    return `След. пост: ~${Math.ceil(channel.nextPostTimer / 60)} мин`;
  };
  
  // --- RENDER CREATION MODAL / OVERLAY ---
  if (isCreating) {
    return (
      <div className="w-full lg:w-96 bg-slate-900 border-r border-slate-700 flex flex-col h-full text-slate-200 p-6 overflow-y-auto">
        <h2 className="text-xl font-bold mb-4 text-white">Создание Канала</h2>
        
        {creationStep === 'generating' && (
          <div className="flex flex-col items-center justify-center h-64 space-y-4">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-white"></div>
            <p className="text-slate-400 text-center text-sm">Gemini анализирует ниши и придумывает концепцию...</p>
          </div>
        )}

        {creationStep === 'review' && pendingPersona && (
          <div className="space-y-6 animate-fade-in">
            <div className="bg-slate-800 p-4 rounded-lg border border-slate-700">
              <div className="flex items-center gap-4 mb-3">
                 <div className="text-4xl w-16 h-16 flex items-center justify-center bg-slate-700 rounded-lg">
                    {pendingPersona.avatarEmoji}
                 </div>
                 <div>
                   <h3 className="font-bold text-lg">{pendingPersona.name}</h3>
                   <span className="text-xs text-blue-400 bg-blue-900/30 px-2 py-0.5 rounded">{pendingPersona.niche}</span>
                 </div>
              </div>
              <p className="text-sm text-slate-300 italic mb-2">{pendingPersona.description}</p>
              <div className="text-xs text-slate-500">Стиль: {pendingPersona.tone}</div>
            </div>

            <div className="space-y-3">
              <label className="block text-xs font-medium text-slate-400 uppercase">Telegram Bot Token</label>
              <input 
                type="text" 
                value={newChannelConfig.token}
                onChange={e => setNewChannelConfig({ ...newChannelConfig, token: e.target.value })}
                placeholder="123456:ABC-DEF..."
                className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-sm text-white focus:border-blue-500 outline-none"
              />
              
              <label className="block text-xs font-medium text-slate-400 uppercase mt-2">Channel Chat ID</label>
              <input 
                type="text" 
                value={newChannelConfig.chatId}
                onChange={e => setNewChannelConfig({ ...newChannelConfig, chatId: e.target.value })}
                placeholder="-100..."
                className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-sm text-white focus:border-blue-500 outline-none"
              />

              <label className="block text-xs font-medium text-slate-400 uppercase mt-2">Username канала (Опционально)</label>
              <input 
                type="text" 
                value={newChannelConfig.channelUsername}
                onChange={e => setNewChannelConfig({ ...newChannelConfig, channelUsername: e.target.value })}
                placeholder="durov (без @)"
                className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-sm text-white focus:border-blue-500 outline-none"
              />
              <p className="text-[10px] text-slate-500">Нужен для чтения истории постов (чтобы не повторяться)</p>
            </div>

            <div className="flex gap-2 pt-4">
              <button onClick={onCancelCreation} className="flex-1 py-2 bg-slate-700 rounded hover:bg-slate-600 text-sm">Отмена</button>
              <button 
                onClick={onConfirmCreation} 
                disabled={!newChannelConfig.token || !newChannelConfig.chatId}
                className="flex-1 py-2 bg-blue-600 rounded hover:bg-blue-500 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Создать
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- MAIN CONTROL PANEL ---
  return (
    <div className="w-full lg:w-96 bg-slate-900 border-r border-slate-700 flex flex-col h-full text-slate-200">
      
      {/* Channel Switcher */}
      <div className="p-4 border-b border-slate-700">
        <div className="flex justify-between items-center mb-2">
           <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Ваши Каналы</h2>
           <button onClick={onStartCreation} className="text-xs bg-blue-600 hover:bg-blue-500 px-2 py-1 rounded text-white flex items-center gap-1 transition-colors">
             <span>+</span> Новый
           </button>
        </div>
        <div className="space-y-1 max-h-40 overflow-y-auto pr-1 custom-scrollbar">
          {state.channels.map(channel => (
            <button
              key={channel.id}
              onClick={() => onSwitchChannel(channel.id)}
              className={`w-full flex items-center gap-3 p-2 rounded transition-all ${
                activeChannel?.id === channel.id 
                  ? 'bg-slate-800 border border-slate-600 shadow-md' 
                  : 'hover:bg-slate-800/50 border border-transparent opacity-70 hover:opacity-100'
              }`}
            >
              <div className="w-8 h-8 rounded flex items-center justify-center text-lg bg-slate-700">
                {channel.persona.avatarEmoji}
              </div>
              <div className="flex-1 text-left min-w-0">
                <div className="text-sm font-medium truncate text-white">{channel.persona.name}</div>
                <div className="flex items-center gap-2">
                   <span className={`w-1.5 h-1.5 rounded-full ${channel.isAutoPosting ? 'bg-green-500 animate-pulse' : 'bg-slate-600'}`}></span>
                   <span className="text-[10px] text-slate-400">{channel.isAutoPosting ? 'ON' : 'OFF'}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {activeChannel ? (
        <>
          {/* Active Channel Info */}
          <div className="p-6 border-b border-slate-700 bg-slate-800/20">
             <div className="flex items-start gap-4 mb-4">
               <div 
                 className="w-12 h-12 rounded flex items-center justify-center text-3xl shadow-inner bg-slate-800"
                 style={{ color: activeChannel.persona.accentColor }}
               >
                 {activeChannel.persona.avatarEmoji}
               </div>
               <div>
                 <h1 className="font-bold text-lg leading-none mb-1">{activeChannel.persona.name}</h1>
                 <p className="text-xs text-slate-500 font-mono line-clamp-2">{activeChannel.persona.niche}</p>
               </div>
             </div>

             {/* Stats Grid */}
             <div className="grid grid-cols-2 gap-2 mb-4">
                <div className="bg-slate-800 p-2 rounded border border-slate-700">
                  <span className="block text-[10px] text-slate-500 uppercase">Постов</span>
                  <span className="text-sm font-mono font-bold">{activeChannel.totalPostsGenerated}</span>
                </div>
                <div className="bg-slate-800 p-2 rounded border border-slate-700">
                  <span className="block text-[10px] text-slate-500 uppercase">Статус</span>
                  <span className="text-xs font-mono text-blue-400 truncate">{activeChannel.statusMessage}</span>
                </div>
             </div>
             
             {/* Username Config */}
             <div className="mb-4">
                <label className="block text-[10px] font-medium text-slate-500 uppercase mb-1">Username (для истории)</label>
                <input 
                  type="text" 
                  value={activeChannel.config.channelUsername || ''}
                  onChange={e => onUpdateConfig(activeChannel.id, { channelUsername: e.target.value })}
                  placeholder="durov"
                  className="w-full bg-slate-900 border border-slate-700 rounded p-1.5 text-xs text-white focus:border-blue-500 outline-none"
                />
             </div>

             {/* Controls */}
             <div className="space-y-3">
                {/* Auto Toggle */}
                <div className="flex items-center justify-between bg-slate-800 p-3 rounded border border-slate-700">
                  <div className="flex flex-col">
                    <span className="text-sm font-medium">Авто-Режим</span>
                    <span className="text-[10px] text-slate-400">
                      {getAutoStatusText(activeChannel)}
                    </span>
                  </div>
                  <button
                    onClick={() => onToggleAuto(activeChannel.id)}
                    className={`relative inline-flex h-5 w-10 items-center transition-colors rounded-full focus:outline-none ${
                      activeChannel.isAutoPosting ? 'bg-green-600' : 'bg-slate-600'
                    }`}
                  >
                    <span className={`${activeChannel.isAutoPosting ? 'translate-x-5' : 'translate-x-1'} inline-block h-3 w-3 transform rounded-full bg-white transition-transform`} />
                  </button>
                </div>

                {/* News Toggle */}
                <div className="flex items-center justify-between bg-slate-800 p-3 rounded border border-slate-700">
                  <div className="flex flex-col">
                    <span className="text-sm font-medium flex items-center gap-1">
                       Поиск Новостей
                       <span className="bg-blue-600 text-[9px] px-1 rounded text-white">BETA</span>
                    </span>
                    <span className="text-[10px] text-slate-400">
                       Google Search Grounding
                    </span>
                  </div>
                  <button
                    onClick={() => onToggleNews(activeChannel.id)}
                    className={`relative inline-flex h-5 w-10 items-center transition-colors rounded-full focus:outline-none ${
                      activeChannel.config.enableNews ? 'bg-blue-600' : 'bg-slate-600'
                    }`}
                  >
                    <span className={`${activeChannel.config.enableNews ? 'translate-x-5' : 'translate-x-1'} inline-block h-3 w-3 transform rounded-full bg-white transition-transform`} />
                  </button>
                </div>

                <button
                  onClick={() => onManualPost(activeChannel.id)}
                  className="w-full py-2 bg-slate-700 hover:bg-slate-600 border border-slate-600 rounded text-sm font-medium transition-all"
                >
                  Сгенерировать сейчас
                </button>
             </div>
          </div>

          {/* Logs */}
          <div className="flex-1 overflow-hidden flex flex-col min-h-0 bg-[#050a10]">
            <div className="p-3 bg-slate-900 border-b border-slate-800">
              <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider font-mono">
                System Logs ({activeChannel.persona.name.split(' ')[0]})
              </h3>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-1 font-mono text-[10px] text-green-500/80">
              {state.globalLogs
                .filter(l => !l.channelName || l.channelName === 'SYSTEM' || l.channelName === activeChannel.persona.name)
                .map((log) => (
                <div key={log.id} className="flex gap-2 border-l border-slate-800 pl-2 opacity-80">
                  <span className="text-slate-600 shrink-0">{format(log.timestamp, 'HH:mm')}</span>
                  <span className={`${log.level === 'error' ? 'text-red-500' : 'text-slate-400'}`}>
                    {log.channelName && log.channelName !== activeChannel.persona.name && <span className="text-slate-600">[{log.channelName}] </span>}
                    {log.message}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : (
        <div className="flex-1 flex items-center justify-center text-slate-500 text-sm p-6 text-center">
          Выберите канал слева или создайте новый, чтобы начать управление.
        </div>
      )}

      {/* BACKUP CONTROLS - FIXED AT BOTTOM */}
      <div className="p-2 border-t border-slate-800 bg-slate-900 flex gap-2">
         <button onClick={handleExport} className="flex-1 bg-slate-800 hover:bg-slate-700 text-xs text-slate-400 py-2 rounded border border-slate-700">
            Скачать Backup
         </button>
         <button onClick={handleImportClick} className="flex-1 bg-slate-800 hover:bg-slate-700 text-xs text-slate-400 py-2 rounded border border-slate-700">
            Загрузить Backup
         </button>
         <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileChange} 
            className="hidden" 
            accept=".json"
         />
      </div>
    </div>
  );
};

export default ControlPanel;