import React, { useState } from 'react';
import { CheckCircle2, XCircle, Trophy, ArrowRight, RotateCcw } from 'lucide-react';
import { Quiz } from '../types';

interface QuizRunnerProps {
  quiz: Quiz;
  onComplete: (quizId: string, scorePercent: number) => void;
  onBack: () => void;
}

export const QuizRunner: React.FC<QuizRunnerProps> = ({ quiz, onComplete, onBack }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const questions = quiz.questions || [];
  const current = questions[currentIndex];

  if (!current && !finished) {
    return (
      <div className="bg-white rounded-2xl p-6 border border-slate-200 text-center space-y-4">
        <p className="text-slate-600">Ce quiz ne contient pas encore de questions.</p>
        <button onClick={onBack} className="px-4 py-2 rounded-xl bg-slate-900 text-white text-sm">
          Retour aux quiz
        </button>
      </div>
    );
  }

  const handleChoose = (idx: number) => {
    if (selectedOption !== null) return;
    setSelectedOption(idx);
    if (idx === current.correctIndex) {
      setScore((s) => s + 1);
    }
  };

  const handleNext = () => {
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((i) => i + 1);
      setSelectedOption(null);
    } else {
      const percent = Math.round((score / questions.length) * 100);
      setFinished(true);
      onComplete(quiz.id, percent);
    }
  };

  if (finished) {
    const percent = Math.round((score / questions.length) * 100);
    return (
      <div className="bg-white rounded-2xl p-8 border border-slate-200 shadow-sm text-center max-w-xl mx-auto space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
          <Trophy className="w-8 h-8" />
        </div>
        <h3 className="text-2xl font-bold text-slate-900">Quiz terminé !</h3>
        <p className="text-slate-600">
          Tu as obtenu <strong className="text-emerald-600">{score} / {questions.length}</strong> ({percent}%) sur <em>{quiz.title}</em>.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <button
            onClick={() => {
              setCurrentIndex(0);
              setSelectedOption(null);
              setScore(0);
              setFinished(false);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="w-4 h-4" />
            Recommencer
          </button>
          <button
            onClick={onBack}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
          >
            Retour aux quiz
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-sm max-w-2xl mx-auto space-y-6">
      <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
        <span>{quiz.subject} — {quiz.title}</span>
        <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
          Question {currentIndex + 1} / {questions.length}
        </span>
      </div>

      <h3 className="text-lg sm:text-xl font-bold text-slate-900 leading-snug">
        {current.question}
      </h3>

      <div className="space-y-3">
        {current.options.map((opt, idx) => {
          const isChosen = selectedOption === idx;
          const isCorrect = idx === current.correctIndex;
          let style = 'border-slate-200 hover:border-emerald-400 hover:bg-slate-50';
          if (selectedOption !== null) {
            if (isCorrect) style = 'border-emerald-500 bg-emerald-50 text-emerald-900 font-semibold';
            else if (isChosen) style = 'border-red-400 bg-red-50 text-red-900';
            else style = 'border-slate-200 opacity-60';
          }

          return (
            <button
              key={idx}
              onClick={() => handleChoose(idx)}
              className={`w-full text-left p-4 rounded-xl border-2 text-sm flex items-center justify-between transition ${style}`}
            >
              <span>{opt}</span>
              {selectedOption !== null && isCorrect && (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              )}
              {selectedOption !== null && isChosen && !isCorrect && (
                <XCircle className="w-5 h-5 text-red-500 shrink-0" />
              )}
            </button>
          );
        })}
      </div>

      {selectedOption !== null && current.explanation && (
        <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 leading-relaxed">
          <strong>Explication :</strong> {current.explanation}
        </div>
      )}

      <div className="flex items-center justify-between pt-2">
        <button onClick={onBack} className="text-xs font-semibold text-slate-500 hover:text-slate-800">
          Quitter le quiz
        </button>
        {selectedOption !== null && (
          <button
            onClick={handleNext}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800"
          >
            {currentIndex + 1 < questions.length ? 'Question suivante' : 'Voir mon résultat'}
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};
