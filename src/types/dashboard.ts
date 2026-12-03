export type CycleType = '년' | '월' | '주';

export const STANDARD_YEAR = 2027;
export const STANDARD_TOTAL_DAYS = 365;
export const STANDARD_WEEKEND_DAYS = 104; // 52주 × 2일
export const STANDARD_HOLIDAY_DAYS = 14;
export const STANDARD_LEAVE_DAYS = 16;
export const STANDARD_WORKING_DAYS = 229;
export const STANDARD_HOURS_PER_DAY = 8;
export const STANDARD_ANNUAL_HOURS = STANDARD_WORKING_DAYS * STANDARD_HOURS_PER_DAY; // 1,832시간
export const STANDARD_VERSION = 202702;

export interface TeamMember {
  id: string;
  name: string;
  department: string;
  role: string;
  targetHours: number;
  isGrayed?: boolean;
  note?: string;
}

export interface TaskItem {
  id: string;
  memberId: string;
  majorCategory: string; // 대분류
  minorCategory: string; // 소분류
  detailTask: string; // 세부업무
  basis: string; // 산출근거
  cycle: CycleType; // 발생주기
  frequency: number; // 발생횟수
  hoursPerUnit: number; // 1회당 소요시간
  annualHours: number; // 연간 소요시간
  note?: string; // 비고
}

export type TaskCreateInput = Omit<TaskItem, 'id'>;

export interface DashboardPayload {
  organization: string;
  documentTitle: string;
  members: TeamMember[];
  tasks: TaskItem[];
  pinHintVisible: boolean;
  isDefaultPin: boolean;
}

export interface PinRevealResponse {
  pin: string;
  isDefaultPin: boolean;
}

export function calculateAnnualHours(
  cycle: CycleType,
  frequency: number,
  hoursPerUnit: number,
): number {
  const multiplier = cycle === '주' ? 52 : cycle === '월' ? 12 : 1;
  return Math.round(frequency * multiplier * hoursPerUnit * 10) / 10;
}

export function calculateManMonth(
  annualHours: number,
  baseHours = STANDARD_ANNUAL_HOURS,
): number {
  if (!baseHours || baseHours <= 0) return 0;
  return Math.round((annualHours / baseHours) * 10) / 10;
}
