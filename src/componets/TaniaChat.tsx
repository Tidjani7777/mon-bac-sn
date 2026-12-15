import React, { useState, useRef, useEffect } from 'react';
import { Send, Sparkles, User, RotateCcw } from 'lucide-react';
import { UserProfile } from '../types';
import { askTaniaTutor, ChatMessage } from '../lib/groq';

interface TaniaChatProps {
  profile: UserProfile;
}

export const TaniaChat: React.FC<TaniaChatProps> = ({ profile }) => {
  const initialGreeting: ChatMessage = {
    role: 'assistant',
    content: `Bonjour ${profile.first_name} ! Je suis **Tania**, ta tutrice IA pour le Baccalauréat (Série **${profile.serie}**${
      profile.lv1 ? ` — ${profile.lv1} / ${profile.lv2}` : ''
    }).

Pose-moi une question sur un cours, demande-moi une méthode de dissertation ou colle un exercice sur lequel tu bloques !`
  };

  const [messages, setMessages] = useState<ChatMessage[]>([initialGreeting]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMsg: ChatMessage = { role: 'user', content: input.trim() };
    const updated = [...messages, userMsg];
    setMessages(updated);
    setInput('');
    setLoading(true);

    try {
      const reply = await askTaniaTutor(updated.slice(-10), profile);
      setMessages([...updated, { role: 'assistant', content: reply }]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erreur de connexion avec Tania.';
      setMessages([
        ...updated,
        {
          role: 'assistant',
          content: `⚠️ Je rencontre un petit souci technique : ${msg}`
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col h-[calc(100vh-12rem)] min-h-[480px]">
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-900 text-white rounded-t-2xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center font-bold text-slate-950 shadow">
            T
          </div>
          <div>
            <h2 className="font-bold text-sm sm:text-base flex items-center gap-1.5">
              Tania — Tutrice IA
              <Sparkles className="w-4 h-4 text-amber-400" />
            </h2>
            <p className="text-xs text-slate-300">
              Adaptée à la Série {profile.serie}
              {profile.lv1 ? ` • ${profile.lv1} & ${profile.lv2}` : ''}
            </p>
          </div>
        </div>
        <button
          onClick={() => setMessages([initialGreeting])}
          className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 text-xs flex items-center gap-1"
          title="Nouvelle discussion"
        >
          <RotateCcw className="w-4 h-4" />
          <span className="hidden sm:inline">Réinitialiser</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-slate-50/60">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`flex items-start gap-3 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}
          >
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-bold ${
                m.role === 'assistant'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-white'
              }`}
            >
              {m.role === 'assistant' ? 'T' : <User className="w-4 h-4" />}
            </div>
            <div
              className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed shadow-sm ${
                m.role === 'assistant'
                  ? 'bg-white border border-slate-200 text-slate-800'
                  : 'bg-slate-900 text-white'
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex items-center gap-2 text-xs text-slate-500 pl-11">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-bounce" />
            Tania rédige sa réponse...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleSend} className="p-3 sm:p-4 border-t border-slate-200 bg-white rounded-b-2xl flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Pose ta question à Tania (ex: Explique-moi le Cogito de Descartes)..."
          className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-sm flex items-center gap-1.5 transition"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">Envoyer</span>
        </button>
      </form>
    </div>
  );
};
