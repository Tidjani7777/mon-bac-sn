import { UserProfile, QuizQuestion } from '../types';

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODEL = 'llama-3.3-70b-versatile';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export async function askTaniaTutor(
  messages: ChatMessage[],
  profile: UserProfile
): Promise<string> {
  const apiKey = import.meta.env.VITE_GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("La clé API Groq (VITE_GROQ_API_KEY) n'est pas configurée dans l'environnement.");
  }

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

  const response = await fetch(GROQ_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages: [{ role: 'system', content: systemPrompt }, ...messages],
      temperature: 0.6,
      max_tokens: 1500
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Erreur Groq (${response.status}) : ${errText}`);
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content || "Désolée, je n'ai pas pu formuler de réponse.";
}

export async function generateQuizWithAI(
  subject: string,
  topic: string,
  serie: string
): Promise<QuizQuestion[]> {
  const apiKey = import.meta.env.VITE_GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("Clé VITE_GROQ_API_KEY manquante.");
  }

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

  const response = await fetch(GROQ_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages: [
        { role: 'system', content: 'Tu es un professeur expert du Baccalauréat au Sénégal. Tu réponds uniquement en JSON valide.' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.4
    })
  });

  if (!response.ok) throw new Error('Erreur lors de la génération IA.');
  const data = await response.json();
  const raw = data.choices?.[0]?.message?.content || '[]';
  const cleaned = raw.replace(/```json|```/g, '').trim();
  return JSON.parse(cleaned);
}
