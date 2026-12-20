import React, { useCallback, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  ArrowLeft,
  ImagePlus,
  Send,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import {
  askTaniaTutor,
  getRemainingTaniaQuota,
  type ChatMessage
} from '../lib/ai';
import type { Serie, UserProfile } from '../types';

interface DisplayMessage extends ChatMessage {
  id: string;
  timestamp: string;
  imagePreview?: string;
  isError?: boolean;
}

interface TaniaChatProps {
  profile: UserProfile | null;
  selectedSerie: Serie;
  onBack?: () => void;
}

const SUBJECT_SUGGESTIONS = [
  'Général',
  'Mathématiques',
  'Physique-Chimie',
  'SVT',
  'Philosophie',
  'Français',
  'Histoire-Géographie',
  'Anglais'
];

function formatNow(): string {
  return new Date().toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit'
  });
}

function compressImageToDataUrl(
  file: File,
  maxDim = 1600,
  quality = 0.82
): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas indisponible.'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Format image non supporté par le navigateur.'));
    };

    img.src = objectUrl;
  });
}

export function TaniaChat({ profile, selectedSerie, onBack }: TaniaChatProps) {
  const [messages, setMessages] = useState<DisplayMessage[]>(() => [
    {
      id: 'welcome',
      role: 'assistant',
      content: `Salut ${profile?.first_name || 'cher élève'} ! Je suis **Tania**, ta tutrice IA pour le Baccalauréat (**Série ${selectedSerie}**). Pose-moi une question sur un cours, un exercice ou envoie une photo de ton sujet.`,
      timestamp: formatNow()
    }
  ]);
  const [input, setInput] = useState('');
  const [selectedSubject, setSelectedSubject] = useState<string>('Général');
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [remainingQuota, setRemainingQuota] = useState<number | null>(null);

  const [viewportStyle, setViewportStyle] = useState<React.CSSProperties>({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    requestAnimationFrame(() => {
      bottomRef.current?.scrollIntoView({ behavior, block: 'end' });
    });
  }, []);

  useEffect(() => {
    getRemainingTaniaQuota().then((q) => {
      if (typeof q === 'number') setRemainingQuota(q);
    });
  }, []);

  useEffect(() => {
    scrollToBottom('smooth');
  }, [messages, sending, scrollToBottom]);

  useEffect(() => {
    const isMobile = () => window.innerWidth < 640;
    const prevBodyOverflow = document.body.style.overflow;

    const updateViewport = () => {
      if (!isMobile()) {
        setViewportStyle({});
        document.body.style.overflow = prevBodyOverflow;
        return;
      }

      document.body.style.overflow = 'hidden';

      const vv = window.visualViewport;
      if (vv) {
        setViewportStyle({
          height: `${vv.height}px`,
          top: `${vv.offsetTop}px`
        });
      } else {
        setViewportStyle({
          height: '100dvh',
          top: '0px'
        });
      }

      scrollToBottom('auto');
    };

    updateViewport();

    window.addEventListener('resize', updateViewport);
    window.visualViewport?.addEventListener('resize', updateViewport);
    window.visualViewport?.addEventListener('scroll', updateViewport);

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      window.removeEventListener('resize', updateViewport);
      window.visualViewport?.removeEventListener('resize', updateViewport);
      window.visualViewport?.removeEventListener('scroll', updateViewport);
    };
  }, [scrollToBottom]);

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const isSupportedMime =
      /^image\/(jpeg|jpg|png|webp|heic|heif)$/i.test(file.type) ||
      /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);

    if (!isSupportedMime && file.type && !file.type.startsWith('image/')) {
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-err-type`,
          role: 'assistant',
          content: 'Merci de sélectionner une image valide (JPG, PNG, WEBP).',
          timestamp: formatNow(),
          isError: true
        }
      ]);
      return;
    }

    try {
      let dataUrl = await compressImageToDataUrl(file);
      if (dataUrl.length > 5_200_000) {
        dataUrl = await compressImageToDataUrl(file, 1200, 0.72);
      }
      if (dataUrl.length > 5_500_000) {
        setMessages((prev) => [
          ...prev,
          {
            id: `${Date.now()}-err-size`,
            role: 'assistant',
            content: 'L’image reste trop lourde même après compression.',
            timestamp: formatNow(),
            isError: true
          }
        ]);
        return;
      }
      setImageBase64(dataUrl);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-err-read`,
          role: 'assistant',
          content:
            'Impossible de lire cette photo sur cet appareil. Essaie d’enregistrer en JPG/PNG ou de choisir une capture d’écran.',
          timestamp: formatNow(),
          isError: true
        }
      ]);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if ((!trimmed && !imageBase64) || sending) return;

    const userMsg: DisplayMessage = {
      id: `${Date.now()}-u`,
      role: 'user',
      content: trimmed || 'Aide-moi à résoudre cet exercice en photo.',
      timestamp: formatNow(),
      imagePreview: imageBase64 || undefined
    };

    const nextHistory: ChatMessage[] = [
      ...messages
        .filter((m) => m.id !== 'welcome' && m.id !== 'welcome-reset' && !m.isError)
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.content })),
      {
        role: 'user',
        content: `[Série ${selectedSerie}${
          selectedSubject !== 'Général' ? ` • ${selectedSubject}` : ''
        }] ${userMsg.content}`
      }
    ];

    const currentImage = imageBase64 || undefined;

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setImageBase64(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setSending(true);

    try {
      const res = await askTaniaTutor({
        messages: nextHistory,
        image: currentImage,
        matiere: selectedSubject !== 'Général' ? selectedSubject : undefined,
        serie: selectedSerie
      });

      if (typeof res.remaining === 'number') {
        setRemainingQuota(res.remaining);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-a`,
          role: 'assistant',
          content: res.text,
          timestamp: formatNow()
        }
      ]);
    } catch (err) {
      const errorMessage =
        err instanceof Error
          ? err.message
          : 'Impossible de contacter Tania pour le moment.';

      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-err`,
          role: 'assistant',
          content: `Désolée, une erreur est survenue : ${errorMessage}`,
          timestamp: formatNow(),
          isError: true
        }
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleClearChat = () => {
    setMessages([
      {
        id: 'welcome-reset',
        role: 'assistant',
        content: `Nouvelle discussion démarrée pour la **Série ${selectedSerie}**. Comment puis-je t’aider ?`,
        timestamp: formatNow()
      }
    ]);
    setImageBase64(null);
  };

  return (
    <div
      style={viewportStyle}
      className="fixed left-0 right-0 top-0 z-40 flex flex-col h-[100dvh] sm:static sm:z-auto sm:h-[calc(100vh-11rem)] bg-slate-950 sm:bg-slate-900 sm:border sm:border-slate-800 sm:rounded-2xl overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-slate-900 border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Retour"
              className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="w-8 h-8 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-bold text-white text-sm truncate">Tania IA</h2>
              <span className="px-2 py-0.5 rounded-md bg-emerald-950 text-emerald-300 border border-emerald-700/40 text-[10px] font-semibold shrink-0">
                Série {selectedSerie}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              {typeof remainingQuota === 'number'
                ? `${remainingQuota} question(s) restante(s) aujourd’hui`
                : 'Tutrice Baccalauréat Sénégal'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClearChat}
          title="Effacer la conversation"
          className="p-2 rounded-xl text-slate-400 hover:text-red-300 hover:bg-slate-800 transition shrink-0"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      <div className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-900/60 border-b border-slate-800/70 overflow-x-auto shrink-0">
        {SUBJECT_SUGGESTIONS.map((subj) => {
          const active = selectedSubject === subj;
          return (
            <button
              key={subj}
              type="button"
              onClick={() => setSelectedSubject(subj)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap border transition ${
                active
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {subj}
            </button>
          );
        })}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 py-4 space-y-3.5">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                  isUser
                    ? 'bg-emerald-700 text-white rounded-br-sm'
                    : msg.isError
                      ? 'bg-red-950/60 border border-red-800/60 text-red-200 rounded-bl-sm'
                      : 'bg-slate-800/90 border border-slate-700/60 text-slate-100 rounded-bl-sm'
                }`}
              >
                {!isUser && !msg.isError && (
                  <p className="text-[11px] font-semibold text-emerald-400 mb-1">Tania IA</p>
                )}

                {msg.imagePreview && (
                  <img
                    src={msg.imagePreview}
                    alt="Aperçu envoyé"
                    className="max-h-48 rounded-xl mb-2 object-contain border border-white/10"
                  />
                )}

                <div className="space-y-2 [&_p]:leading-relaxed [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_strong]:font-semibold">
                  <ReactMarkdown>{msg.content}</ReactMarkdown>
                </div>

                <p
                  className={`text-[10px] mt-1.5 text-right ${
                    isUser ? 'text-emerald-200/80' : 'text-slate-400'
                  }`}
                >
                  {msg.timestamp}
                </p>
              </div>
            </div>
          );
        })}

        {sending && (
          <div className="flex items-start">
            <div className="bg-slate-800/80 border border-slate-700/50 rounded-2xl rounded-bl-sm px-4 py-3 text-xs text-slate-300">
              Tania réfléchit...
            </div>
          </div>
        )}
        <div ref={bottomRef} className="h-1" />
      </div>

      {imageBase64 && (
        <div className="px-3.5 py-2 bg-slate-900 border-t border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <img
              src={imageBase64}
              alt="Image sélectionnée"
              className="w-11 h-11 rounded-lg object-cover border border-slate-700"
            />
            <span className="text-xs text-slate-300">Image prête à être envoyée</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setImageBase64(null);
              if (fileInputRef.current) fileInputRef.current.value = '';
            }}
            aria-label="Retirer l’image"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <form
        onSubmit={handleSend}
        className="p-3 bg-slate-900 border-t border-slate-800 flex items-center gap-2 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <input
          id="tania-image-input"
          name="taniaImage"
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/*"
          onChange={handleImageChange}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title="Joindre une photo"
          className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-400 transition shrink-0"
        >
          <ImagePlus className="w-5 h-5" />
        </button>

        <input
          id="tania-message-input"
          name="taniaMessage"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onFocus={() => setTimeout(() => scrollToBottom('smooth'), 150)}
          placeholder="Message à Tania..."
          disabled={sending}
          autoComplete="off"
          className="flex-1 min-w-0 bg-slate-950 border border-slate-800 focus:border-emerald-600 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none"
        />

        <button
          type="submit"
          disabled={sending || (!input.trim() && !imageBase64)}
          aria-label="Envoyer"
          className="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white transition shrink-0"
        >
          <Send className="w-5 h-5" />
        </button>
      </form>
    </div>
  );
}
