import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  Sparkles,
  Send,
  RotateCcw,
  ImagePlus,
  X,
  AlertCircle
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { UserProfile } from '../types';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  imageUrl?: string;
}

interface TaniaChatProps {
  profile: UserProfile | null;
}

const DAILY_LIMIT = 15;
const SUBJECT_OPTIONS = [
  'Toutes matières',
  'Mathématiques',
  'Physique-Chimie',
  'SVT',
  'Philosophie',
  'Français',
  'Histoire-Géographie',
  'Anglais'
];

function readAndCompressImage(file: File, maxSide = 1280, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Lecture du fichier impossible.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const width = img.naturalWidth || img.width;
        const height = img.naturalHeight || img.height;
        if (!width || !height) {
          resolve(dataUrl);
          return;
        }
        const scale = Math.min(1, maxSide / Math.max(width, height));
        const targetW = Math.round(width * scale);
        const targetH = Math.round(height * scale);

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function TaniaChat({ profile }: TaniaChatProps) {
  const serie = profile?.serie || 'S1';
  const firstName = profile?.first_name || 'Élève';

  const [subject, setSubject] = useState<string>('Toutes matières');
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      role: 'assistant',
      content: `Bonjour **${firstName}** ! Je suis **Tania**, ta tutrice IA pour le Baccalauréat (**Série ${serie}**).\n\nPose-moi une question sur un cours, demande-moi une méthode ou envoie une **photo d'exercice ou de cahier** sur laquelle tu bloques.`
    }
  ]);
  const [input, setInput] = useState('');
  const [selectedImageBase64, setSelectedImageBase64] = useState<string | null>(null);
  const [selectedImageName, setSelectedImageName] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [remainingQuestions, setRemainingQuestions] = useState<number>(DAILY_LIMIT);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0].id === 'welcome'
        ? [
            {
              id: 'welcome',
              role: 'assistant',
              content: `Bonjour **${firstName}** ! Je suis **Tania**, ta tutrice IA pour le Baccalauréat (**Série ${serie}**).\n\nPose-moi une question sur un cours, demande-moi une méthode ou envoie une **photo d'exercice ou de cahier** sur laquelle tu bloques.`
            }
          ]
        : prev
    );
  }, [firstName, serie]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleResetChat = () => {
    setErrorMsg(null);
    setSelectedImageBase64(null);
    setSelectedImageName(null);
    setInput('');
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        role: 'assistant',
        content: `Nouvelle discussion ouverte pour la **Série ${serie}**. Sur quel chapitre ou exercice veux-tu qu'on travaille ?`
      }
    ]);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const compressed = await readAndCompressImage(file);
      setSelectedImageBase64(compressed);
      setSelectedImageName(file.name);
    } catch {
      setErrorMsg("Impossible de lire ou compresser l'image sélectionnée.");
    } finally {
      e.target.value = '';
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = input.trim();
    if ((!trimmed && !selectedImageBase64) || sending) return;

    if (remainingQuestions <= 0) {
      setErrorMsg('Tu as atteint ta limite quotidienne de questions avec Tania.');
      return;
    }

    setErrorMsg(null);
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed || 'Analyse cette photo d’exercice et aide-moi étape par étape.',
      imageUrl: selectedImageBase64 || undefined
    };

    const nextHistory = [...messages.filter((m) => m.id !== 'welcome'), userMessage];
    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    const imageToSend = selectedImageBase64;
    setSelectedImageBase64(null);
    setSelectedImageName(null);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    setSending(true);

    try {
      const { data, error } = await supabase.functions.invoke('tania-api', {
        body: {
          serie,
          subject: subject === 'Toutes matières' ? undefined : subject,
          message: userMessage.content,
          imageBase64: imageToSend || undefined,
          history: nextHistory.slice(-8).map((m) => ({
            role: m.role,
            content: m.content
          }))
        }
      });

      if (error) {
        throw new Error(error.message || 'Erreur lors de l’appel à Tania.');
      }

      const replyText =
        data?.reply ||
        data?.answer ||
        data?.message ||
        "Je n'ai pas pu générer de réponse pour le moment.";

      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: String(replyText)
        }
      ]);

      if (typeof data?.remaining === 'number') {
        setRemainingQuestions(Math.max(0, data.remaining));
      } else {
        setRemainingQuestions((prev) => Math.max(0, prev - 1));
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible de joindre Tania pour le moment.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-[calc(100dvh-36px)] sm:h-[78vh] min-h-[520px] bg-slate-950 sm:bg-slate-900/60 sm:border sm:border-slate-800 sm:rounded-2xl overflow-hidden">
      <div className="shrink-0 px-3.5 py-2.5 bg-slate-950/95 border-b border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-full bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="font-bold text-white text-sm truncate">Tania — Tutrice IA</h1>
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              Série {serie} • {remainingQuestions} questions restantes
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <select
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            aria-label="Filtrer par matière"
            className="bg-slate-900 border border-slate-700 text-slate-200 rounded-xl px-2 py-1.5 text-xs max-w-[125px] sm:max-w-none"
          >
            {SUBJECT_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleResetChat}
            title="Nouvelle discussion"
            className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-4">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                  isUser
                    ? 'bg-emerald-600 text-white rounded-br-md'
                    : 'bg-slate-900 border border-slate-800 text-slate-100 rounded-bl-md'
                }`}
              >
                {!isUser && (
                  <p className="text-[11px] font-semibold text-emerald-400 mb-1">
                    Tania • IA
                  </p>
                )}

                {msg.imageUrl && (
                  <img
                    src={msg.imageUrl}
                    alt="Aperçu joint"
                    className="mb-2.5 max-h-52 w-auto rounded-xl border border-white/15 object-contain"
                  />
                )}

                {isUser ? (
                  <p className="whitespace-pre-line">{msg.content}</p>
                ) : (
                  <div className="space-y-2 [&_p]:leading-relaxed [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-1 [&_strong]:text-white [&_h1]:text-base [&_h1]:font-bold [&_h2]:text-sm [&_h2]:font-bold [&_h3]:text-sm [&_h3]:font-semibold">
                    <ReactMarkdown>{msg.content}</ReactMarkdown>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {sending && (
          <div className="flex justify-start">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl rounded-bl-md px-4 py-3 text-xs text-slate-400 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Tania réfléchit...</span>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 bg-red-950/60 border border-red-800/70 text-red-200 rounded-xl p-3 text-xs">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {selectedImageBase64 && (
        <div className="shrink-0 px-3.5 py-2 bg-slate-900/95 border-t border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={selectedImageBase64}
              alt="Photo prête à envoyer"
              className="w-11 h-11 rounded-lg object-cover border border-slate-700 shrink-0"
            />
            <span className="text-xs text-slate-300 truncate">
              {selectedImageName || 'Photo jointe'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedImageBase64(null);
              setSelectedImageName(null);
            }}
            aria-label="Retirer la photo"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <form
        onSubmit={handleSend}
        className="shrink-0 px-3 py-2.5 bg-slate-950 border-t border-slate-800 flex items-end gap-2"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={sending}
          title="Envoyer une photo"
          className="w-10 h-10 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-emerald-400 flex items-center justify-center shrink-0 transition disabled:opacity-50"
        >
          <ImagePlus className="w-4 h-4" />
        </button>

        <textarea
          ref={textareaRef}
          rows={1}
          value={input}
          onChange={handleTextareaChange}
          onKeyDown={handleKeyDown}
          placeholder="Pose ta question à Tania..."
          disabled={sending}
          className="flex-1 min-w-0 bg-slate-900 border border-slate-700 focus:border-emerald-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 resize-none leading-snug"
        />

        <button
          type="submit"
          disabled={sending || (!input.trim() && !selectedImageBase64)}
          aria-label="Envoyer"
          className="w-10 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white flex items-center justify-center shrink-0 transition"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}

export default TaniaChat;
