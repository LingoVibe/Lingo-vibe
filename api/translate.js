
import { franc } from "franc-min";

function splitText(text, maxLength = 150) {
  const words = text.match(/\S+\s*/g) || [];
  const chunks = [];
  let current = "";

  for (const word of words) {
    if (current.length + word.length > maxLength && current) {
      chunks.push(current.trim());
      current = "";
    }

    if (word.length > maxLength) {
      if (current) {
        chunks.push(current.trim());
        current = "";
      }

      for (let i = 0; i < word.length; i += maxLength) {
        chunks.push(word.slice(i, i + maxLength));
      }
    } else {
      current += word;
    }
  }

  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

const languages = {
  ht: "ht",
  fr: "fr",
  en: "en",
  es: "es",
  pt: "pt",
  de: "de",
  it: "it",
  ar: "ar",
  zh: "zh-CN"
};

const sourceLanguages = {
  hat: "ht",
  fra: "fr",
  eng: "en",
  spa: "es",
  por: "pt",
  deu: "de",
  ita: "it",
  ara: "ar",
  cmn: "zh-CN"
};

async function translateOne(text, source, target) {
  const chunks = splitText(text, 150);
  const translations = [];

  for (const chunk of chunks) {
    const url = new URL(
      "https://api.mymemory.translated.net/get"
    );

    url.searchParams.set("q", chunk);
    url.searchParams.set(
      "langpair",
      `${source}|${target}`
    );

    const response = await fetch(url);
    const data = await response.json();

    if (!response.ok || data.responseStatus !== 200) {
      throw new Error(
        data.responseDetails || "La traduction a échoué."
      );
    }

    translations.push(data.responseData.translatedText);
  }

  return translations.join(" ");
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Méthode non autorisée."
    });
  }

  try {
    const { text, target, segments } = req.body || {};

    if (!target || !languages[target.toLowerCase()]) {
      return res.status(400).json({
        error: "Langue cible manquante ou non prise en charge."
      });
    }

    const targetLanguage = languages[target.toLowerCase()];

    const videoSegments = Array.isArray(segments)
      ? segments.filter(item =>
          typeof item === "string" && item.trim()
        )
      : null;

    const fullText = (
      typeof text === "string" && text.trim()
        ? text.trim()
        : videoSegments
          ? videoSegments.join(" ")
          : ""
    );

    if (!fullText) {
      return res.status(400).json({
        error: "Texte à traduire manquant."
      });
    }

    const detectedLanguage = franc(fullText);
    const sourceLanguage = sourceLanguages[detectedLanguage];

    if (!sourceLanguage) {
      return res.status(400).json({
        error: "Langue non détectée. Essayez avec plus de texte."
      });
    }

    if (sourceLanguage === targetLanguage) {
      return res.status(200).json({
        detectedLanguage: sourceLanguage,
        translatedText: fullText,
        translatedSegments: videoSegments || null
      });
    }

    // Traduction normale du texte
    if (!videoSegments) {
      const translatedText = await translateOne(
        fullText,
        sourceLanguage,
        targetLanguage
      );

      return res.status(200).json({
        detectedLanguage: sourceLanguage,
        translatedText
      });
    }

    // Traduction séparée des phrases pour les sous-titres
    const translatedSegments = [];

    for (const segment of videoSegments) {
      const translated = await translateOne(
        segment.trim(),
        sourceLanguage,
        targetLanguage
      );

      translatedSegments.push(translated);
    }

    return res.status(200).json({
      detectedLanguage: sourceLanguage,
      translatedText: translatedSegments.join(" "),
      translatedSegments
    });

  } catch (error) {
    console.error("Translation error:", error);

    return res.status(502).json({
      error: error.message ||
        "Erreur de connexion au service de traduction."
    });
  }
}
