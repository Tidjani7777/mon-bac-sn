import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  ArrowLeft,
  ImagePlus,
  Send,
  Sparkles,
  Trash2,
  X,
  CheckCheck
} from 'lucide-react';
import type { Serie, UserProfile } from '../types';
import { ThemeToggle } from './ThemeToggle';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  imageUrl?: string;
  timestamp: string;
}

interface TaniaChatProps {
  profile: UserProfile | null;
  selectedSerie?: Serie;
  onBack?: () => void;
}

function formatTime(date = new Date()): string {
  return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

export function TaniaChat({ profile, selectedSerie, onBack }: TaniaChatProps) {
  const serieLabel: Serie = selectedSerie || profile?.serie || 'S1';
  const studentName = profile?.first_name?.trim() || 'Élève';

  const buildWelcomeMessage = (): ChatMessage => ({
    id: 'welcome',
    role: 'assistant',
    content: `Bonjour **${studentName}** ! Je suis **Tania**, ta tutrice IA pour le Baccalauréat (**Série ${serieLabel}**).\n\nPose-moi une question sur un cours, demande-moi une méthode de rédaction ou envoie la photo d'un exercice sur lequel tu bloques.`,
    timestamp: formatTime()
  });

  const [messages, setMessages] = useState<ChatMessage[]>([buildWelcomeMessage()]);
  const [input, setInput] = useState('');
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string>('image/jpeg');
  const [sending, setSending] = useState(false);

  // Hauteur et position exactes de la zone visible (prend en compte le clavier mobile)
  const [viewportBox, setViewportBox] = useState<{ height: number; top: number } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;

    const updateViewport = () => {
      if (window.innerWidth < 640) {
        setViewportBox({
          height: Math.round(vv.height),
          top: Math.round(vv.offsetTop)
        });
      } else {
        setViewportBox(null);
      }
    };

    updateViewport();
    vv.addEventListener('resize', updateViewport);
    vv.addEventListener('scroll', updateViewport);
    window.addEventListener('resize', updateViewport);

    return () => {
      vv.removeEventListener('resize', updateViewport);
      vv.removeEventListener('scroll', updateViewport);
      window.removeEventListener('resize', updateViewport);
    };
  }, []);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome') {
        return [buildWelcomeMessage()];
      }
      return prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentName, serieLabel]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending, viewportBox?.height]);

  const handleBackClick = () => {
    if (onBack) {
      onBack();
      return;
    }
    window.location.hash = '';
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      setImagePreview(result);
      const commaIndex = result.indexOf(',');
      if (commaIndex !== -1) {
        setImageBase64(result.slice(commaIndex + 1));
        setImageMimeType(file.type || 'image/jpeg');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const clearImage = () => {
    setImagePreview(null);
    setImageBase64(null);
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = input.trim();
    if ((!trimmed && !imageBase64) || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed || 'Peux-tu m’expliquer cet exercice en photo ?',
      imageUrl: imagePreview || undefined,
      timestamp: formatTime()
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    const currentImageBase64 = imageBase64;
    const currentImageMime = imageMimeType;
    clearImage();
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    setSending(true);

    try {
      const apiKey = import.meta.env.VITE_GEMINI_API_KEY as string | undefined;

      if (!apiKey) {
        throw new Error(
          "Clé API Gemini manquante (VITE_GEMINI_API_KEY). Configure-la dans les variables d'environnement Vercel."
        );
      }

      const systemInstruction = `Tu es Tania, une tutrice pédagogique bienveillante, claire et rigoureuse pour les élèves de Terminale au Sénégal (programme officiel du Baccalauréat sénégalais, Série ${serieLabel}).
L'élève s'appelle ${studentName}.
Règles :
- Explique étape par étape avec une mise en page claire (titres courts, listes à puces, formules lisibles).
- Guide l'élève pour qu'il comprenne la méthode au lieu de donner seulement le résultat brut.
- Adapte toujours tes exemples et exigences au programme officiel du Sénégal (Série ${serieLabel}).`;

      const historyParts = nextMessages.slice(-10).map((m) => ({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: m.content }]
      }));

      if (currentImageBase64) {
        const lastTurn = historyParts[historyParts.length - 1];
        lastTurn.parts.push({
          // @ts-expect-error inlineData part for Gemini REST API
          inlineData: {
            mimeType: currentImageMime,
            data: currentImageBase64
          }
        });
      }

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents: historyParts
          })
        }
      );

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error?.message || 'Erreur lors de la réponse de Tania.');
      }

      const replyText =
        data?.candidates?.[0]?.content?.parts
          ?.map((p: { text?: string }) => p.text || '')
          .join('')
          .trim() || "Je n'ai pas pu formuler de réponse. Peux-tu reformuler ta question ?";

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: replyText,
          timestamp: formatTime()
        }
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: `Désolée, une erreur est survenue : ${
            err instanceof Error ? err.message : 'Connexion impossible.'
          }`,
          timestamp: formatTime()
        }
      ]);
    } finally {
      setSending(false);
    }
  };

  const mobileStyle: React.CSSProperties | undefined = viewportBox
    ? {
        position: 'fixed',
        left: 0,
        right: 0,
        top: `${viewportBox.top}px`,
        height: `${viewportBox.height}px`
      }
    : undefined;

  return (
    <div
      style={mobileStyle}
      className="fixed inset-x-0 top-0 h-[100dvh] sm:static sm:inset-auto sm:h-[calc(100vh-8.5rem)] z-40 flex flex-col sm:max-w-4xl sm:mx-auto sm:rounded-2xl sm:border sm:border-slate-800 sm:overflow-hidden shadow-xl"
    >
      {/* EN-TÊTE STYLE WHATSAPP AVEC BOUTON RETOUR TOUJOURS VISIBLE */}
      <header className="shrink-0 bg-[#008069] dark:bg-[#1f2c34] text-white px-2.5 py-2.5 flex items-center justify-between gap-2 shadow-sm">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={handleBackClick}
            aria-label="Retour"
            className="shrink-0 inline-flex items-center gap-1 px-2.5 py-2 rounded-full bg-white/15 hover:bg-white/25 active:bg-white/30 text-white text-xs font-semibold transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden xs:inline sm:inline">Retour</span>
          </button>

          <div className="relative shrink-0 ml-0.5">
            <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-white/30 flex items-center justify-center text-white font-bold">
              <Sparkles className="w-5 h-5 text-emerald-200" />
            </div>
            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#008069]" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="font-bold text-base text-white truncate">Tania IA</h2>
              <span className="px-1.5 py-0.5 rounded bg-white/15 text-[11px] font-semibold text-white shrink-0">
                Série {serieLabel}
              </span>
            </div>
            <p className="text-xs text-emerald-100 truncate">
              {sending ? 'en train d’écrire...' : 'En ligne • Tutrice Baccalauréat'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setMessages([buildWelcomeMessage()])}
            title="Nouvelle discussion"
            className="p-2 rounded-full hover:bg-white/10 text-white/90 transition"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* ZONE DE MESSAGES DÉFILANTE */}
      <div className="flex-1 min-h-0 overflow-y-auto chat-wallpaper-dark px-3 sm:px-5 py-3.5 space-y-3">
        <div className="flex justify-center">
          <span className="px-3 py-1 rounded-lg bg-slate-900/80 text-slate-300 text-xs font-medium shadow-sm">
            Aujourd’hui • Programme Bac Sénégal
          </span>
        </div>

        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[86%] sm:max-w-[75%] rounded-2xl px-3.5 py-2.5 shadow-sm ${
                  isUser
                    ? 'chat-bubble-user rounded-tr-sm'
                    : 'chat-bubble-assistant rounded-tl-sm'
                }`}
              >
                {!isUser && (
                  <p className="text-xs font-bold text-emerald-400 mb-1">Tania IA</p>
                )}

                {msg.imageUrl && (
                  <img
                    src={msg.imageUrl}
                    alt="Exercice envoyé"
                    className="max-h-60 w-auto rounded-xl mb-2 border border-black/10 object-contain"
                  />
                )}

                <div className="text-[15.5px] leading-relaxed break-words space-y-2">
                  <ReactMarkdown>{msg.content}</ReactMarkdown>
                </div>

                <div
                  className={`flex items-center justify-end gap-1 mt-1 text-[11px] opacity-75 ${
                    isUser ? '' : 'text-slate-400'
                  }`}
                >
                  <span>{msg.timestamp}</span>
                  {isUser && <CheckCheck className="w-3.5 h-3.5 text-sky-400" />}
                </div>
              </div>
            </div>
          );
        })}

        {sending && (
          <div className="flex items-start">
            <div className="chat-bubble-assistant rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-bounce" />
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-bounce [animation-delay:150ms]" />
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-bounce [animation-delay:300ms]" />
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* APERÇU PHOTO AVANT ENVOI */}
      {imagePreview && (
        <div className="shrink-0 bg-slate-900 border-t border-slate-800 px-3 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <img
              src={imagePreview}
              alt="Aperçu"
              className="w-12 h-12 rounded-lg object-cover border border-slate-700"
            />
            <span className="text-xs text-slate-300 font-medium">
              Photo prête à être envoyée à Tania
            </span>
          </div>
          <button
            type="button"
            onClick={clearImage}
            className="p-1.5 rounded-full bg-slate-800 text-slate-300 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* BARRE DE SAISIE FIXÉE EN BAS */}
      <form
        onSubmit={handleSend}
        className="shrink-0 bg-slate-950 border-t border-slate-800 px-2.5 py-2 flex items-end gap-2"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageSelect}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title="Envoyer la photo d'un exercice"
          className="shrink-0 w-11 h-11 rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-800 flex items-center justify-center text-emerald-400 transition"
        >
          <ImagePlus className="w-5 h-5" />
        </button>

        <div className="flex-1 bg-slate-900 border border-slate-800 rounded-2xl px-3.5 py-2 flex items-center">
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Message à Tania..."
            className="w-full bg-transparent border-0 focus:outline-none focus:ring-0 resize-none text-base text-white placeholder:text-slate-400 max-h-[120px] leading-snug"
          />
        </div>

        <button
          type="submit"
          disabled={(!input.trim() && !imageBase64) || sending}
          aria-label="Envoyer"
          className="shrink-0 w-11 h-11 rounded-full bg-[#00a884] hover:bg-[#008f70] disabled:opacity-40 text-white flex items-center justify-center shadow-md transition"
        >
          <Send className="w-5 h-5" />
        </button>
      </form>
    </div>
  );
}

export default TaniaChat;
