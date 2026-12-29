import type { StationType } from '../models/Station';

export type LoginField = 'email' | 'phoneNumber' | 'name';

export type ConnectionType = 'single' | 'group';

export type GroupEntryMode = 'preset' | 'selfService';

export interface GroupConfig {
  name: string;
}

export interface GroupStatusResponse {
  memberCount: number;
  minMembers: number;
  canProceed: boolean;
  completedCount: number;
  allMembersCompleted: boolean;
}

export interface GroupRewardConfig {
  enabled: boolean;
  couponCode: string;
  messageTemplate?: string;
  attachmentUrl?: string;
  attachmentType?: 'image' | 'pdf';
}

export type AdminRole = 'viewer' | 'admin' | 'super_admin' | 'customer';

export interface AdminJwtPayload {
  email: string;
  role: AdminRole;
  userId: string;
  iat?: number;
  exp?: number;
}

export interface ManagerJwtPayload {
  email: string;
  activityCode: string;
  activityId: string;
  role: 'manager';
  iat?: number;
  exp?: number;
}

export interface ManageJwtPayload {
  userId: string;
  name: string;
  email: string;
  role: 'owner' | 'pm' | 'member';
  realm: 'manage';
  iat?: number;
  exp?: number;
}

export interface ManagerLoginRequest {
  activityCode: string;
  email?: string;
  password?: string;
  googleAccessToken?: string;
}

export interface AdminLoginRequest {
  email: string;
  password: string;
}

export interface AdminLoginResponse {
  token: string;
  admin: { email: string; role: AdminRole; name?: string };
}

export interface PopupTriggerConfig {
  point: 'afterLogin' | 'beforeItem' | 'afterItem' | 'endOfActivity';
  itemIndex?: number;
}

export interface PopupConditionConfig {
  type: 'participantCount';
  threshold: number;
}

export interface PopupMessageConfig {
  title: string;
  contentType: 'text' | 'image' | 'video';
  text?: string;
  image?: string;
  video?: string;
  includeUsername?: boolean;
  trigger: PopupTriggerConfig;
  condition?: PopupConditionConfig;
  groups?: string[];
  routes?: number[];
  enabled: boolean;
}

export interface CollageSplitRequest {
  splitGroupId: string;
  partIndex: number;
  partSizes?: number[];
  totalParts?: number;
  videoOrder?: number[];
  partName?: string;
}

export interface ModuleItemRequest {
  type: 'game' | 'station' | 'mission';
  ref: string;
  groups?: string[];
  spiderSvg?: string;
  isFinal?: boolean;
  revisitable?: boolean;
  collageSplit?: CollageSplitRequest;
  location?: { lat: number; lng: number; address?: string; placeName?: string };
  mapIcon?: string;
  cipherChar?: string;
  openAnywhere?: boolean;
  proximityMeters?: number;
}

export interface ModuleConfigRequest {
  type: 'story' | 'mission' | 'spiders' | 'map';
  backgroundImage?: string;
  items: ModuleItemRequest[];
  popups?: PopupMessageConfig[];
  evidenceBoard?: unknown;
  missionRef?: string;
  proximityMeters?: number;
  groupOrders?: Record<string, number[]>;
  routes?: { name: string; order: number[] }[];
  groupRoutes?: Record<string, number>;
  startLocation?: { lat: number; lng: number; address?: string };
  mapDesign?: { style?: string; hidden?: string[] };
  gameDesign?: unknown;
  openAnywhere?: boolean;
  showStationNames?: boolean;
  cipherEnabled?: boolean;
  cipherCode?: string;
  cipherInPlace?: boolean;
}

export interface OrderGameRound {
  title?: string;
  cards: string[];
  successPopup?: GameSuccessPopup;
}

export interface OrderGameScoringConfig {
  firstAttemptPoints: number;
  allowRetry?: boolean;
  retryPoints: number;
  speedBonus: boolean;
  timeLimitSeconds?: number;
}

export type GameStyle = 'classic' | 'neutral' | 'case47';

export interface OrderGameSettings {
  gameStyle?: GameStyle;
  mode?: 'quiz' | 'survey';
  instructions?: string;
  rounds: OrderGameRound[];
  scoring: OrderGameScoringConfig;
}

export interface OrderSurveyAggregatedItem {
  item: string;
  bordaScore: number;
  rank: number;
}

export interface OrderSurveySession {
  itemIndex: number;
  gameId: string;
  roundIndex: number;
  phase: 'voting' | 'results';
  resultsRevealed: boolean;
  aggregatedRanking?: OrderSurveyAggregatedItem[];
  updatedAt: Date;
}

export interface TriviaAnswer {
  text: string;
  isCorrect: boolean;
  explanation?: string;
}

export interface GameSuccessPopup {
  title?: string;
  contentType: 'text' | 'image' | 'video';
  text?: string;
  image?: string;
  video?: string;
  showWhen?: 'always' | 'correct';
}

export interface TriviaQuestion {
  text: string;
  topic?: string;
  hint?: string;
  media?: string;
  answers: TriviaAnswer[];
  successPopup?: GameSuccessPopup;
}

export interface TriviaScoringConfig {
  correctAnswerPoints: number;
  wrongAnswerPenalty: number;
  timeLimitSeconds?: number;
}

export interface TriviaGameSettings {
  instructions?: string;
  questions: TriviaQuestion[];
  scoring: TriviaScoringConfig;
  shuffleAnswers?: boolean;
  triviaMode?: 'classic' | 'stage';
  gameStyle?: GameStyle;
  includeHelpers?: boolean;
}

export interface BallGameAnswer {
  text: string;
  isCorrect: boolean;
}

export interface BallGameQuestion {
  text: string;
  topic?: string;
  answers: BallGameAnswer[];
}

export type GameBackground =
  | { kind: 'default' }
  | { kind: 'color'; color: string }
  | { kind: 'image'; url: string; overlay?: number };

export interface GameDesign {
  background?: GameBackground;
  textColor?: string;
  cardColor?: string;
}

export interface BallGameSettings {
  instructions?: string;
  questions: BallGameQuestion[];
  scoring: { timeLimitSeconds: number };
}

export interface CreateGameRequest {
  name: string;
  type?: string;
  description?: string;
  customer?: string;
  theme?: string;
  tags?: string[];
  settings?: Record<string, unknown>;
}

export interface PortalUserRequest {
  username: string;
  password: string;
}

export interface CreatePortalRequest {
  name: string;
  description?: string;
  users?: PortalUserRequest[];
  activities?: string[];
}

export interface CreateStationRequest {
  name: string;
  type?: StationType;
  description?: string;
  customer?: string;
  theme?: string;
  tags?: string[];
  settings?: Record<string, unknown>;
}

export interface OpeningConfig {
  type: 'video' | 'image';
  url: string;
}

export interface CustomInstructionsConfig {
  title?: string;
  missionTitle?: string;
  missionItems?: string[];
  guidelinesTitle?: string;
  guidelineItems?: string[];
  buttonText?: string;
}

export interface CreateActivityRequest {
  name: string;
  loginFields: LoginField[];
  emailGoogle?: boolean;
  connectionType: ConnectionType;
  groupEntryMode?: GroupEntryMode;
  groups?: GroupConfig[];
  opening?: OpeningConfig | null;
  clientLogoUrl?: string | null;
  module?: ModuleConfigRequest;
  guidelines?: string;
  languages?: string[];
  defaultLanguage?: string;
  extraSupportInfo?: string;
  organizerContacts?: { name: string; phone: string }[];
  organizerContactName?: string;
  organizerContactPhone?: string;
  helpCategoriesDisabled?: string[];
  helpCategoryResponses?: Record<string, string>;
  helpOtherCategoryEnabled?: boolean;
  customInstructions?: CustomInstructionsConfig;
  scheduledStart?: string;
  scheduledEnd?: string;
  managerEmail?: string;
  managerPassword?: string;
  isContinuous?: boolean;
  portalId?: string;
  leaderboardMode?: 'points' | 'time' | 'both';
  leaderboardAsGrade?: boolean;
  hideLeaderboardInHeader?: boolean;
  leaderboardAllGroups?: boolean;
  leaderboardGroupTotalsOnly?: boolean;
  leaderboardAutoOpen?: boolean;
  leaderboardCurrentDayOnly?: boolean;
  dailyReset?: boolean;
  userControl?: boolean;
  activityDurationMinutes?: number;
  roadmapTimerMinutes?: number;
  includeOnRoadmap?: boolean;
  passThreshold?: number | null;
  learning?: unknown;
  organizationId?: string | null;
  audience?: string;
  groupMinMembers?: number;
  groupMaxMembers?: number;
  groupReward?: GroupRewardConfig;
  smsForCollage?: boolean;
  smsForCollageMessage?: string;
  smsForCollageShare?: boolean;
}

export interface ActivityConfigResponse {
  preview?: boolean;
  languages?: string[];
  defaultLanguage?: string;
  code: string;
  name: string;
  loginFields: LoginField[];
  emailGoogle?: boolean;
  workerLogin?: boolean;
  connectionType: ConnectionType;
  groupEntryMode?: GroupEntryMode;
  groups: GroupConfig[];
  opening?: OpeningConfig;
  clientLogoUrl?: string;
  scheduledStart?: string;
  scheduledEnd?: string;
  isContinuous?: boolean;
  organizerContacts?: { name: string; phone: string }[];
  helpCategoriesDisabled?: string[];
  helpCategoryResponses?: Record<string, string>;
  helpOtherCategoryEnabled?: boolean;
  theme?: string;
  themeColor?: string;
}

export interface WorkerJwtPayload {
  realm: 'worker';
  employeeId: string;
  organizationId: string;
  v?: number;
}

export interface JwtPayload {
  participantName: string;
  activityCode: string;
  reportId?: string;
  dailyReset?: boolean;
  connectionType: ConnectionType;
  email?: string;
  phoneNumber?: string;
  group?: string;
  iat?: number;
  exp?: number;
}

export interface LoginRequest {
  activityCode: string;
  participantName?: string;
  email?: string;
  phoneNumber?: string;
  group?: string;
  groupToken?: string;
}

export interface CreateGroupRequest {
  name: string;
  participantName?: string;
  phoneNumber?: string;
  email?: string;
}

export interface CreateGroupResponse {
  token: string;
  participant: LoginResponse['participant'];
  group: {
    name: string;
    inviteToken: string;
    inviteUrl: string;
  };
  groupStatus?: GroupStatusResponse;
}

export interface LoginResponse {
  token: string;
  participant: {
    name: string;
    activityCode: string;
    connectionType: ConnectionType;
    email?: string;
    phoneNumber?: string;
    group?: string;
  };
  groupStatus?: GroupStatusResponse;
}

declare global {
  namespace Express {
    interface Request {
      participant?: JwtPayload;
      admin?: AdminJwtPayload;
      manager?: ManagerJwtPayload;
      manageUser?: ManageJwtPayload;
      worker?: WorkerJwtPayload;
      apiOrganization?: { id: string; name: string };
    }
  }
}
