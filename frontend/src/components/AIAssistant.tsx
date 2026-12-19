import { useState, useRef, useEffect, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Send, Sparkles, X } from 'lucide-react';
import { useAIAssistant } from '../hooks/useAIAssistant';
import { useLanguage } from '../i18n/LanguageContext';
import { useAssistantContext } from '../AssistantContext';
import styles from './AIAssistant.module.css';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  suggestedPath?: string;
  data?: Record<string, unknown>;
  isError?: boolean;
}

export default function AIAssistant() {
  const assistant = useAssistantContext();
  const [localOpen, setLocalOpen] = useState(false);
  const open = assistant ? assistant.open : localOpen;
  const setOpen = assistant ? assistant.setOpen : setLocalOpen;
  const [input, setInput] = useState('');
  const { sendQuery, loading, error } = useAIAssistant();
  const { t, lang } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingQueryRef = useRef(false);
  const prevErrorRef = useRef<string | null>(null);

  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', content: t.aiAssistant.greeting },
  ]);

  // Ustaw początkową wiadomość po zmianie języka
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].role === 'assistant' && !prev[0].isError) {
        return [{ role: 'assistant', content: t.aiAssistant.greeting }];
      }
      return prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  // Auto-scroll do najnowszej wiadomości
  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, loading]);

  // Focus input po otwarciu
  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus();
    }
  }, [open]);

  // Dodaj komunikat błędu do czatu gdy pojawi się nowy błąd po wysłaniu zapytania
  useEffect(() => {
    if (error && error !== prevErrorRef.current && pendingQueryRef.current) {
      prevErrorRef.current = error;
      pendingQueryRef.current = false;
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: error,
          isError: true,
        },
      ]);
    }
  }, [error]);

  const handleSubmit = useCallback(async () => {
    const q = input.trim();
    if (!q || loading) return;

    setInput('');
    setMessages((prev) => [...prev, { role: 'user', content: q }]);
    pendingQueryRef.current = true;

    const result = await sendQuery(q, {
      currentPage: location.pathname,
    });

    if (result) {
      pendingQueryRef.current = false;
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: result.answer,
          suggestedPath: result.suggestedPath,
          data: result.data,
        },
      ]);
    }
  }, [input, loading, sendQuery, location.pathname]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSubmit();
      }
    },
    [handleSubmit],
  );

  const handleSuggestionClick = useCallback(
    (path: string) => {
      navigate(path);
      setOpen(false);
    },
    [navigate, setOpen],
  );

  return (
    <div className={styles.wrapper}>
      {open && (
        <div
          className={styles.panel}
          role="dialog"
          aria-label={`${t.aiAssistant.cityAssistant} Smart Mysłowice`}
        >
          <div className={styles.header}>
            <span className={styles.headerIcon} aria-hidden="true">
              <Sparkles size={17} strokeWidth={2} />
            </span>
            <div className={styles.headerText}>
              <span className={styles.headerTitle}>{t.aiAssistant.cityAssistant}</span>
              <span className={styles.headerSub}>Smart Mysłowice</span>
            </div>
          </div>

          <div className={styles.messages} ref={listRef}>
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`${styles.bubble} ${msg.role === 'user' ? styles.userBubble : styles.assistantBubble} ${msg.isError ? styles.errorBubble : ''}`}
                role="region"
                aria-label={msg.role === 'user' ? t.aiAssistant.userMessage : t.aiAssistant.assistantMessage}
              >
                <div className={styles.bubbleContent}>{msg.content}</div>
                {msg.role === 'assistant' && msg.suggestedPath && (
                  <button
                    type="button"
                    className={styles.suggestedLink}
                    onClick={() => handleSuggestionClick(msg.suggestedPath!)}
                    aria-label={`${t.aiAssistant.goToPage}: ${msg.suggestedPath}`}
                  >
                    <span>{t.aiAssistant.showDetails}</span>
                    <ArrowRight size={13} strokeWidth={2} aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
            {loading && (
              <div
                className={`${styles.bubble} ${styles.assistantBubble}`}
                aria-label={t.aiAssistant.typing}
              >
                <div className={styles.typing}>
                  <span className={styles.typingDot} />
                  <span className={styles.typingDot} />
                  <span className={styles.typingDot} />
                </div>
              </div>
            )}
          </div>

          <div className={styles.inputRow}>
            <input
              ref={inputRef}
              className={styles.input}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t.aiAssistant.placeholder}
              maxLength={500}
              disabled={loading}
              aria-label={t.aiAssistant.placeholder}
            />
            <button
              type="button"
              className={styles.sendBtn}
              onClick={handleSubmit}
              disabled={!input.trim() || loading}
              aria-label={t.aiAssistant.send}
            >
              <Send size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {!assistant && (
        <button
          type="button"
          className={`${styles.toggle} ${open ? styles.toggleActive : ''}`}
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? t.aiAssistant.close : t.aiAssistant.open}
          title={open ? t.aiAssistant.close : t.aiAssistant.title}
        >
          {open ? (
            <X size={19} strokeWidth={2.2} aria-hidden="true" />
          ) : (
            <Sparkles size={19} strokeWidth={2} aria-hidden="true" />
          )}
          {!open && <span className={styles.toggleLabel}>{t.aiAssistant.title}</span>}
        </button>
      )}
    </div>
  );
}
