import { RelationshipUpdate } from './provider';

export function parseBioResponse(response: string): { newBio: string } | null {
  if (!response || !response.trim()) {
    return null;
  }

  let cleaned = response.trim();
  // Some models add labels like "Bio:" or "New biography:".
  const labelMatch = cleaned.match(/^(?:new\s*bio(?:graphy)?|bio(?:graphy)?)[\s:\n]*/i);
  if (labelMatch) {
    cleaned = cleaned.slice(labelMatch[0].length).trim();
  }

  // If there are trailing markers, strip common suffixes.
  cleaned = cleaned.replace(/^("|'|`)+/, '').replace(/("|'|`)+$/, '').trim();

  if (!cleaned) {
    return null;
  }

  return { newBio: cleaned };
}

export function parseRelationshipResponse(response: string): RelationshipUpdate | null {
  if (!response || !response.trim()) {
    return null;
  }

  const normalized = response.trim();

  // Identify trust change numeric value if included.
  let trustChange = 0;
  const trustMatch = normalized.match(/trust(?:\s*change)?\s*[:=]?\s*([+\-]?\d+)/i);
  if (trustMatch) {
    trustChange = parseInt(trustMatch[1], 10) || 0;
  }

  // Identify a short description from model output.
  let description = normalized;
  const descMatch = normalized.match(/description\s*[:=]\s*(.+)/i);
  if (descMatch) {
    description = descMatch[1].trim();
  } else {
    // Remove trust line if present.
    description = normalized.replace(/trust(?:\s*change)?\s*[:=]?\s*[+\-]?\d+/i, '').trim();
  }

  description = description.replace(/^["'`]|["'`]$/g, '').trim();

  if (!description) {
    return null;
  }

  return { description, trustChange };
}
