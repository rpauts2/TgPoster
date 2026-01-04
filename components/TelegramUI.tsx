import React, { useEffect, useRef } from 'react';
import { ChannelPersona, Post } from '../types';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';

interface TelegramUIProps {
  persona: ChannelPersona;
  posts: Post[];
  isLoading: boolean;
  statusMessage: string;
}

const TelegramUI: React.FC<TelegramUIProps> = ({ persona, posts, isLoading, statusMessage }) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new posts arrive
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [posts, isLoading, statusMessage]);

  return (
    <div className="flex flex-col h-full bg-[#0e1621] border-l border-r border-[#17212b] max-w-xl w-full mx-auto shadow-2xl relative overflow-hidden">
      {/* Header */}
      <div className="flex items-center p-3 bg-[#17212b] border-b border-[#0e1621] z-10 shadow-sm shrink-0">
        <div 
          className="w-10 h-10 rounded-full flex items-center justify-center text-xl font-bold mr-3 shrink-0"
          style={{ backgroundColor: persona.accentColor }}
        >
          {persona.avatarEmoji}
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="font-semibold text-white truncate text-sm md:text-base leading-tight">
            {persona.name}
          </h2>
          <p className="text-[#7c8b9d] text-xs truncate">
            {posts.length} подписчиков
          </p>
        </div>
      </div>

      {/* Messages Area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-2 md:p-4 space-y-3 bg-[#0e1621]">
        {/* Intro System Message */}
        <div className="flex justify-center my-4">
          <div className="bg-[#182533] text-[#7c8b9d] text-xs px-3 py-1 rounded-full">
            Канал создан сегодня
          </div>
        </div>

        {posts.map((post) => (
          <div key={post.id} className="flex flex-col items-start w-full max-w-[90%] md:max-w-[85%] bg-[#182533] rounded-tl-lg rounded-tr-lg rounded-br-lg p-2 md:p-3 relative group">
            
            {/* Image (if exists) */}
            {post.imageUrl && (
              <div className="w-full mb-2 overflow-hidden rounded-md">
                <img 
                  src={post.imageUrl} 
                  alt="Post visual" 
                  className="w-full h-auto object-cover max-h-64 md:max-h-80"
                  loading="lazy"
                />
              </div>
            )}

            {/* Content */}
            <div className="text-white text-sm md:text-base whitespace-pre-wrap break-words leading-relaxed">
              {post.content}
            </div>

            {/* Metadata Footer */}
            <div className="flex items-center justify-end w-full mt-1 gap-1.5 select-none">
              <span className="text-[#5d6b7b] text-[11px]">
                {post.views}
              </span>
              <svg className="w-3 h-3 text-[#5d6b7b]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg>
              <span className="text-[#5d6b7b] text-[11px] ml-1">
                {format(post.timestamp, 'HH:mm')}
              </span>
            </div>
          </div>
        ))}
        
        {/* Typing Indicator */}
        {isLoading && (
          <div className="flex items-center gap-1 ml-2 text-[#7c8b9d] text-xs italic animate-pulse">
            <span className="w-1.5 h-1.5 bg-[#7c8b9d] rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
            <span className="w-1.5 h-1.5 bg-[#7c8b9d] rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
            <span className="w-1.5 h-1.5 bg-[#7c8b9d] rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
            <span className="ml-1">{statusMessage}</span>
          </div>
        )}
        
        <div className="h-4" /> {/* Bottom spacer */}
      </div>

      {/* Input Area (Mock) */}
      <div className="p-2 bg-[#17212b] flex items-center gap-2 border-t border-[#0e1621] shrink-0">
         <div className="w-full h-10 bg-[#0e1621] rounded-lg border border-[#0e1621] flex items-center px-4 text-[#536171] text-sm cursor-not-allowed">
            Публикация недоступна (только Админ)
         </div>
         <div className="w-10 h-10 rounded-full bg-[#182533] flex items-center justify-center text-[#536171]">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"></path></svg>
         </div>
      </div>
    </div>
  );
};

export default TelegramUI;