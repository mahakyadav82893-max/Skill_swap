import { UserSkill } from './types';

export async function callGemini(prompt: string, json = false): Promise<string | null> {
  try {
    const res = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/gemini`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ prompt, json }),
      },
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || typeof data.text !== 'string') return null;
    return data.text;
  } catch {
    return null;
  }
}

export function parseJsonLoose<T>(text: string | null): T | null {
  if (!text) return null;
  const cleaned = text.replace(/```json|```/g, '').trim();
  const start = cleaned.search(/[[{]/);
  if (start === -1) return null;
  try {
    return JSON.parse(cleaned.slice(start)) as T;
  } catch {
    return null;
  }
}

/**
 * Local fallback matcher: users whose "want" skills match the current user's
 * "offer" skills (and vice versa) score highest. Used to seed matches and as
 * a safety net when AI is unavailable.
 */
export function computeMatchScore(
  mySkills: UserSkill[],
  theirSkills: UserSkill[],
): { score: number; theyTeach: string[]; youTeach: string[] } {
  const iWant = new Set(mySkills.filter((s) => s.kind === 'want').map((s) => norm(s.skill_name)));
  const iOffer = new Set(mySkills.filter((s) => s.kind === 'offer').map((s) => norm(s.skill_name)));
  const theyTeach: string[] = [];
  const youTeach: string[] = [];

  let score = 0;
  for (const s of theirSkills) {
    if (s.kind === 'offer' && iWant.has(norm(s.skill_name))) {
      score += 40;
      theyTeach.push(s.skill_name);
    }
  }
  for (const s of theirSkills) {
    if (s.kind === 'want' && iOffer.has(norm(s.skill_name))) {
      score += 40;
      youTeach.push(s.skill_name);
    }
  }
  // small bonus for category overlap
  const myCats = new Set(mySkills.map((s) => s.category));
  const theirCats = new Set(theirSkills.map((s) => s.category));
  myCats.forEach((c) => {
    if (theirCats.has(c)) score += 5;
  });
  return { score: Math.min(100, score), theyTeach, youTeach };
}

function norm(s: string) {
  return s.trim().toLowerCase();
}

/**
 * Local fallback recommendations derived from what the user wants to learn:
 * suggest community members who teach those skills, plus generic study tips.
 */
export function localRecommendations(
  mySkills: UserSkill[],
  communitySkills: UserSkill[],
): string[] {
  const wants = mySkills.filter((s) => s.kind === 'want').map((s) => s.skill_name);
  if (wants.length === 0) {
    return ['Add a few skills you want to learn to unlock personalized recommendations.'];
  }
  const tips = wants.slice(0, 3).map((skill) => {
    const teachers = communitySkills.filter(
      (s) => s.kind === 'offer' && s.skill_name.trim().toLowerCase() === skill.trim().toLowerCase(),
    );
    const n = teachers.length;
    return n > 0
      ? `${skill}: ${n} member${n > 1 ? 's' : ''} can teach this right now — send them a match request from Discover.`
      : `${skill}: no one teaches this yet — post in the community forum to find a teacher.`;
  });
  return tips;
}
