const API_URL = 'http://localhost:3001';

export interface NpcSummary {
  id: string;
  name: string;
  sprite: string;
  x: number;
  y: number;
  direction: string;
}

export async function fetchNpcs(): Promise<NpcSummary[]> {
  const res = await fetch(`${API_URL}/npcs`);
  if (!res.ok) throw new Error('Failed to fetch NPCs');
  return res.json();
}