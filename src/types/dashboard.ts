export type CycleType = '년' | '월' | '주';

export interface TeamMember {
  id: string;
  name: string;
  department: string;
  role: string;
  targetHours: number;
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

export function calculateManMonth(annualHours: number, baseHours = 2080): number {
  if (!baseHours || baseHours <= 0) return 0;
  return Math.round((annualHours / baseHours) * 10) / 10;
}
