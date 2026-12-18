export interface ExtractedCourseFromPdf {
  titre: string;
  chapitre: string;
  resume_court: string;
  contenu_detaille: string;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const base64 = result.split(",")[1];
      if (!base64) {
        reject(new Error("Impossible de lire le fichier PDF en base64."));
        return;
      }
      resolve(base64);
    };
    reader.onerror = () => reject(new Error("Erreur de lecture du PDF."));
    reader.readAsDataURL(file);
  });
}

export async function extractCourseFromPdf(params: {
  file: File;
  series: string;
  subject: string;
}): Promise<ExtractedCourseFromPdf> {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Clé VITE_GEMINI_API_KEY manquante dans les variables d'environnement.");
  }

  if (params.file.type !== "application/pdf") {
    throw new Error("Veuillez sélectionner un fichier au format PDF.");
  }

  const maxSizeBytes = 15 * 1024 * 1024; // 15 Mo
  if (params.file.size > maxSizeBytes) {
    throw new Error("Le PDF dépasse 15 Mo. Découpez-le par chapitre avant l'import.");
  }

  const base64Data = await fileToBase64(params.file);

  const prompt = `
Tu es un assistant pédagogique expert du programme du Baccalauréat au Sénégal (Série ${params.series}, matière : ${params.subject}).
Analyse ce PDF de cours et retranscris-en l'intégralité de manière claire, fidèle et structurée.
Ne fais PAS un résumé court à la place du cours : conserve toutes les définitions, propriétés, théorèmes, exemples, méthodes et étapes importantes.
Écris les formules mathématiques et scientifiques de façon lisible en texte/Markdown.

Réponds UNIQUEMENT avec un JSON valide respectant exactement cette structure :
{
  "titre": "Titre précis de la leçon",
  "chapitre": "Nom ou numéro du chapitre",
  "resume_court": "Résumé en 2 à 4 phrases maximum",
  "contenu_detaille": "Intégralité du cours structuré en Markdown (titres, listes, exemples, exercices corrigés si présents)"
}
`.trim();

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              {
                inline_data: {
                  mime_type: "application/pdf",
                  data: base64Data,
                },
              },
              { text: prompt },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.2,
        },
      }),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Erreur API IA (${response.status}) : ${errorText}`);
  }

  const data = await response.json();
  const rawText: string | undefined =
    data?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!rawText) {
    throw new Error("L'IA n'a renvoyé aucun contenu pour ce PDF.");
  }

  const parsed = JSON.parse(rawText) as Partial<ExtractedCourseFromPdf>;

  return {
    titre: String(parsed.titre || params.file.name.replace(/\.pdf$/i, "")).trim(),
    chapitre: String(parsed.chapitre || "").trim(),
    resume_court: String(parsed.resume_court || "").trim(),
    contenu_detaille: String(parsed.contenu_detaille || "").trim(),
  };
}
