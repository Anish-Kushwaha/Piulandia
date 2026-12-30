import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));

const realmsData = readJson('data/realms.json');
const enemiesData = readJson('data/enemies.json');
const memoriesData = readJson('data/memories.json');
const dialogueData = readJson('data/dialogue.json');
const itemsData = readJson('data/items.json');
const puzzlesData = readJson('data/puzzles.json');
const creditsData = readJson('data/credits.json');

const errors = [];
const realmIds = new Set(realmsData.realms.map((r) => r.id));
const itemIds = new Set(itemsData.items.map((i) => i.id));
const memIds = new Set(memoriesData.memories.map((m) => m.id));

if (realmsData.realms.length !== 8) {
  errors.push(`Expected 8 realms, found ${realmsData.realms.length}`);
}

for (const realm of realmsData.realms) {
  if (realm.nextRealmId && !realmIds.has(realm.nextRealmId)) {
    errors.push(`Realm ${realm.id} references unknown nextRealmId: ${realm.nextRealmId}`);
  }
  if (realm.sealId && !itemIds.has(realm.sealId)) {
    errors.push(`Realm ${realm.id} references unknown sealId: ${realm.sealId}`);
  }
}

for (const enemy of enemiesData.enemies) {
  if (!realmIds.has(enemy.realm)) {
    errors.push(`Enemy ${enemy.id} references unknown realm: ${enemy.realm}`);
  }
}

for (const mem of memoriesData.memories) {
  if (!realmIds.has(mem.realmId)) {
    errors.push(`Memory ${mem.id} references unknown realmId: ${mem.realmId}`);
  }
  if (mem.revisionOf && !memIds.has(mem.revisionOf)) {
    errors.push(`Memory ${mem.id} references unknown revisionOf: ${mem.revisionOf}`);
  }
}

for (const item of itemsData.items) {
  if (!realmIds.has(item.realmId)) {
    errors.push(`Item ${item.id} references unknown realmId: ${item.realmId}`);
  }
}

for (const puzzle of puzzlesData.puzzles) {
  if (!realmIds.has(puzzle.realmId)) {
    errors.push(`Puzzle ${puzzle.id} references unknown realmId: ${puzzle.realmId}`);
  }
}

// Canon check: never refer to Piuu as "her name was Piulandia" or "named Piulandia"
const textBlob = JSON.stringify({ memoriesData, dialogueData, itemsData });
if (/name (?:is|was) piulandia|named piulandia|called piulandia/i.test(textBlob)) {
  errors.push('Canon violation: Piulandia must never be used as Piuu’s personal name.');
}

if (!creditsData.assets || creditsData.assets.length === 0) {
  errors.push('Credits manifest must list at least one asset entry.');
}

if (errors.length > 0) {
  console.error('Validation FAILED:\n' + errors.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}

console.log(
  `Validation PASSED: ${realmsData.realms.length} realms, ${enemiesData.enemies.length} enemies, ${memoriesData.memories.length} memories, ${itemsData.items.length} items, ${puzzlesData.puzzles.length} puzzles.`
);
