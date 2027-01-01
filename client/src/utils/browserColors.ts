import type { CustomThemeData, ModuleItemData } from '../pages/StoryModulePage/types';
import { CELLS_COLOR, isCellStation } from '../components/stations/avatar/cellLook';
import { DEFAULT_PALETTE, type ActivityPalette } from './activityPalette';
import { shadeHex } from './gameDesign';
import { newLookEdges } from './newLookColors';
import { embeddedLook, gameLooksFor, savedGameLook, type GameLookChoice } from './gameLook';
import { investigationSettings } from './investigationStation';

export interface BrowserColors {
  top: string;
  bottom: string;
}

interface ThemeColors {
  shell: string;
  sky: string;
  ground: string;
}

export interface BrowserTheme {
  theme?: string;
  customTheme?: CustomThemeData;
  palette: ActivityPalette;
}

const NATURE_COLORS: ThemeColors = { shell: '#8fb248', sky: '#b8e8f0', ground: '#4b8838' };

const THEME_COLORS: Record<string, ThemeColors> = {
  case47: { shell: '#1d1510', sky: '#1d1510', ground: '#1d1510' },
  ocean: { shell: '#428bad', sky: '#5ABED6', ground: '#0e3a58' },
  desert: { shell: '#D4A84B', sky: '#F0C860', ground: '#C89838' },
  office: { shell: '#8a7c6a', sky: '#ECE4D2', ground: '#E4DBC6' },
};

const ARCHIVE_COLOR = THEME_COLORS.case47.shell;
const GOLF_COLOR = '#355a24';
const MISSION_COLOR = '#ffffff';
const LOGIN_COLOR = '#8B2FC9';
const RAYS_SHADE = -0.35;

const CLASSIC_GAMES: Record<string, BrowserColors> = {
  trivia: solid('#440e76'),
  trueFalse: solid('#3f0968'),
  puzzle: solid('#134a27'),
  order: solid('#3e5627'),
  ballGame: solid('#7ec7e1'),
  trashSort: solid('#0f1923'),
};

const NEUTRAL_GAMES: Record<string, BrowserColors> = {
  trivia: { top: '#04033d', bottom: '#22137d' },
  trueFalse: solid('#0c3544'),
  puzzle: solid('#073436'),
  order: { top: '#67c0bc', bottom: '#115362' },
  investigation: solid('#0c3544'),
};

const COLLAGE_COLORS: BrowserColors = { top: '#12122a', bottom: '#2a1045' };

function solid(color: string): BrowserColors {
  return { top: color, bottom: color };
}

function paletteColors(palette: ActivityPalette): BrowserColors {
  return { top: palette.pageTop, bottom: palette.pageBottom };
}

function lookColors(type: string, look: GameLookChoice, surroundings: BrowserColors): BrowserColors {
  if (look.style === 'case47') return solid(ARCHIVE_COLOR);
  const { background } = look.design;
  if (background?.kind === 'image') return surroundings;
  if (background?.kind === 'color') {
    if (look.style === 'classic') return solid(shadeHex(background.color, RAYS_SHADE));
    return newLookEdges(type, NEUTRAL_GAMES[type] ?? surroundings, background.color);
  }
  return (look.style === 'neutral' ? NEUTRAL_GAMES : CLASSIC_GAMES)[type] ?? surroundings;
}

function gameColors(type: string, settings: Record<string, unknown>, surroundings: BrowserColors): BrowserColors {
  if (gameLooksFor(type).length === 0) return CLASSIC_GAMES[type] ?? surroundings;
  return lookColors(type, savedGameLook(type, settings), surroundings);
}

function investigationColors(settings: Record<string, unknown> | undefined, legacy: boolean, surroundings: BrowserColors): BrowserColors {
  const { investigationTheme, design } = investigationSettings(settings, legacy);
  return lookColors('investigation', embeddedLook(investigationTheme, design), surroundings);
}

function stationColors({ theme, customTheme, palette }: BrowserTheme): BrowserColors {
  if (customTheme?.bgColor) return solid(customTheme.bgColor);
  if (customTheme?.stationsImage) return solid(palette.pageBottom);
  const { sky, ground } = themeColors(theme);
  return { top: sky, bottom: ground };
}

function themeColors(theme: string | undefined): ThemeColors {
  return (theme && THEME_COLORS[theme]) || NATURE_COLORS;
}

export function mapBrowserColors({ theme, customTheme, palette }: BrowserTheme): BrowserColors {
  if (customTheme?.bgColor) return solid(customTheme.bgColor);
  return solid(customTheme?.roadmapImage ? palette.pageBottom : themeColors(theme).shell);
}

export function itemBrowserColors(item: ModuleItemData, look: BrowserTheme, golfOpen: boolean): BrowserColors {
  const surroundings = stationColors(look);
  if (item.type === 'mission') return solid(MISSION_COLOR);
  if (item.type === 'game') {
    return golfOpen && item.gameType === 'order' ? solid(GOLF_COLOR) : gameColors(item.gameType, item.settings, surroundings);
  }
  if (item.type !== 'station') return surroundings;
  if (isCellStation(item)) return solid(CELLS_COLOR);
  if (item.stationType === 'investigation' || item.stationType === 'case47') {
    return investigationColors(item.settings, item.stationType === 'case47', surroundings);
  }
  if (item.stationType === 'collage') {
    return look.palette === DEFAULT_PALETTE ? COLLAGE_COLORS : paletteColors(look.palette);
  }
  return surroundings;
}

export function resultBrowserColors(palette: ActivityPalette): BrowserColors {
  return paletteColors(palette);
}

export function loginBrowserColors(palette: ActivityPalette | null): BrowserColors {
  return !palette || palette === DEFAULT_PALETTE ? solid(LOGIN_COLOR) : paletteColors(palette);
}

export function loadingBrowserColors(palette: ActivityPalette | null): BrowserColors {
  return palette ? loginBrowserColors(palette) : solid('#ffffff');
}
