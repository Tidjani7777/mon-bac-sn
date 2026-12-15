import { UserProfile, QuizQuestion } from '../types';

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODEL: string = 'openai/gpt-oss-120b';
const GROQ_FALLBACK_MODEL: string = 'llama-3.1-8b-instant';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

function extractAndParseJSON<T>(rawText: string): T {
  let cleaned = rawText
    .replace(/```json|```/gi, '')
    .trim();

  const firstBrace = cleaned.indexOf('{');
  const firstBracket = cleaned.indexOf('[');
  let startIdx = -1;

  if (firstBrace !== -1 && firstBracket !== -1) {
    startIdx = Math.min(firstBrace, firstBracket);
  } else if (firstBrace !== -1) {
    startIdx = firstBrace;
  } else if (firstBracket !== -1) {
    startIdx = firstBracket;
  }

  if (startIdx > 0) {
    cleaned = cleaned.slice(startIdx);
  }

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // Tente de réparer d'éventuels retours à la ligne bruts ou guillemets internes dans les valeurs
    let fixed = '';
    let inString = false;
    let escaped = false;

    for (let i = 0; i < cleaned.length; i++) {
      const ch = cleaned[i];
      if (escaped) {
        fixed += ch;
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        fixed += ch;
        escaped = true;
        continue;
      }
      if (ch === '"') {
        if (!inString) {
          inString = true;
          fixed += ch;
        } else {
          // Vérifie si ce guillemet ferme réellement la chaîne JSON
          const rest = cleaned.slice(i + 1).trimStart();
          if (
            rest.startsWith(',') ||
            rest.startsWith('}') ||
            rest.startsWith(']') ||
            rest.startsWith(':') ||
            rest.length === 0
          ) {
            inString = false;
            fixed += ch;
          } else {
            fixed += '\\"';
          }
        }
        continue;
      }
      if (inString && (ch === '\n' || ch === '\r')) {
        fixed += ch === '\n' ? '\\n' : '';
        continue;
      }
      fixed += ch;
    }

    try {
      return JSON.parse(fixed) as T;
    } catch {
      throw new Error(
        'La réponse générée par l’IA était trop longue ou incomplète. Réessaie avec un sujet plus concis ou clique à nouveau sur Générer.'
      );
    }
  }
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
      max_tokens: 4096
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
  const prompt = `Rédige une fiche de cours structurée et claire de niveau Terminale Sénégal (Série ${serie}) pour la matière "${subject}" sur le thème "${topic}".
Réponds UNIQUEMENT avec un objet JSON valide (sans markdown ni texte autour) respectant ce format :
{
  "title": "Titre précis de la leçon",
  "chapter": "Chapitre correspondant au programme sénégalais",
  "summary": "Résumé synthétique en 2 phrases",
  "content": "Cours structuré avec titres en majuscules, définitions clés, explications claires, exemples et points à retenir pour le Bac."
}`;

  const raw = await callGroq(
    [
      {
        role: 'system',
        content:
          'Tu es un professeur agrégé du programme officiel de Terminale au Sénégal. Tu réponds uniquement en JSON valide, sans sauts de ligne bruts non échappés.'
      },
      { role: 'user', content: prompt }
    ],
    0.4
  );
  return extractAndParseJSON(raw);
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
Rédige un corrigé type clair, structuré et méthodologique conforme aux attentes des correcteurs du Bac au Sénégal (sois concis et bien organisé pour tenir dans la réponse).
Réponds UNIQUEMENT avec un objet JSON valide (sans markdown ni texte autour) :
{
  "title": "Titre suggéré pour cette annale",
  "subject_content": ${JSON.stringify(subjectContent)},
  "correction_content": "Corrigé structuré (introduction, plan détaillé, développements essentiels, conclusion et conseils méthodologiques)."
}`
    : `Crée un sujet type d'examen du Baccalauréat Sénégalais (Série ${serie}) en "${subject}" portant sur "${topicHint || 'le programme officiel'}", accompagné de son corrigé structuré (reste concis et complet).
Réponds UNIQUEMENT avec un objet JSON valide (sans markdown ni texte autour) :
{
  "title": "Sujet type Bac Sénégal — ${subject}",
  "subject_content": "Énoncé clair du sujet d'examen",
  "correction_content": "Corrigé structuré conforme aux critères de notation du Bac sénégalais"
}`;

  const raw = await callGroq(
    [
      {
        role: 'system',
        content:
          'Tu es un correcteur officiel du Baccalauréat au Sénégal. Tu réponds uniquement en JSON valide, sans sauts de ligne bruts non échappés.'
      },
      { role: 'user', content: prompt }
    ],
    0.4
  );
  return extractAndParseJSON(raw);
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
  return extractAndParseJSON(raw);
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
  return extractAndParseJSON(raw);
}
