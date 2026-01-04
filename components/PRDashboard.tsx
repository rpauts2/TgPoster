import React, { useState } from 'react';
import { ChannelPersona } from '../types';
import { analyzeChannelSuitability, generateWittyComment, generateReply } from '../services/geminiService';

interface PRDashboardProps {
  persona: ChannelPersona;
}

const PRDashboard: React.FC<PRDashboardProps> = ({ persona }) => {
  const [activeTab, setActiveTab] = useState<'scout' | 'comment' | 'reply'>('scout');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);

  const handleAction = async () => {
    if (!input.trim()) return;
    setLoading(true);
    setResult(null);

    try {
      if (activeTab === 'scout') {
        const res = await analyzeChannelSuitability(persona, input);
        setResult(res);
      } else if (activeTab === 'comment') {
        const res = await generateWittyComment(persona, input);
        setResult(res);
      } else if (activeTab === 'reply') {
        const res = await generateReply(persona, input);
        setResult({ text: res });
      }
    } catch (e) {
      console.error(e);
      alert("Ошибка AI. Попробуйте еще раз.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#0f172a] text-slate-200 overflow-hidden">
      {/* Header */}
      <div className="p-6 border-b border-slate-700 bg-slate-900 shadow-md">
        <h1 className="text-2xl font-bold text-white flex items-center gap-3">
          <span className="text-3xl">🕵️‍♂️</span> PR-Менеджер
        </h1>
        <p className="text-slate-400 text-sm mt-1">
          ИИ-помощник для продвижения канала <span className="text-white font-bold" style={{ color: persona.accentColor }}>{persona.name}</span>
        </p>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar Tabs */}
        <div className="w-48 bg-slate-900 border-r border-slate-700 p-4 space-y-2">
           <button 
             onClick={() => { setActiveTab('scout'); setInput(''); setResult(null); }}
             className={`w-full text-left px-4 py-3 rounded transition-all ${activeTab === 'scout' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:bg-slate-800'}`}
           >
             <div className="text-lg mb-1">📡</div>
             <div className="text-xs font-bold uppercase tracking-wider">Разведчик</div>
             <div className="text-[10px] opacity-70">Анализ площадок</div>
           </button>

           <button 
             onClick={() => { setActiveTab('comment'); setInput(''); setResult(null); }}
             className={`w-full text-left px-4 py-3 rounded transition-all ${activeTab === 'comment' ? 'bg-purple-600 text-white shadow' : 'text-slate-400 hover:bg-slate-800'}`}
           >
             <div className="text-lg mb-1">💬</div>
             <div className="text-xs font-bold uppercase tracking-wider">Нативный Коммент</div>
             <div className="text-[10px] opacity-70">Байт на профиль</div>
           </button>

           <button 
             onClick={() => { setActiveTab('reply'); setInput(''); setResult(null); }}
             className={`w-full text-left px-4 py-3 rounded transition-all ${activeTab === 'reply' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:bg-slate-800'}`}
           >
             <div className="text-lg mb-1">🤖</div>
             <div className="text-xs font-bold uppercase tracking-wider">Авто-Ответчик</div>
             <div className="text-[10px] opacity-70">Генератор ответов</div>
           </button>
        </div>

        {/* Work Area */}
        <div className="flex-1 p-8 overflow-y-auto bg-[#0b1120]">
           <div className="max-w-2xl mx-auto">
              
              {/* Input Section */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-slate-300 mb-2 uppercase tracking-wide">
                  {activeTab === 'scout' && "Вставьте описание канала / чата:"}
                  {activeTab === 'comment' && "Вставьте текст поста конкурента:"}
                  {activeTab === 'reply' && "Входящее сообщение:"}
                </label>
                <textarea
                  className="w-full h-32 bg-slate-800 border border-slate-600 rounded-lg p-3 text-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none transition-all placeholder-slate-500"
                  placeholder={
                    activeTab === 'scout' ? "Например: Канал про криптовалюты, мемы и успешный успех..." :
                    activeTab === 'comment' ? "Текст поста, который нужно прокомментировать..." :
                    "Привет, сколько стоит реклама?"
                  }
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                />
                <button
                  onClick={handleAction}
                  disabled={loading || !input.trim()}
                  className={`mt-3 w-full py-3 rounded-lg font-bold text-white shadow-lg transition-transform active:scale-95 flex items-center justify-center gap-2 ${
                    loading ? 'bg-slate-700 cursor-not-allowed' : 
                    activeTab === 'scout' ? 'bg-blue-600 hover:bg-blue-500' :
                    activeTab === 'comment' ? 'bg-purple-600 hover:bg-purple-500' :
                    'bg-emerald-600 hover:bg-emerald-500'
                  }`}
                >
                  {loading ? (
                    <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div> Анализ...</>
                  ) : (
                    <>Сгенерировать</>
                  )}
                </button>
              </div>

              {/* Result Section */}
              {result && (
                <div className="animate-fade-in bg-slate-800 border border-slate-700 rounded-xl overflow-hidden shadow-2xl">
                   
                   {/* SCOUT RESULT */}
                   {activeTab === 'scout' && (
                     <div className="p-6">
                        <div className="flex items-center justify-between mb-4">
                           <h3 className="text-lg font-bold">Вердикт ИИ</h3>
                           <div className={`px-3 py-1 rounded font-bold ${result.score > 70 ? 'bg-green-500/20 text-green-400' : result.score > 40 ? 'bg-yellow-500/20 text-yellow-400' : 'bg-red-500/20 text-red-400'}`}>
                              Совместимость: {result.score}%
                           </div>
                        </div>
                        <p className="text-slate-300 leading-relaxed">{result.reasoning}</p>
                     </div>
                   )}

                   {/* COMMENT RESULT */}
                   {activeTab === 'comment' && (
                     <div className="p-0">
                        <div className="bg-slate-900/50 p-4 border-b border-slate-700">
                           <h3 className="text-xs font-bold text-slate-500 uppercase">Стратегия</h3>
                           <p className="text-sm text-slate-400 mt-1">{result.strategy}</p>
                        </div>
                        <div className="p-6">
                           <h3 className="text-xs font-bold text-slate-500 uppercase mb-2">Готовый комментарий (Копируй и отправляй)</h3>
                           <div className="bg-[#182533] p-4 rounded-lg text-white font-medium border-l-4 border-purple-500 relative group cursor-pointer" onClick={() => navigator.clipboard.writeText(result.comment)}>
                              {result.comment}
                              <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 bg-black/50 text-white text-[10px] px-2 py-1 rounded transition-opacity">
                                Нажми чтобы скопировать
                              </div>
                           </div>
                        </div>
                     </div>
                   )}

                   {/* REPLY RESULT */}
                   {activeTab === 'reply' && (
                     <div className="p-6">
                        <h3 className="text-xs font-bold text-slate-500 uppercase mb-2">Ответ</h3>
                        <div className="bg-[#182533] p-4 rounded-lg text-white font-medium border-l-4 border-emerald-500 relative group cursor-pointer" onClick={() => navigator.clipboard.writeText(result.text)}>
                              {result.text}
                              <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 bg-black/50 text-white text-[10px] px-2 py-1 rounded transition-opacity">
                                Нажми чтобы скопировать
                              </div>
                        </div>
                     </div>
                   )}
                </div>
              )}
           </div>
        </div>
      </div>
    </div>
  );
};

export default PRDashboard;