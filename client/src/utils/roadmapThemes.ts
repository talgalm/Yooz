export interface RoadmapThemeKit {
  containerBg: string;
  headerGradient: string;
  headerBorder: string;
  headerIconColor: string;
  sceneBgTop: string;
  sceneBgMid: string;
  sceneBgBottom: string;
  roadBorder: string;
  roadSurface: string;
  roadCenterLine: string;
  nodeActiveBorder: string;
  nodeActiveBg: string;
  nodeCompletedBorder: string;
  nodeCompletedBg: string;
  nodeLockedBorder: string;
  nodeLockedBg: string;
  nodeNumberColor: string;
  nodeLabelColor: string;
  nodeLabelShadow: string;
  pulseRingColor: string;
  showFish: boolean;
  showClouds: boolean;
  showTumbleweed: boolean;
  showHouses: boolean;
  showSideWaves: boolean;
  showAirplane?: boolean;
  showBalloon?: boolean;
  showGridPattern?: boolean;
  gridLineColor?: string;
  gridSize?: number;
  hideRoad?: boolean;
  decorationCategories: string[];
}

export const NATURE_THEME: RoadmapThemeKit = {
  containerBg: '#8fb247',
  headerGradient: 'linear-gradient(135deg, rgba(45,80,22,0.92) 0%, rgba(56,100,30,0.88) 100%)',
  headerBorder: 'rgba(255,255,255,0.08)',
  headerIconColor: '#ffffff',
  sceneBgTop: '#8fb248',
  sceneBgMid: '#8fb248',
  sceneBgBottom: '#8fb248',
  roadBorder: '#2a1a0a',
  roadSurface: '#3A291A',
  roadCenterLine: 'rgba(255,255,255,.14)',
  nodeActiveBorder: '#6c5ce7',
  nodeActiveBg: '#d4e84e',
  nodeCompletedBorder: '#1e4d24',
  nodeCompletedBg: '#d4e84e',
  nodeLockedBorder: '#444444',
  nodeLockedBg: '#c8cc88',
  nodeNumberColor: '#fff',
  nodeLabelColor: '#fff',
  nodeLabelShadow: '0 1px 4px rgba(0,0,0,.6)',
  pulseRingColor: 'rgba(180,210,50,.5)',
  showFish: false,
  showClouds: true,
  showTumbleweed: false,
  showHouses: true,
  showSideWaves: true,
  decorationCategories: ['Trees', 'Bushes', 'Grass', 'Rocks', 'Water', 'Clouds', 'Shadows'],
};

export const GANEI_YEHOSHUA_THEME: RoadmapThemeKit = {
  ...NATURE_THEME,
  showClouds: false,
  showHouses: false,
  showBalloon: true,
};

export const OCEAN_THEME: RoadmapThemeKit = {
  containerBg: '#428bad',
  headerGradient: 'linear-gradient(135deg, rgba(34,72,98,0.94) 0%, rgba(50,105,140,0.90) 100%)',
  headerBorder: 'rgba(255,255,255,0.10)',
  headerIconColor: '#ffffff',
  sceneBgTop: '#428bad',
  sceneBgMid: '#428bad',
  sceneBgBottom: '#428bad',
  roadBorder: '#5A4020',
  roadSurface: '#C4A86A',
  roadCenterLine: 'rgba(255,255,255,.18)',
  nodeActiveBorder: '#1B8EC4',
  nodeActiveBg: '#5ED4F5',
  nodeCompletedBorder: '#0d4d38',
  nodeCompletedBg: '#5ED4F5',
  nodeLockedBorder: '#5A8898',
  nodeLockedBg: '#7FAAB8',
  nodeNumberColor: '#fff',
  nodeLabelColor: '#E0F4FF',
  nodeLabelShadow: '0 1px 4px rgba(0,0,0,.5)',
  pulseRingColor: 'rgba(94,212,245,.5)',
  showFish: true,
  showClouds: false,
  showTumbleweed: false,
  showHouses: false,
  showSideWaves: true,
  decorationCategories: ['Coral', 'Seaweed', 'OceanRocks', 'Bubbles'],
};

export const DESERT_THEME: RoadmapThemeKit = {
  containerBg: '#c9983a',
  headerGradient: 'linear-gradient(135deg, rgba(120,70,20,0.94) 0%, rgba(150,90,30,0.90) 100%)',
  headerBorder: 'rgba(255,255,255,0.08)',
  headerIconColor: '#ffffff',
  sceneBgTop: '#c9983a',
  sceneBgMid: '#c9983a',
  sceneBgBottom: '#c9983a',
  roadBorder: '#3A2510',
  roadSurface: '#6B4F30',
  roadCenterLine: 'rgba(255,255,255,.12)',
  nodeActiveBorder: '#C87020',
  nodeActiveBg: '#F0C860',
  nodeCompletedBorder: '#2d4a22',
  nodeCompletedBg: '#F0C860',
  nodeLockedBorder: '#A09070',
  nodeLockedBg: '#C8B888',
  nodeNumberColor: '#fff',
  nodeLabelColor: '#FFF8E8',
  nodeLabelShadow: '0 1px 4px rgba(0,0,0,.5)',
  pulseRingColor: 'rgba(240,200,96,.5)',
  showFish: false,
  showClouds: false,
  showTumbleweed: true,
  showHouses: false,
  showSideWaves: true,
  decorationCategories: ['Cactus', 'DesertRocks', 'SandDunes', 'DesertPlants'],
};

export const OFFICE_THEME: RoadmapThemeKit = {
  containerBg: '#8a7c6a',
  headerGradient: 'linear-gradient(135deg, rgba(101,82,59,0.94) 0%, rgba(120,98,72,0.90) 100%)',
  headerBorder: 'rgba(255,255,255,0.10)',
  headerIconColor: '#ffffff',
  sceneBgTop: '#ECE4D2',
  sceneBgMid: '#E8E0CC',
  sceneBgBottom: '#E4DBC6',
  roadBorder: '#6B5A3E',
  roadSurface: '#A88B5F',
  roadCenterLine: 'rgba(255,255,255,.18)',
  nodeActiveBorder: '#6B5A3E',
  nodeActiveBg: '#E8C878',
  nodeCompletedBorder: '#4A3A22',
  nodeCompletedBg: '#E8C878',
  nodeLockedBorder: '#9A8A70',
  nodeLockedBg: '#C8BCA0',
  nodeNumberColor: '#fff',
  nodeLabelColor: '#3A2E1E',
  nodeLabelShadow: '0 1px 3px rgba(255,255,255,.4)',
  pulseRingColor: 'rgba(232,200,120,.5)',
  showFish: false,
  showClouds: false,
  showTumbleweed: false,
  showHouses: false,
  showSideWaves: false,
  showAirplane: true,
  showGridPattern: true,
  gridLineColor: 'rgba(140,118,82,0.18)',
  gridSize: 32,
  decorationCategories: [],
};

export const CASE47_MAP = '/assets/games/investigation/art/maps.webp';

const CASE47_THEME: RoadmapThemeKit = {
  ...NATURE_THEME,
  containerBg: '#1d1510',
  headerGradient: 'linear-gradient(#382619, #1d1510)',
  headerBorder: '#966b38',
  headerIconColor: '#ffe6b0',
  sceneBgTop: '#1d1510',
  sceneBgMid: '#4a3221',
  sceneBgBottom: '#241910',
  roadBorder: '#29180e',
  roadSurface: '#ae7639',
  roadCenterLine: '#ffe3a3',
  nodeActiveBorder: '#f4b752',
  nodeActiveBg: '#de8117',
  nodeCompletedBorder: '#c99b54',
  nodeCompletedBg: '#19563b',
  nodeLockedBorder: '#97784b',
  nodeLockedBg: '#302923',
  showClouds: false,
  showHouses: false,
  showSideWaves: false,
  decorationCategories: [],
};

export function getThemeKit(theme?: string): RoadmapThemeKit {
  switch (theme) {
    case 'case47':         return CASE47_THEME;
    case 'ocean':          return OCEAN_THEME;
    case 'desert':         return DESERT_THEME;
    case 'office':         return OFFICE_THEME;
    case 'ganei-yehoshua': return GANEI_YEHOSHUA_THEME;
    default:               return NATURE_THEME;
  }
}

export function getHeaderIconColor(
  theme?: string,
  customTheme?: { headerIconColor?: string },
): string {
  return customTheme?.headerIconColor || getThemeKit(theme).headerIconColor;
}
