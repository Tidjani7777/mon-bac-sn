import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  Send,
  Sparkles,
  ImagePlus,
  X,
  RotateCcw,
  Loader2,
  AlertCircle,
  BookOpen
} from 'lucide-react';
import type { UserProfile } from '../types';
import { askTaniaTutor, getRemainingTaniaQuota, type ChatMessage } from '../lib/ai';
import { compressImage } from '../lib/image';

interface TaniaChatProps {
  profile: UserProfile | null;
}

const MATIERES = [
  'Toutes matières',
  'Mathématiques',
  'Physique-Chimie',
  'SVT',
  'Philosophie',
  'Français',
  'Histoire-Géographie',
  'Économie / Gestion',
  'Langues (LV1 / LV2)'
];

export const TaniaChat: React.FC<TaniaChatProps> = ({ profile }) => {
  const firstName = profile?.first_name?.trim() || 'élève';
  const serie = profile?.serie || 'Terminale';

  const welcomeMessage = (): ChatMessage => ({
    role: 'assistant',
    content: `Bonjour **${firstName}** ! Je suis **Tania**, ta tutrice IA pour le Baccalauréat (**Série ${serie}**).\n\nPose-moi une question sur un cours, demande-moi une méthode de dissertation ou envoie une **photo d'exercice ou de cahier** sur laquelle tu bloques !`
  });

  const [messages, setMessages] = useState<ChatMessage[]>(() => [welcomeMessage()]);
  const [input, setInput] = useState('');
  const [matiere, setMatiere] = useState('Toutes matières');
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remainingQuota, setRemainingQuota] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    getRemainingTaniaQuota().then((q) => {
      if (typeof q === 'number') setRemainingQuota(q);
    });
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressImage(file);
      setImageBase64(compressed);
      setImageName(file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du chargement de la photo.');
    }
  };

  const handleReset = () => {
    setMessages([welcomeMessage()]);
    setError(null);
    setImageBase64(null);
    setImageName(null);
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (loading) return;

    const trimmed = input.trim();
    if (!trimmed && !imageBase64) return;

    setError(null);
    const userContent = trimmed || 'Corrige et explique cet exercice en photo étape par étape.';
    const nextMessages: ChatMessage[] = [
      ...messages.filter((_, idx) => !(idx === 0 && messages[0].role === 'assistant' && messages.length === 1)),
      { role: 'user', content: userContent }
    ];

    const displayMessages: ChatMessage[] = [
      ...messages,
      {
        role: 'user',
        content: imageBase64 ? `${userContent}\n\n*(Photo jointe : ${imageName || 'exercice'})*` : userContent
      }
    ];

    const pendingImage = imageBase64 || undefined;
    setMessages(displayMessages);
    setInput('');
    setImageBase64(null);
    setImageName(null);
    setLoading(true);

    try {
      const res = await askTaniaTutor({
        messages: nextMessages,
        image: pendingImage,
        matiere: matiere === 'Toutes matières' ? undefined : matiere
      });

      setMessages((prev) => [...prev, { role: 'assistant', content: res.text }]);
      if (typeof res.remaining === 'number') {
        setRemainingQuota(res.remaining);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue avec Tania.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-14rem)] min-h-[460px] bg-slate-900/70 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
      {/* En-tête Tania */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-950/80 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-bold">
            T
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-semibold text-white text-sm sm:text-base">Tania — Tutrice IA</h2>
              <Sparkles className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-xs text-slate-400">
              Adaptée à la Série {serie}
              {typeof remainingQuota === 'number' ? ` • ${remainingQuota} questions restantes aujourd'hui` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200">
            <BookOpen className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <select
              value={matiere}
              onChange={(e) => setMatiere(e.target.value)}
              aria-label="Choisir une matière"
              className="bg-transparent focus:outline-none text-xs text-slate-200 cursor-pointer"
            >
              {MATIERES.map((m) => (
                <option key={m} value={m} className="bg-slate-900 text-slate-100">
                  {m}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-800 border border-slate-700 rounded-lg transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Réinitialiser</span>
          </button>
        </div>
      </div>

      {/* Zone des messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((msg, i) => {
          const isUser = msg.role === 'user';
          return (
            <div key={i} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  isUser
                    ? 'bg-emerald-600 text-white rounded-br-sm whitespace-pre-line'
                    : 'bg-slate-800/90 text-slate-100 border border-slate-700/70 rounded-bl-sm'
                }`}
              >
                {isUser ? (
                  msg.content
                ) : (
                  <div className="space-y-2 [&_p]:mb-2 [&_p:last-child]:mb-0 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-1 [&_strong]:text-emerald-300 [&_strong]:font-semibold [&_h3]:font-semibold [&_h3]:text-emerald-300 [&_h3]:mt-2">
                    <ReactMarkdown>{msg.content}</ReactMarkdown>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {loading && (
          <div className="flex justify-start">
            <div className="flex items-center gap-2 bg-slate-800/80 border border-slate-700/70 text-slate-300 rounded-2xl rounded-bl-sm px-4 py-3 text-sm">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
              <span>Tania rédige sa réponse...</span>
            </div>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 bg-red-950/60 border border-red-800/70 text-red-200 rounded-xl px-4 py-3 text-sm">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Aperçu photo jointe */}
      {imageBase64 && (
        <div className="px-4 py-2 bg-slate-900 border-t border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={imageBase64}
              alt="Aperçu de l'exercice"
              className="w-11 h-11 object-cover rounded-lg border border-emerald-500/40 shrink-0"
            />
            <span className="text-xs text-slate-300 truncate">{imageName || 'Photo prête'}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setImageBase64(null);
              setImageName(null);
            }}
            aria-label="Retirer la photo"
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Barre de saisie */}
      <form
        onSubmit={handleSend}
        className="p-3 bg-slate-950/80 border-t border-slate-800 flex items-center gap-2"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={loading}
          title="Joindre une photo d'exercice ou de cahier"
          className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition disabled:opacity-50 shrink-0"
        >
          <ImagePlus className="w-4 h-4 text-emerald-400" />
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Pose ta question à Tania (ex: Explique-moi le Cogito de Descartes)..."
          disabled={loading}
          className="flex-1 bg-slate-900 text-slate-100 placeholder-slate-400 border border-slate-700 focus:border-emerald-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm"
        />

        <button
          type="submit"
          disabled={loading || (!input.trim() && !imageBase64)}
          className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-medium text-sm transition shrink-0"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">Envoyer</span>
        </button>
      </form>
    </div>
  );
};
