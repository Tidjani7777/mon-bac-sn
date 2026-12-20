import { useCallback, useMemo, useState } from 'react';
import { useAppHistoryBack } from './hooks/useAppHistoryBack';

type AppSection =
  | 'dashboard'
  | 'courses'
  | 'audio'
  | 'annales'
  | 'quiz'
  | 'flashcards'
  | 'tania'
  | 'account'
  | 'admin';

// Dans ton composant principal (ex. AuthenticatedAppShell) :
const [section, setSection] = useState<AppSection>('dashboard');
const [openSubject, setOpenSubject] = useState<string | null>(null);
const [openCourse, setOpenCourse] = useState<{ id?: string | number } | null>(null);
const [activeModal, setActiveModal] = useState<string | null>(null);

// Clé unique représentant l'écran exact affiché
const navigationKey = useMemo(
  () =>
    [
      section,
      openSubject ?? '',
      openCourse?.id ?? (openCourse ? 'open' : ''),
      activeModal ?? '',
    ].join('|'),
  [section, openSubject, openCourse, activeModal]
);

const handleStepBack = useCallback((): boolean => {
  // 1. Fermer une modale / fenêtre ouverte en priorité
  if (activeModal) {
    setActiveModal(null);
    return true;
  }
  // 2. Dans Cours : fermer le chapitre puis la matière
  if (section === 'courses' && openCourse) {
    setOpenCourse(null);
    return true;
  }
  if (section === 'courses' && openSubject) {
    setOpenSubject(null);
    return true;
  }
  // 3. Depuis n'importe quelle autre page, revenir au tableau de bord
  if (section !== 'dashboard') {
    setOpenCourse(null);
    setOpenSubject(null);
    setSection('dashboard');
    return true;
  }
  // 4. Déjà sur le dashboard sans modale : laisser le téléphone quitter normalement
  return false;
}, [activeModal, section, openCourse, openSubject]);

const { navigateBack } = useAppHistoryBack(navigationKey, handleStepBack);

const handleUiBack = () => {
  navigateBack(() => {
    handleStepBack();
  });
};
