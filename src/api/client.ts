import type {
  CycleType,
  DashboardPayload,
  PinRevealResponse,
  TaskItem,
  TeamMember,
} from '../types/dashboard.ts';

const TOKEN_STORAGE_KEY = 'fta_dashboard_session_token';

export function getStoredToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

async function requestJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(url, { ...options, headers });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message = typeof data?.error === 'string' ? data.error : '요청 처리 중 오류가 발생했습니다.';
    const error = new Error(message) as Error & { status?: number };
    error.status = response.status;
    throw error;
  }

  return data as T;
}

export interface AuthStatusResponse {
  isDefaultPin: boolean;
  pinHintVisible: boolean;
  pinLength: number;
  isNumericPin: boolean;
  organization: string;
  documentTitle: string;
  hintPin: string | null;
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  return requestJson<AuthStatusResponse>('/api/auth/status');
}

export async function verifyPin(pin: string): Promise<{
  token: string;
  isDefaultPin: boolean;
  pinHintVisible: boolean;
}> {
  return requestJson('/api/auth/verify', {
    method: 'POST',
    body: JSON.stringify({ pin }),
  });
}

export async function logoutSession(): Promise<void> {
  try {
    await requestJson('/api/auth/logout', { method: 'POST' });
  } finally {
    setStoredToken(null);
  }
}

export async function fetchCurrentPin(): Promise<PinRevealResponse & { pinHintVisible: boolean }> {
  return requestJson('/api/auth/pin');
}

export async function updatePinSettings(payload: {
  currentPin?: string;
  newPin?: string;
  pinHintVisible?: boolean;
}): Promise<PinRevealResponse & { pinHintVisible: boolean }> {
  return requestJson('/api/auth/pin', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function resetPinToDefault(): Promise<PinRevealResponse & { pinHintVisible: boolean }> {
  return requestJson('/api/auth/reset-pin', { method: 'POST' });
}

export async function fetchDashboard(): Promise<DashboardPayload> {
  return requestJson<DashboardPayload>('/api/dashboard');
}

export async function createMember(payload: {
  name: string;
  department: string;
  role: string;
  targetHours: number;
  note?: string;
}): Promise<TeamMember> {
  return requestJson<TeamMember>('/api/members', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateMember(
  id: string,
  payload: Partial<Omit<TeamMember, 'id'>>,
): Promise<TeamMember> {
  return requestJson<TeamMember>(`/api/members/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteMember(id: string): Promise<void> {
  await requestJson(`/api/members/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function createTask(payload: {
  memberId: string;
  majorCategory: string;
  minorCategory: string;
  detailTask: string;
  basis: string;
  cycle: CycleType;
  frequency: number;
  hoursPerUnit: number;
  annualHours?: number;
  note?: string;
}): Promise<TaskItem> {
  return requestJson<TaskItem>('/api/tasks', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateTask(
  id: string,
  payload: Partial<Omit<TaskItem, 'id'>>,
): Promise<TaskItem> {
  return requestJson<TaskItem>(`/api/tasks/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteTask(id: string): Promise<void> {
  await requestJson(`/api/tasks/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function resetDashboardData(): Promise<DashboardPayload> {
  return requestJson<DashboardPayload>('/api/reset', {
    method: 'POST',
  });
}
