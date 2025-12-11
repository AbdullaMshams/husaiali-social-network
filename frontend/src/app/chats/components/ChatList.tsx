'use client';

import ChatListItem from './ChatListItem';
import type { ChatListProps, ChatTab } from '../types';

const tabs: { value: ChatTab; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'groups', label: 'Groups' },
  { value: 'private', label: 'Private' },
];

export default function ChatList({
  chats,
  selectedChatId,
  activeTab,
  isConnected,
  onSelectChat,
  onTabChange,
}: ChatListProps) {
  return (
    <div className="h-full border-r-2 border-border bg-background flex flex-col overflow-hidden">
      {/* Header */}
      <div className="p-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-heading text-[var(--text)]">Chats</h1>
          <div className="flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-main' : 'bg-red-500'}`}></div>
            <span className="text-xs font-base text-[var(--text-secondary)]">
              {isConnected ? 'Connected' : 'Disconnected'}
            </span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="px-4 pb-4">
        <div className="flex gap-1 p-1 bg-main border-2 border-border rounded-base">
          {tabs.map((tab) => (
            <button
              key={tab.value}
              onClick={() => onTabChange(tab.value)}
              className={`
                flex-1 px-4 py-2 rounded-base font-heading text-sm transition-all
                ${activeTab === tab.value
                  ? 'bg-background text-[var(--text)] border-2 border-border shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)]'
                  : 'text-[var(--main-foreground)] hover:bg-background/20 border-2 border-transparent'
                }
              `}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Chat List */}
      <div className="flex-1 overflow-y-auto px-4 pb-4">
        <div className="space-y-2">
          {chats.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-[var(--text-secondary)] font-base text-sm">No chats found</p>
            </div>
          ) : (
            chats.map((chat) => (
              <ChatListItem
                key={`${chat.chatType}-${chat.id}`}
                chat={chat}
                isSelected={selectedChatId === chat.id}
                onSelect={onSelectChat}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
