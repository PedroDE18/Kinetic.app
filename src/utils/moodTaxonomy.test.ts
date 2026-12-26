import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_MOOD_WORDS, MOOD_QUADRANTS, resolveMoodCoordinates } from './moodTaxonomy';

test('HowWeFeel 2D Mood Meter defines all 4 spatial quadrants with 80 curated emotion words', () => {
  assert.equal(MOOD_QUADRANTS.length, 4);
  assert.equal(ALL_MOOD_WORDS.length, 80);
  for (const w of ALL_MOOD_WORDS) {
    assert.ok(w.pleasantness >= 1 && w.pleasantness <= 5);
    assert.ok(w.energy >= 1 && w.energy <= 5);
    assert.ok(w.labelEn.length > 0 && w.labelPt.length > 0);
  }
});

test('resolveMoodCoordinates scores all 4 AffectiveWeather quadrants accurately instead of collapsing to 3', () => {
  const radiant = resolveMoodCoordinates('radiant');
  const clear = resolveMoodCoordinates('clear');
  const overcast = resolveMoodCoordinates('overcast');
  const turbulent = resolveMoodCoordinates('turbulent');

  assert.ok(radiant.pleasantness > 4 && radiant.energy > 4);
  assert.ok(clear.pleasantness > 4 && clear.energy < 3);
  assert.ok(overcast.pleasantness < 2.5 && overcast.energy < 2.5);
  assert.ok(turbulent.pleasantness < 2.5 && turbulent.energy > 4);

  // Word-level lookup works in both EN and PT-BR
  const anxious = resolveMoodCoordinates('turbulent', 'anxious');
  assert.equal(anxious.quadrant, 'turbulent');
  assert.ok(anxious.pleasantness < 2);
  const sereno = resolveMoodCoordinates(undefined, 'Sereno');
  assert.equal(sereno.quadrant, 'clear');
  assert.ok(sereno.pleasantness > 4.5);
});
