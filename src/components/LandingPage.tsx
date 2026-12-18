import React from 'react';
import {
  GraduationCap,
  BookOpen,
  Headphones,
  FileCheck2,
  BrainCircuit,
  Layers,
  Sparkles,
  Download,
  WifiOff,
  CheckCircle2,
  ArrowRight
} from 'lucide-react';
import { ALL_SERIES } from '../types';

interface LandingPageProps {
  onOpenAuth: (mode: 'login' | 'register') => void;
  onInstallApp: () => void;
  isInstalled: boolean;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onOpenAuth,
  onInstallApp,
  isInstalled
}) => {
  const features = [
    {
      icon: BookOpen,
      title: 'Cours Structurés',
      desc: 'Fiches synthétiques et leçons complètes adaptées au programme officiel de Terminale au Sénégal.',
      color: 'bg-blue-50 text-blue-700'
    },
    {
      icon: Headphones,
      title: 'Mon Bac Audio',
      desc: 'Révise tes résumés de cours et méthodologies en écoutant des capsules audio partout.',
      color: 'bg-emerald-50 text-emerald-700'
    },
    {
      icon: FileCheck2,
      title: 'Annales & Corrigés',
      desc: 'Sujets des sessions précédentes du Bac sénégalais avec corrigés détaillés.',
      color: 'bg-amber-50 text-amber-700'
    },
    {
      icon: BrainCircuit,
      title: 'Quiz Interactifs',
      desc: 'Évalue ton niveau chapitre par chapitre avec correction immédiate.',
      color: 'bg-purple-50 text-purple-700'
    },
    {
      icon: Layers,
      title: 'Flashcards Mémoire',
      desc: 'Cartes recto-verso pour mémoriser définitions, dates et formules.',
      color: 'bg-rose-50 text-rose-700'
    },
    {
      icon: Sparkles,
      title: 'Tania, ta Tutrice IA',
      desc: 'Disponible 24h/24 pour t’expliquer tes leçons et te guider sur tes exercices.',
      color: 'bg-teal-50 text-teal-700'
    }
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 overflow-x-hidden">
      <header className="sticky top-0 z-30 w-full bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-1.5 min-w-0">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
            <div className="w-8 h-8 sm:w-10 sm:h-10 shrink-0 rounded-xl bg-slate-900 text-emerald-400 flex items-center justify-center">
              <GraduationCap className="w-4 h-4 sm:w-6 sm:h-6" />
            </div>
            <span className="font-bold text-sm sm:text-xl tracking-tight text-slate-900 dark:text-white truncate">
              MonBac
            </span>
            <span className="hidden md:inline-flex text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 shrink-0">
              Sénégal
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            {!isInstalled && (
              <button
                type="button"
                onClick={onInstallApp}
                className="hidden lg:inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <Download className="w-4 h-4 text-emerald-600" />
                Télécharger
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="shrink-0 whitespace-nowrap px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-lg text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              Connexion
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="shrink-0 whitespace-nowrap px-2.5 py-1.5 sm:px-4 sm:py-2 rounded-lg text-xs sm:text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition"
            >
              Commencer
            </button>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden bg-slate-900 text-white py-14 sm:py-24">
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
              <WifiOff className="w-3.5 h-3.5" />
              En ligne et hors ligne
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              Prépare ton Baccalauréat au Sénégal avec{' '}
              <span className="text-emerald-400">méthode et sérénité</span>.
            </h1>

            <p className="text-slate-300 text-base sm:text-lg max-w-2xl leading-relaxed">
              Cours ciblés selon ta série et tes langues, capsules audio, annales corrigées, quiz, flashcards et <strong className="text-white">Tania</strong>.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition"
              >
                Commencer gratuitement
                <ArrowRight className="w-4 h-4" />
              </button>
              {!isInstalled && (
                <button
                  type="button"
                  onClick={onInstallApp}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold transition"
                >
                  <Download className="w-4 h-4 text-amber-400" />
                  Installer l&apos;application
                </button>
              )}
            </div>

            <div className="pt-3">
              <p className="text-xs uppercase tracking-wider text-slate-400 mb-2 font-semibold">
                Séries prises en charge :
              </p>
              <div className="flex flex-wrap gap-2">
                {ALL_SERIES.map((serie) => (
                  <span
                    key={serie}
                    className="px-3 py-1 rounded-lg bg-slate-800 border border-slate-700 text-xs font-bold text-emerald-300"
                  >
                    Série {serie}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-3 border-b border-slate-700 pb-4">
                <div className="w-11 h-11 rounded-full bg-emerald-600 flex items-center justify-center text-white font-bold text-lg">
                  T
                </div>
                <div>
                  <h3 className="font-bold text-white flex items-center gap-2">
                    Tania — Tutrice IA
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  </h3>
                  <p className="text-xs text-slate-400">Programme Terminale Sénégal</p>
                </div>
              </div>
              <p className="bg-slate-900/70 rounded-xl p-3.5 text-sm text-slate-300 border border-slate-700/70">
                « Bonjour ! Je suis <strong className="text-emerald-400">Tania</strong>. J&apos;adapte mes explications à ta série et à tes langues. »
              </p>
              <ul className="space-y-2 text-slate-300 text-xs">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  Filtrage automatique par série
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  Quiz, flashcards et annales
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {features.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="bg-white rounded-2xl p-6 border border-slate-200/80"
              >
                <div className={`w-11 h-11 rounded-xl ${item.color} flex items-center justify-center mb-4`}>
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-lg text-slate-900 mb-1.5">{item.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      <footer className="mt-auto bg-white border-t border-slate-200 py-6 px-4 text-sm text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-semibold text-slate-700">
            <GraduationCap className="w-5 h-5 text-emerald-600" />
            MonBac Sénégal
          </div>
          <p>Plateforme éducative pour le Baccalauréat au Sénégal.</p>
        </div>
      </footer>
    </div>
  );
};
