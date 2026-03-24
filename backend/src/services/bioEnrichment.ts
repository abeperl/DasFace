/**
 * Bio Enrichment Service
 * 
 * Automatically finds and links biographical information for Gedolim
 * from Hebrew Wikipedia, Sefaria, and other Jewish sources.
 */

interface EnrichedBio {
  wikipediaUrl?: string;
  wikipediaExcerpt?: string;
  seforiaUrl?: string;
  yeshivaPediaUrl?: string;
  suggestedBioHe?: string;
  suggestedBioEn?: string;
  famousSefarim?: string[];
  birthYear?: number;
  deathYear?: number;
}

/**
 * Search Hebrew Wikipedia for a Gadol
 */
async function searchHebrewWikipedia(
  nameHebrew: string,
  nameEnglish: string
): Promise<{ url?: string; excerpt?: string }> {
  try {
    // Try Hebrew name first
    const heSearchUrl = `https://he.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(nameHebrew)}&limit=5&format=json`;
    
    const heResponse = await fetch(heSearchUrl);
    const heData = await heResponse.json();
    
    // OpenSearch returns: [query, [titles], [descriptions], [urls]]
    if (heData[3] && heData[3].length > 0) {
      // Try to find a result that looks like a rabbi (contains רב, רבי, הרב, אדמו"ר, etc.)
      const rabbiKeywords = ["רב", "רבי", "הרב", "אדמו\"ר", "גאון", "מקובל", "פוסק"];
      
      for (let i = 0; i < heData[1].length; i++) {
        const title = heData[1][i] as string;
        const description = heData[2][i] as string;
        const url = heData[3][i] as string;
        
        // Check if this looks like a rabbi article
        if (rabbiKeywords.some(kw => title.includes(kw) || description.includes(kw))) {
          // Fetch excerpt
          const excerpt = await getWikipediaExcerpt(title, "he");
          return { url, excerpt };
        }
      }
      
      // If no rabbi-specific result, return first result
      const excerpt = await getWikipediaExcerpt(heData[1][0], "he");
      return { url: heData[3][0], excerpt };
    }
    
    // Try English Wikipedia as fallback
    const enSearchUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(nameEnglish)}&limit=5&format=json`;
    const enResponse = await fetch(enSearchUrl);
    const enData = await enResponse.json();
    
    if (enData[3] && enData[3].length > 0) {
      for (let i = 0; i < enData[1].length; i++) {
        const title = enData[1][i] as string;
        const description = enData[2][i] as string;
        const url = enData[3][i] as string;
        
        // Check if this looks like a rabbi article
        if (["rabbi", "rebbe", "rosh yeshiva", "hasidic"].some(
          kw => title.toLowerCase().includes(kw) || description.toLowerCase().includes(kw)
        )) {
          const excerpt = await getWikipediaExcerpt(title, "en");
          return { url, excerpt };
        }
      }
    }
    
    return {};
  } catch (error) {
    console.error("Wikipedia search error:", error);
    return {};
  }
}

/**
 * Get Wikipedia article excerpt
 */
async function getWikipediaExcerpt(
  title: string,
  lang: "he" | "en"
): Promise<string | undefined> {
  try {
    const url = `https://${lang}.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=true&explaintext=true&titles=${encodeURIComponent(title)}&format=json`;
    
    const response = await fetch(url);
    const data = await response.json();
    
    const pages = data.query?.pages;
    if (pages) {
      const pageId = Object.keys(pages)[0];
      const extract = pages[pageId]?.extract;
      
      // Return first 500 chars
      if (extract) {
        return extract.substring(0, 500) + (extract.length > 500 ? "..." : "");
      }
    }
    
    return undefined;
  } catch (error) {
    console.error("Wikipedia excerpt error:", error);
    return undefined;
  }
}

/**
 * Search Sefaria for a person
 */
async function searchSefaria(
  nameHebrew: string,
  nameEnglish: string
): Promise<string | undefined> {
  try {
    // Sefaria has author pages at /person/{name}
    // First check if page exists
    const encodedName = encodeURIComponent(nameEnglish.replace(/\s+/g, "_"));
    const url = `https://www.sefaria.org/api/name/${encodedName}?ref=0`;
    
    const response = await fetch(url);
    if (response.ok) {
      const data = await response.json();
      if (data.is_ref === false && data.type === "Person") {
        return `https://www.sefaria.org/person/${encodedName}`;
      }
    }
    
    return undefined;
  } catch (error) {
    console.error("Sefaria search error:", error);
    return undefined;
  }
}

/**
 * Search for related sefarim on Sefaria
 */
async function findSefarim(authorName: string): Promise<string[]> {
  try {
    const url = `https://www.sefaria.org/api/texts/author/${encodeURIComponent(authorName)}`;
    
    const response = await fetch(url);
    if (response.ok) {
      const data = await response.json();
      if (Array.isArray(data)) {
        return data.slice(0, 5).map((item: any) => item.title || item);
      }
    }
    
    return [];
  } catch (error) {
    console.error("Sefaria sefarim search error:", error);
    return [];
  }
}

/**
 * Main enrichment function - call when approving a submission
 */
export async function enrichGadolBio(
  nameHebrew: string,
  nameEnglish: string,
  existingBio?: string
): Promise<EnrichedBio> {
  const results: EnrichedBio = {};
  
  // Search Wikipedia (parallel with Sefaria)
  const [wikiResult, seforiaUrl, sefarim] = await Promise.all([
    searchHebrewWikipedia(nameHebrew, nameEnglish),
    searchSefaria(nameHebrew, nameEnglish),
    findSefarim(nameEnglish),
  ]);
  
  if (wikiResult.url) {
    results.wikipediaUrl = wikiResult.url;
    results.wikipediaExcerpt = wikiResult.excerpt;
    
    // Use Wikipedia excerpt as suggested bio if none provided
    if (!existingBio && wikiResult.excerpt) {
      // Clean up and shorten for app display
      const cleanExcerpt = wikiResult.excerpt
        .replace(/\[\d+\]/g, "") // Remove citation brackets
        .replace(/\s+/g, " ")    // Normalize whitespace
        .trim();
      
      // Take first 2-3 sentences
      const sentences = cleanExcerpt.match(/[^.!?]+[.!?]+/g) || [];
      results.suggestedBioHe = sentences.slice(0, 3).join(" ");
    }
  }
  
  if (seforiaUrl) {
    results.seforiaUrl = seforiaUrl;
  }
  
  if (sefarim.length > 0) {
    results.famousSefarim = sefarim;
  }
  
  return results;
}

/**
 * Extract birth/death years from Wikipedia text
 */
export function extractYears(text: string): { birth?: number; death?: number } {
  // Hebrew year pattern: ה'תשפ"ד or תשפ"ד
  // Gregorian pattern: (1920-2024) or born 1920, died 2024
  
  const hebrewYearPattern = /[הת]'?([תשרקצפעסנמלכיטחזוהדגבא"]+)/g;
  const gregorianPattern = /\((\d{4})\s*[-–]\s*(\d{4})\)/;
  const bornDiedPattern = /(?:born|נולד)[^\d]*(\d{4}).*(?:died|נפטר)[^\d]*(\d{4})/i;
  
  const gregorianMatch = text.match(gregorianPattern);
  if (gregorianMatch) {
    return {
      birth: parseInt(gregorianMatch[1]),
      death: parseInt(gregorianMatch[2]),
    };
  }
  
  const bornDiedMatch = text.match(bornDiedPattern);
  if (bornDiedMatch) {
    return {
      birth: parseInt(bornDiedMatch[1]),
      death: parseInt(bornDiedMatch[2]),
    };
  }
  
  return {};
}

export default {
  enrichGadolBio,
  extractYears,
};
