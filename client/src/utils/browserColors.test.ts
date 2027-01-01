import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ModuleItemData } from '../pages/StoryModulePage/types';
import { activityPalette } from './activityPalette';
import {
  itemBrowserColors, loadingBrowserColors, loginBrowserColors, mapBrowserColors, resultBrowserColors, type BrowserTheme,
} from './browserColors';

const ARCHIVE = { top: '#1d1510', bottom: '#1d1510' };
const archive: BrowserTheme = { theme: 'case47', palette: activityPalette('case47') };
const nature: BrowserTheme = { palette: activityPalette() };
const custom: BrowserTheme = {
  theme: 'custom',
  customTheme: { mainColor: '#0f766e', stationsImage: '/s.png', roadmapImage: '/r.png' },
  palette: activityPalette('custom', { mainColor: '#0f766e' }),
};

function game(gameType: string, settings: Record<string, unknown> = {}): ModuleItemData {
  return { type: 'game', _id: 'g', name: 'g', gameType, settings } as ModuleItemData;
}

function station(stationType: string, settings: Record<string, unknown> = {}): ModuleItemData {
  return { type: 'station', _id: 's', name: 's', stationType, settings } as ModuleItemData;
}

const colorsOf = (item: ModuleItemData, look: BrowserTheme = archive, golf = false) => itemBrowserColors(item, look, golf);

test('every archive 47 game is surrounded by the archive brown', () => {
  const games = [
    game('trivia', { gameStyle: 'case47' }),
    game('order', { gameStyle: 'case47' }),
    game('trueFalse', { gameStyle: 'case47' }),
    game('puzzle', { puzzleVariant: 'jigsaw', jigsawTheme: 'case47' }),
    station('investigation', { investigationTheme: 'case47' }),
    station('case47'),
  ];
  games.forEach((item) => assert.deepEqual(colorsOf(item), ARCHIVE));
  ['riddle', 'video', 'avatar', 'feedback', 'ar', 'world'].forEach((type) => assert.deepEqual(colorsOf(station(type)), ARCHIVE));
});

test('a recoloured game is surrounded by its own colour', () => {
  const design = { background: { kind: 'color', color: '#0f766e' } };
  assert.deepEqual(colorsOf(game('trivia', { design })), { top: '#0a4d48', bottom: '#0a4d48' });
  assert.deepEqual(colorsOf(game('order', { gameStyle: 'neutral', design })), { top: '#0f766e', bottom: '#0f766e' });
  assert.deepEqual(colorsOf(game('trivia', { gameStyle: 'neutral', design: { background: { kind: 'color', color: '#7f1d1d' } } })), { top: '#350202', bottom: '#731111' });
  const jigsaw = game('puzzle', { puzzleVariant: 'jigsaw', jigsawTheme: 'custom', design });
  assert.deepEqual(colorsOf(jigsaw), { top: '#0f766e', bottom: '#0f766e' });
});

test('a game that cannot be recoloured ignores the colour of the activity', () => {
  const design = { background: { kind: 'color', color: '#0f766e' } };
  assert.equal(colorsOf(game('ballGame', { design })).bottom, '#7ec7e1');
});

test('a game over a picture takes the colour of the activity theme', () => {
  const design = { background: { kind: 'image', url: '/x.png' } };
  assert.deepEqual(colorsOf(game('trivia', { design })), ARCHIVE);
});

test('an untouched classic game keeps the colour of its own picture', () => {
  assert.equal(colorsOf(game('trivia'), nature).bottom, '#440e76');
  assert.equal(colorsOf(game('trueFalse'), nature).bottom, '#3f0968');
  assert.equal(colorsOf(game('order'), nature).bottom, '#3e5627');
  assert.equal(colorsOf(game('order'), nature, true).bottom, '#355a24');
  assert.equal(colorsOf(game('trivia', { gameStyle: 'neutral' }), nature).bottom, '#22137d');
});

test('stations continue the sky and the ground of the theme behind them', () => {
  assert.deepEqual(colorsOf(station('riddle'), nature), { top: '#b8e8f0', bottom: '#4b8838' });
  assert.deepEqual(colorsOf(station('avatar', { gameStyle: 'case47' }), nature), { top: '#0a0c10', bottom: '#0a0c10' });
});

test('a custom theme never falls back to the green of nature', () => {
  const dark = custom.palette.pageBottom;
  assert.deepEqual(colorsOf(station('riddle'), custom), { top: dark, bottom: dark });
  assert.deepEqual(mapBrowserColors(custom), { top: dark, bottom: dark });
  const own: BrowserTheme = { ...custom, customTheme: { ...custom.customTheme!, bgColor: '#123456' } };
  assert.equal(mapBrowserColors(own).bottom, '#123456');
  assert.equal(colorsOf(station('riddle'), own).top, '#123456');
});

test('login, loading and the final screens follow the palette of the activity', () => {
  const page = { top: '#4a3221', bottom: '#1d1510' };
  assert.deepEqual(resultBrowserColors(archive.palette), page);
  assert.deepEqual(loginBrowserColors(archive.palette), page);
  assert.deepEqual(loadingBrowserColors(archive.palette), page);
  assert.deepEqual(colorsOf(station('collage')), page);
  assert.equal(loginBrowserColors(nature.palette).bottom, '#8B2FC9');
  assert.equal(loadingBrowserColors(null).bottom, '#ffffff');
});
