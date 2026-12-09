import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DiscoveryCircle } from '../../services/collectionsCirclesService';
import {
  MentionSuggestion,
  recordRecentMention,
  searchMentionSuggestions,
} from '../../services/mentionsService';
import { DemoRegisteredUser } from '../../services/visitorAuthService';

interface MentionInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  onMentionedUsersChange?: (userIds: string[]) => void;
  placeholder?: string;
  maxLength?: number;
  multiline?: boolean;
  rows?: number;
  disabled?: boolean;
  placeId?: string;
  circle?: DiscoveryCircle | null;
  currentUser?: DemoRegisteredUser | null;
  inputClassName?: string;
  ariaLabel?: string;
  inputRefExternal?: React.RefObject<HTMLInputElement | HTMLTextAreaElement | null>;
}

interface ActiveMentionToken {
  startIndex: number;
  endIndex: number;
  query: string;
}

function detectMentionToken(text: string, caretIndex: number): ActiveMentionToken | null {
  const beforeCaret = text.slice(0, caretIndex);
  const match = beforeCaret.match(/(^|\s)@([a-zA-Z0-9._\s]{0,24})$/);
  if (!match) return null;
  const atOffset = beforeCaret.lastIndexOf('@');
  if (atOffset < 0) return null;
  const query = beforeCaret.slice(atOffset + 1);
  if (query.includes('\n')) return null;
  // Evitar mantener abierto cuando ya hay dos espacios seguidos
  if (query.includes('  ')) return null;
  return {
    startIndex: atOffset,
    endIndex: caretIndex,
    query,
  };
}

export const MentionInput: React.FC<MentionInputProps> = ({
  value,
  onChange,
  onMentionedUsersChange,
  placeholder,
  maxLength = 500,
  multiline = false,
  rows = 2,
  disabled = false,
  placeId,
  circle,
  currentUser,
  inputClassName = '',
  ariaLabel,
  inputRefExternal,
}) => {
  const localRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [caretPos, setCaretPos] = useState(0);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedUserIdsMap, setSelectedUserIdsMap] = useState<Record<string, string>>({});

  const activeToken = useMemo(() => {
    if (!popoverOpen) return null;
    return detectMentionToken(value, caretPos);
  }, [popoverOpen, value, caretPos]);

  const suggestions: MentionSuggestion[] = useMemo(() => {
    if (!activeToken) return [];
    return searchMentionSuggestions({
      query: activeToken.query,
      placeId,
      circle,
      currentUser,
      limit: 6,
    });
  }, [activeToken, placeId, circle, currentUser]);

  useEffect(() => {
    setActiveIndex(0);
  }, [suggestions.length, activeToken?.query]);

  // Recalcular menciones presentes en el texto actual
  useEffect(() => {
    if (!onMentionedUsersChange) return;
    const handles = Array.from(
      new Set((value.match(/@([a-zA-Z0-9._]{2,24})/g) || []).map((m) => m.slice(1).toLowerCase()))
    );
    const ids = handles
      .map((handle) => selectedUserIdsMap[handle] || handle)
      .filter(Boolean);
    onMentionedUsersChange(ids);
  }, [value, selectedUserIdsMap, onMentionedUsersChange]);

  const setRef = (node: HTMLInputElement | HTMLTextAreaElement | null) => {
    localRef.current = node;
    if (inputRefExternal && 'current' in inputRefExternal) {
      (inputRefExternal as React.MutableRefObject<HTMLInputElement | HTMLTextAreaElement | null>).current =
        node;
    }
  };

  const handleSelectSuggestion = (suggestion: MentionSuggestion) => {
    if (!activeToken) return;
    const before = value.slice(0, activeToken.startIndex);
    const after = value.slice(activeToken.endIndex);
    const inserted = `@${suggestion.username} `;
    const nextValue = `${before}${inserted}${after}`;

    recordRecentMention(suggestion.userId);
    setSelectedUserIdsMap((prev) => ({
      ...prev,
      [suggestion.username.toLowerCase()]: suggestion.userId,
    }));

    onChange(nextValue);
    setPopoverOpen(false);
    const nextCaret = before.length + inserted.length;
    setCaretPos(nextCaret);
    window.requestAnimationFrame(() => {
      const el = localRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange?.(nextCaret, nextCaret);
      }
    });
  };

  const handleTextChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const nextVal = e.target.value;
    const nextCaret = e.target.selectionStart ?? nextVal.length;
    setCaretPos(nextCaret);
    onChange(nextVal);
    const token = detectMentionToken(nextVal, nextCaret);
    setPopoverOpen(Boolean(token));
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    if (!popoverOpen || suggestions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      const target = suggestions[activeIndex] || suggestions[0];
      if (target) handleSelectSuggestion(target);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setPopoverOpen(false);
    }
  };

  return (
    <div className="relative flex-1 min-w-0">
      {popoverOpen && suggestions.length > 0 && (
        <div
          role="listbox"
          aria-label="Sugerencias de menciones"
          className="absolute left-0 right-0 bottom-full mb-1.5 z-50 bg-white border border-[#E4E4E7] rounded-2xl shadow-xl overflow-hidden max-h-52 overflow-y-auto"
        >
          <div className="px-3 py-1.5 bg-[#F7F7F8] border-b border-[#E4E4E7] flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#5E5E66]">
              {circle?.visibility === 'private'
                ? 'Miembros del círculo privado'
                : 'Mencionar usuario autorizado'}
            </span>
            <span className="font-mono text-[10px] text-[#5E5E66]">@usuario o nombre</span>
          </div>
          {suggestions.map((item, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={item.userId}
                type="button"
                role="option"
                aria-selected={active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelectSuggestion(item);
                }}
                className={`w-full px-3 py-2 flex items-center gap-2.5 text-left transition-colors ${
                  active ? 'bg-[#FFF0F1]' : 'hover:bg-[#F7F7F8]'
                }`}
              >
                <span className="w-7 h-7 rounded-full bg-[#121214] text-white font-headline text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                  {item.avatarText}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-headline text-[12.5px] font-bold text-[#121214] truncate">
                    {item.displayName}{' '}
                    <span className="font-body font-medium text-[#BE1F23]">
                      @{item.username}
                    </span>
                  </p>
                  <p className="font-body text-[10.5px] text-[#5E5E66] truncate">
                    {item.reasonLabel}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {multiline ? (
        <textarea
          ref={setRef as React.Ref<HTMLTextAreaElement>}
          value={value}
          rows={rows}
          maxLength={maxLength}
          disabled={disabled}
          onChange={handleTextChange}
          onKeyDown={handleKeyDown}
          onBlur={() => window.setTimeout(() => setPopoverOpen(false), 120)}
          placeholder={placeholder}
          aria-label={ariaLabel}
          className={inputClassName}
        />
      ) : (
        <input
          ref={setRef as React.Ref<HTMLInputElement>}
          type="text"
          value={value}
          maxLength={maxLength}
          disabled={disabled}
          onChange={handleTextChange}
          onKeyDown={handleKeyDown}
          onBlur={() => window.setTimeout(() => setPopoverOpen(false), 120)}
          placeholder={placeholder}
          aria-label={ariaLabel}
          className={inputClassName}
        />
      )}
    </div>
  );
};
