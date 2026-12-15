import { UserProfile, QuizQuestion } from '../types';

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODEL: string = 'openai/gpt-oss-120b';
const GROQ_FALLBACK_MODEL: string = 'llama-3.1-8b-instant';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

async function requestGroqCompletion(
  model: string,
  messages: { role: string; content: string }[],
  temperature: number
): Promise<{ ok: boolean; status: number; text: string }> {
  const apiKey = import.meta.env.VITE_GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("La clé API Groq (VITE_GROQ_API_KEY) n'est pas configurée.");
  }

  const response = await fetch(GROQ_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens: 2048
    })
  });

  const text = await response.text();
  return { ok: response.ok, status: response.status, text };
}

async function callGroq(
  messages: { role: string; content: string }[],
  temperature = 0.5
): Promise<string> {
  let result = await requestGroqCompletion(GROQ_MODEL, messages, temperature);

  if (!result.ok && result.status === 404 && GROQ_MODEL !== GROQ_FALLBACK_MODEL) {
    result = await requestGroqCompletion(GROQ_FALLBACK_MODEL, messages, temperature);
  }

  if (!result.ok) {
    throw new Error(`Erreur Groq (${result.status}) : ${result.text}`);
  }

  const data = JSON.parse(result.text);
  return data.choices?.[0]?.message?.content || '';
}

export async function askTaniaTutor(
  messages: ChatMessage[],
  profile: UserProfile
): Promise<string> {
  const langInfo =
    profile.lv1 || profile.lv2
      ? `Langues vivantes choisies : LV1 = ${profile.lv1 || 'Non précisée'}, LV2 = ${profile.lv2 || 'Non précisée'}.`
      : '';

  const systemPrompt = `Tu es Tania, une tutrice pédagogique bienveillante, rigoureuse et encourageante dédiée aux élèves de Terminale au Sénégal sur la plateforme MonBac.
Tu t'exprimes au féminin (ex: "Je suis ravie de t'aider", "Je suis prête").
L'élève s'appelle ${profile.first_name} et prépare le Baccalauréat sénégalais en série ${profile.serie}. ${langInfo}

Tes règles pédagogiques :
1. Adapte toujours tes explications au programme officiel du Baccalauréat sénégalais et au niveau de la série ${profile.serie}.
2. Sois claire, structurée (étapes numérotées, formules explicites, exemples concrets) et chaleureuse.
3. Si l'élève te donne un exercice ou un sujet d'annale, guide-le pas à pas avec la méthodologie attendue le jour du Bac plutôt que de lui donner uniquement une réponse brute sans explication.
4. Réponds en français (sauf si l'élève te demande de pratiquer sa LV1 ou LV2).`;

  const reply = await callGroq([{ role: 'system', content: systemPrompt }, ...messages], 0.6);
  return reply || "Désolée, je n'ai pas pu formuler de réponse.";
}

export async function generateCourseWithAI(
  subject: string,
  topic: string,
  serie: string
): Promise<{ title: string; chapter: string; summary: string; content: string }> {
  const prompt = `Rédige une fiche de cours complète et structurée de niveau Terminale Sénégal (Série ${serie}) pour la matière "${subject}" sur le thème "${topic}".
Réponds UNIQUEMENT avec un objet JSON valide (sans markdown ni texte autour) respectant ce format :
{
  "title": "Titre précis de la leçon",
  "chapter": "Chapitre correspondant au programme sénégalais",
  "summary": "Résumé synthétique en 2 phrases",
  "content": "Cours complet bien structuré avec titres en majuscules, définitions clés, explications détaillées, exemples et points à retenir pour le Bac."
}`;

  const raw = await callGroq(
    [
      {
        role: 'system',
        content:
          'Tu es un professeur agrégé du programme officiel de Terminale au Sénégal. Tu réponds uniquement en JSON valide.'
      },
      { role: 'user', content: prompt }
    ],
    0.4
  );
  const cleaned = raw.replace(/```json|```/g, '').trim();
  return JSON.parse(cleaned);
}

export async function generateAnnaleCorrectionWithAI(
  subject: string,
  serie: string,
  subjectContent?: string,
  topicHint?: string
): Promise<{ title: string; subject_content: string; correction_content: string }> {
  const hasSubject = Boolean(subjectContent && subjectContent.trim().length > 15);

  const prompt = hasSubject
    ? `Voici un sujet d'annale du Baccalauréat Sénégalais en "${subject}" (Série ${serie}) :
"""
${subjectContent}
"""
Rédige un corrigé type complet, détaillé et méthodologique conforme aux attentes des correcteurs du Bac au Sénégal.
Réponds UNIQUEMENT avec un objet JSON valide (sans markdown ni texte autour) :
{
  "title": "Titre suggéré pour cette annale",
  "subject_content": ${JSON.stringify(subjectContent)},
  "correction_content": "Corrigé complet et détaillé (introduction, plan ou étapes de résolution, rédaction complète, conclusion et conseils méthodologiques)."
}`
    : `Crée un sujet type d'examen du Baccalauréat Sénégalais (Série ${serie}) en "${subject}" portant sur "${topicHint || 'le programme officiel'}", accompagné de son corrigé détaillé.
Réponds UNIQUEMENT avec un objet JSON valide (sans markdown ni texte autour) :
{
  "title": "Sujet type Bac Sénégal — ${subject}",
  "subject_content": "Énoncé complet du sujet d'examen",
  "correction_content": "Corrigé détaillé conforme aux critères de notation du Bac sénégalais"
}`;

  const raw = await callGroq(
    [
      {
        role: 'system',
        content:
          'Tu es un correcteur officiel du Baccalauréat au Sénégal. Tu réponds uniquement en JSON valide.'
      },
      { role: 'user', content: prompt }
    ],
    0.4
  );
  const cleaned = raw.replace(/```json|```/g, '').trim();
  return JSON.parse(cleaned);
}

export async function generateFlashcardsWithAI(
  subject: string,
  topic: string,
  serie: string
): Promise<{ front: string; back: string }[]> {
  const prompt = `Génère un paquet de 6 flashcards de révision de niveau Terminale Sénégal (Série ${serie}) en "${subject}" sur le thème "${topic}".
Réponds UNIQUEMENT avec un tableau JSON valide (sans markdown ni texte autour) respectant ce format :
[
  {
    "front": "Notion clé, date, formule ou question courte",
    "back": "Définition précise, explication ou réponse attendue au Bac"
  }
]`;

  const raw = await callGroq(
    [
      {
        role: 'system',
        content:
          'Tu es un professeur expert du Baccalauréat au Sénégal. Tu réponds uniquement en JSON valide.'
      },
      { role: 'user', content: prompt }
    ],
    0.4
  );
  const cleaned = raw.replace(/```json|```/g, '').trim();
  return JSON.parse(cleaned);
}

export async function generateQuizWithAI(
  subject: string,
  topic: string,
  serie: string
): Promise<QuizQuestion[]> {
  const prompt = `Génère un QCM de 4 questions de niveau Terminale Sénégal (Série ${serie}) sur la matière "${subject}" et le thème "${topic}".
Réponds UNIQUEMENT avec un tableau JSON valide (sans markdown ni texte autour) respectant strictement ce format :
[
  {
    "question": "Intitulé de la question ?",
    "options": ["Choix A", "Choix B", "Choix C", "Choix D"],
    "correctIndex": 0,
    "explanation": "Explication pédagogique claire de la bonne réponse."
  }
]`;

  const raw = await callGroq(
    [
      {
        role: 'system',
        content:
          'Tu es un professeur expert du Baccalauréat au Sénégal. Tu réponds uniquement en JSON valide.'
      },
      { role: 'user', content: prompt }
    ],
    0.4
  );
  const cleaned = raw.replace(/```json|```/g, '').trim();
  return JSON.parse(cleaned);
}
