import realmsJson from '../../data/realms.json';
import enemiesJson from '../../data/enemies.json';
import memoriesJson from '../../data/memories.json';
import itemsJson from '../../data/items.json';
import puzzlesJson from '../../data/puzzles.json';

/**
 * Runtime integrity validator (Game Bible Section 36).
 * Reports broken ID references clearly without swallowing errors.
 */
export function validateRuntimeData(): string[] {
  const issues: string[] = [];
  const realmIds = new Set(realmsJson.realms.map((r) => r.id));
  const itemIds = new Set(itemsJson.items.map((i) => i.id));

  for (const r of realmsJson.realms) {
    if (r.nextRealmId && !realmIds.has(r.nextRealmId)) {
      issues.push(`Unknown nextRealmId "${r.nextRealmId}" in realm "${r.id}"`);
    }
    if (r.sealId && !itemIds.has(r.sealId)) {
      issues.push(`Unknown sealId "${r.sealId}" in realm "${r.id}"`);
    }
  }
  for (const e of enemiesJson.enemies) {
    if (!realmIds.has(e.realm)) issues.push(`Unknown realm "${e.realm}" on enemy "${e.id}"`);
  }
  for (const m of memoriesJson.memories) {
    if (!realmIds.has(m.realmId)) issues.push(`Unknown realmId "${m.realmId}" on memory "${m.id}"`);
  }
  for (const p of puzzlesJson.puzzles) {
    if (!realmIds.has(p.realmId)) issues.push(`Unknown realmId "${p.realmId}" on puzzle "${p.id}"`);
  }

  return issues;
}
