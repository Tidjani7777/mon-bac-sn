const openAuthModal = (mode: 'login' | 'signup' = 'login') => {
    setAuthMode(mode);
    setAuthError(null);
    setShowAuthCard(true);
  };

  if (!loading && !sessionUserId) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between">
        <header className="sticky top-0 z-20 bg-slate-950/90 backdrop-blur border-b border-slate-800/80">
          <div className="max-w-5xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-white text-base tracking-tight">MonBac</span>
                <span className="px-2 py-0.5 rounded-md bg-emerald-950 text-emerald-300 border border-emerald-700/50 text-xs font-medium">
                  Sénégal
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <ThemeToggle />
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium transition"
              >
                Se connecter
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('signup')}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
              >
                Commencer
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-5xl w-full mx-auto px-4 py-8 sm:py-12 space-y-8 flex-1">
          <section className="space-y-4">
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/70 hover:bg-emerald-900/70 border border-emerald-700/40 text-emerald-300 text-xs font-medium transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Tania IA • Tutrice Baccalauréat 24h/24</span>
            </button>

            <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-tight max-w-2xl">
              Réussis ton Baccalauréat au Sénégal, série par série.
            </h1>

            <p className="text-sm sm:text-base text-slate-400 max-w-xl leading-relaxed">
              Cours structurés, annales corrigées, quiz interactifs, studio audio et{' '}
              <strong className="text-slate-200 font-semibold">Tania</strong> pour t’expliquer
              chaque exercice étape par étape.
            </p>
          </section>

          <section className="space-y-2.5">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Choisis ta série
            </p>
            <div className="flex flex-wrap gap-2">
              {SERIES_LIST.map((s) => {
                const active = selectedSerie === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setSelectedSerie(s);
                      setSignupSerie(s);
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
                      active
                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-lg shadow-emerald-950/60'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    Série {s}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="text-left bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-emerald-700/50 rounded-2xl p-4 space-y-1.5 transition"
            >
              <BookOpen className="w-5 h-5 text-emerald-400" />
              <h2 className="font-semibold text-white text-sm">Cours & Résumés</h2>
              <p className="text-xs text-slate-400">Chapitres clairs pour Série {selectedSerie}</p>
            </button>

            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="text-left bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-emerald-700/50 rounded-2xl p-4 space-y-1.5 transition"
            >
              <FileCheck2 className="w-5 h-5 text-emerald-400" />
              <h2 className="font-semibold text-white text-sm">Annales Corrigées</h2>
              <p className="text-xs text-slate-400">Sujets & corrigés détaillés</p>
            </button>

            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="text-left bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-emerald-700/50 rounded-2xl p-4 space-y-1.5 transition"
            >
              <BrainCircuit className="w-5 h-5 text-emerald-400" />
              <h2 className="font-semibold text-white text-sm">Quiz & Flashcards</h2>
              <p className="text-xs text-slate-400">Entraînement rapide & mémorisation</p>
            </button>

            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="text-left bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-emerald-700/50 rounded-2xl p-4 space-y-1.5 transition"
            >
              <Headphones className="w-5 h-5 text-emerald-400" />
              <h2 className="font-semibold text-white text-sm">Mon Bac Audio</h2>
              <p className="text-xs text-slate-400">Lecture continue même hors écran audio</p>
            </button>
          </section>

          <section className="bg-gradient-to-br from-emerald-950/60 via-slate-900 to-slate-900 border border-emerald-800/40 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-emerald-300 text-xs font-medium">
                <CheckCircle2 className="w-4 h-4" />
                <span>Accès élève personnalisé • Série {selectedSerie}</span>
              </div>
              <p className="text-sm text-slate-300">
                Connecte-toi ou crée ton compte gratuitement pour discuter avec Tania et suivre tes
                révisions.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => openAuthModal('signup')}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition"
              >
                <span>Créer un compte</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="inline-flex items-center justify-center px-5 py-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 font-medium text-sm transition"
              >
                Se connecter
              </button>
            </div>
          </section>
        </main>
...
