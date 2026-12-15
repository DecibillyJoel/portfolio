import test from 'node:test';
import assert from 'node:assert/strict';
import { segmentOf, trails, trailFor } from '../src/data/breadcrumbs.js';

test('a record name glues into one address segment', () => {
  assert.equal(segmentOf('DisplayPort cable'), 'DisplayPortCable');
  assert.equal(segmentOf('SMSL SU-1'), 'SMSLSU-1');
  assert.equal(segmentOf('Babyface Pro FS'), 'BabyfaceProFS');
});

test('every site view declares one trail', () => {
  for (const address of ['about', 'certs', '404', 'portfolio', 'homelab']) {
    assert.match(trailFor(address), /\|$/, address);
  }
  assert.equal(trailFor('nothing-here'), null, 'no owner for an unknown address');
  assert.equal(trailFor('projects'), null, 'the Projects view carries no address');
});

test('every trail key reads as one address', () => {
  for (const address of Object.keys(trails)) {
    assert.match(address, /^[A-Za-z0-9][A-Za-z0-9/-]*$/, address);
  }
});

test('the site views carry the exact trails', () => {
  assert.equal(trails.about, 'About Me|');
  assert.equal(trails.certs, 'Certifications|');
  assert.equal(trails.projects, undefined, 'the Projects view carries no address');
  assert.equal(trails['404'], 'Dead Air|');
});

test('every project route names Projects then its own label', () => {
  assert.equal(trails.portfolio, 'Projects|portfolio|Portfolio|');
  assert.equal(trails.radio, 'Projects|portfolio|Maximum Slappage|');
  assert.equal(trails.game, 'Projects|portfolio|Smiles Sadistic Adventure|');
  assert.equal(trails.audio, 'Projects|portfolio|Audio Productions|');
  assert.equal(trails.homelab, 'Projects|portfolio|Homelab|');
});
