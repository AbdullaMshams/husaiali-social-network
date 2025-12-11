'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import type { ChatListItemProps } from '../types';
import { getGroupInitials, formatMessageTime } from '../types';

const API_BASE = 'http://localhost:8082';

export default function ChatListItem({ chat, isSelected, onSelect }: ChatListItemProps) {
  const isGroup = chat.chatType === 'group';
  const displayTitle = isGroup ? chat.title : (chat as any).title;
  const lastMessage = chat.last_message || 'No messages yet';
  const lastMessageTime = chat.last_message_time;

  // Get avatar info
  const avatarUrl = isGroup
    ? (chat as any).logo_image
      ? `${API_BASE}${(chat as any).logo_image}`
      : null
    : (chat as any).avatar
      ? `${API_BASE}${(chat as any).avatar}`
      : null;

  const initials = isGroup
    ? getGroupInitials(displayTitle)
    : `${(chat as any).first_name?.charAt(0) || ''}${(chat as any).last_name?.charAt(0) || ''}`.toUpperCase();

  return (
    <button
      onClick={() => onSelect(chat.id, chat.chatType)}
      className={`
        w-full p-3 flex items-center gap-3 border-2 border-border rounded-base
        transition-all cursor-pointer text-left
        ${isSelected
          ? 'bg-main text-[var(--main-foreground)] shadow-[4px_4px_0px_0px_rgba(0,0,0,0.3)]'
          : 'bg-background hover:bg-secondary-background hover:translate-x-0.5 hover:translate-y-0.5'
        }
      `}
    >
      <Avatar className="w-12 h-12 border-2 border-border flex-shrink-0">
        {avatarUrl ? (
          <AvatarImage src={avatarUrl} alt={displayTitle} />
        ) : null}
        <AvatarFallback className={`font-heading text-base ${isSelected ? 'bg-background text-[var(--text)]' : 'bg-main text-[var(--main-foreground)]'}`}>
          {initials}
        </AvatarFallback>
      </Avatar>

      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span className={`font-heading truncate ${isSelected ? 'text-[var(--main-foreground)]' : 'text-[var(--text)]'}`}>
            {displayTitle}
          </span>
          {lastMessageTime && (
            <span className={`text-xs font-base flex-shrink-0 ${isSelected ? 'text-[var(--main-foreground)]/70' : 'text-[var(--text-secondary)]'}`}>
              {formatMessageTime(lastMessageTime)}
            </span>
          )}
        </div>
        <p className={`text-sm font-base truncate ${isSelected ? 'text-[var(--main-foreground)]/80' : 'text-[var(--text-secondary)]'}`}>
          {lastMessage}
        </p>
        <div className="flex items-center gap-2 mt-1">
          <span className={`
            text-xs px-2 py-0.5 rounded-base border border-border font-base
            ${isGroup
              ? (isSelected ? 'bg-background text-[var(--text)]' : 'bg-accent text-[var(--text)]')
              : (isSelected ? 'bg-background text-[var(--text)]' : 'bg-secondary-background text-[var(--text)]')
            }
          `}>
            {isGroup ? 'Group' : 'Private'}
          </span>
        </div>
      </div>
    </button>
  );
}
