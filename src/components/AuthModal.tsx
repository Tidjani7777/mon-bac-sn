import React, { useState } from 'react';
import { X, GraduationCap, AlertCircle, Languages } from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  ALL_SERIES,
  LITERARY_SERIES,
  LV1_OPTIONS,
  LV2_OPTIONS,
  Serie,
  LV1,
  LV2
} from '../types';

interface AuthModalProps {
  mode: 'login' | 'register';
  onClose: () => void;
  onSwitchMode: (mode: 'login' | 'register') => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ mode, onClose, onSwitchMode }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [serie, setSerie] = useState<Serie>('S2');
  const [lv1, setLv1] = useState<LV1>('Anglais');
  const [lv2, setLv2] = useState<LV2>('Espagnol');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const isLiterary = LITERARY_SERIES.includes(serie);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (mode === 'register') {
      if (!firstName.trim() || !lastName.trim()) {
        setError('Veuillez renseigner votre prénom et votre nom.');
        return;
      }
      if (isLiterary && lv1 === (lv2 as string)) {
        setError('Votre LV1 et votre LV2 doivent être deux langues différentes.');
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password
        });
        if (signInError) throw signInError;
        onClose();
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              first_name: firstName.trim(),
              last_name: lastName.trim(),
              serie,
              lv1: isLiterary ? lv1 : '',
              lv2: isLiterary ? lv2 : ''
            }
          }
        });
        if (signUpError) throw signUpError;
        if (data.session) {
          onClose();
        } else {
          setInfoMessage(
            'Compte créé avec succès ! Vous pouvez maintenant vous connecter.'
          );
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Une erreur est survenue.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-md w-full max-h-[92dvh] overflow-y-auto p-5 sm:p-7 border border-slate-200 relative my-auto box-border">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3.5 right-3.5 p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100"
          aria-label="Fermer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-5 pr-8">
          <div className="w-10 h-10 shrink-0 rounded-xl bg-slate-900 text-emerald-400 flex items-center justify-center">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
              {mode === 'login' ? 'Connexion à MonBac' : 'Inscription Élève'}
            </h2>
            <p className="text-xs text-slate-500">
              {mode === 'login'
                ? 'Accède à tes cours, quiz, annales et Tania'
                : 'Configure ta série pour personnaliser tes révisions'}
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {infoMessage && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
            {infoMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Prénom</label>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Ex: Moussa"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nom</label>
                  <input
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Ex: Diop"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Série de Terminale
                </label>
                <select
                  value={serie}
                  onChange={(e) => setSerie(e.target.value as Serie)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white font-medium focus:ring-2 focus:ring-emerald-500 outline-none"
                >
                  {ALL_SERIES.map((s) => (
                    <option key={s} value={s}>
                      Série {s}{' '}
                      {LITERARY_SERIES.includes(s)
                        ? '(Littéraire)'
                        : s.startsWith('S')
                        ? '(Scientifique)'
                        : s === 'G'
                        ? '(Gestion)'
                        : '(Technique)'}
                    </option>
                  ))}
                </select>
              </div>

              {isLiterary && (
                <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                    <Languages className="w-4 h-4 text-amber-600 shrink-0" />
                    Choix obligatoire des langues (Série {serie})
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        LV1
                      </label>
                      <select
                        value={lv1}
                        onChange={(e) => setLv1(e.target.value as LV1)}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white font-medium"
                      >
                        {LV1_OPTIONS.map((lang) => (
                          <option key={lang} value={lang}>
                            {lang}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        LV2
                      </label>
                      <select
                        value={lv2}
                        onChange={(e) => setLv2(e.target.value as LV2)}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white font-medium"
                      >
                        {LV2_OPTIONS.map((lang) => (
                          <option key={lang} value={lang}>
                            {lang}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Adresse e-mail</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="eleve@exemple.sn"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mot de passe</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="6 caractères minimum"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold text-sm transition"
          >
            {loading
              ? 'Chargement...'
              : mode === 'login'
              ? 'Se connecter'
              : 'Créer mon compte élève'}
          </button>
        </form>

        <div className="mt-4 pt-3.5 border-t border-slate-100 text-center text-xs text-slate-600">
          {mode === 'login' ? (
            <>
              Pas encore de compte ?{' '}
              <button
                type="button"
                onClick={() => onSwitchMode('register')}
                className="font-bold text-emerald-700 hover:underline"
              >
                S&apos;inscrire gratuitement
              </button>
            </>
          ) : (
            <>
              Déjà inscrit sur MonBac ?{' '}
              <button
                type="button"
                onClick={() => onSwitchMode('login')}
                className="font-bold text-emerald-700 hover:underline"
              >
                Se connecter
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
