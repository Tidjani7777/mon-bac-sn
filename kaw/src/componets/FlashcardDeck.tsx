import React, { useState } from 'react';
import { RotateCw, ChevronLeft, ChevronRight, Check } from 'lucide-react';
import { Flashcard } from '../types';

interface FlashcardDeckProps {
  cards: Flashcard[];
  onMarkKnown: (cardId: string) => void;
}

export const FlashcardDeck: React.FC<FlashcardDeckProps> = ({ cards, onMarkKnown }) => {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  if (cards.length === 0) {
    return (
      <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center text-sm text-slate-500">
        Aucune flashcard disponible pour ta série actuellement.
      </div>
    );
  }

  const card = cards[index % cards.length];

  const nextCard = () => {
    setFlipped(false);
    setIndex((i) => (i + 1) % cards.length);
  };

  const prevCard = () => {
    setFlipped(false);
    setIndex((i) => (i - 1 + cards.length) % cards.length);
  };

  return (
    <div className="max-w-xl mx-auto space-y-5">
      <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
        <span>{card.subject} — {card.deck_title}</span>
        <span>Carte {(index % cards.length) + 1} / {cards.length}</span>
      </div>

      <div
        onClick={() => setFlipped(!flipped)}
        className="cursor-pointer bg-white rounded-2xl border-2 border-slate-200 hover:border-emerald-400 shadow-sm min-h-[260px] p-8 flex flex-col items-center justify-center text-center transition select-none"
      >
        <span className="text-[11px] uppercase tracking-wider font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 mb-4">
          {flipped ? 'Réponse / Définition' : 'Question / Notion (Clique pour retourner)'}
        </span>
        <p className={`text-base sm:text-lg leading-relaxed ${flipped ? 'text-emerald-800 font-medium' : 'text-slate-900 font-bold'}`}>
          {flipped ? card.back : card.front}
        </p>
        <div className="mt-6 inline-flex items-center gap-1.5 text-xs text-slate-400">
          <RotateCw className="w-3.5 h-3.5" />
          Cliquer pour retourner la carte
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <button
          onClick={prevCard}
          className="inline-flex items-center gap-1 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ChevronLeft className="w-4 h-4" />
          Précédente
        </button>

        <button
          onClick={() => {
            onMarkKnown(card.id);
            nextCard();
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
        >
          <Check className="w-4 h-4" />
          Apprise !
        </button>

        <button
          onClick={nextCard}
          className="inline-flex items-center gap-1 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Suivante
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
