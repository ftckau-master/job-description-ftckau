import {
  DEFAULT_PIN,
  DOCUMENT_TITLE,
  INITIAL_MEMBERS,
  INITIAL_TASKS,
  ORGANIZATION_NAME,
  migrateDashboardRoster,
} from '../data/initialData.ts';
import type {
  CycleType,
  DashboardPayload,
  PinRevealResponse,
  TaskCreateInput,
  TaskItem,
  TeamMember,
} from '../types/dashboard.ts';
import {
  STANDARD_ANNUAL_HOURS,
  STANDARD_VERSION,
  calculateAnnualHours,
} from '../types/dashboard.ts';
import { ADMIN_PASSWORD_SHA256, sha256Hex } from '../utils/hash.ts';

const TOKEN_STORAGE_KEY = 'fta_dashboard_session_token';
const ADMIN_TOKEN_STORAGE_KEY = 'fta_dashboard_admin_token';
const LOCAL_DB_STORAGE_KEY = 'fta_dashboard_local_db_v1';
const LOCAL_TOKEN_VALUE = 'local-fallback-session';
const LOCAL_ADMIN_TOKEN_VALUE = 'local-fallback-admin';

interface LocalDbState {
  standardVersion?: number;
  pin: string;
  pinHintVisible: boolean;
  organization: string;
  documentTitle: string;
  members: TeamMember[];
  tasks: TaskItem[];
}

let forceLocalMode = false;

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

export function getStoredAdminToken(): string | null {
  try {
    return sessionStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredAdminToken(token: string | null): void {
  try {
    if (token) {
      sessionStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function createDefaultLocalDb(): LocalDbState {
  return {
    standardVersion: STANDARD_VERSION,
    pin: DEFAULT_PIN,
    pinHintVisible: true,
    organization: ORGANIZATION_NAME,
    documentTitle: DOCUMENT_TITLE,
    members: structuredClone(INITIAL_MEMBERS),
    tasks: structuredClone(INITIAL_TASKS),
  };
}

function loadLocalDb(): LocalDbState {
  try {
    const raw = localStorage.getItem(LOCAL_DB_STORAGE_KEY);
    if (!raw) {
      const initial = createDefaultLocalDb();
      localStorage.setItem(LOCAL_DB_STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<LocalDbState>;
    let members = Array.isArray(parsed.members) ? parsed.members : structuredClone(INITIAL_MEMBERS);
    let tasks = Array.isArray(parsed.tasks) ? parsed.tasks : structuredClone(INITIAL_TASKS);
    const needsMigration = parsed.standardVersion !== STANDARD_VERSION;

    if (needsMigration) {
      const migratedRoster = migrateDashboardRoster(members, tasks);
      members = migratedRoster.members;
      tasks = migratedRoster.tasks;
    }

    const migrated: LocalDbState = {
      standardVersion: STANDARD_VERSION,
      pin: typeof parsed.pin === 'string' && parsed.pin.length > 0 ? parsed.pin : DEFAULT_PIN,
      pinHintVisible: typeof parsed.pinHintVisible === 'boolean' ? parsed.pinHintVisible : true,
      organization: typeof parsed.organization === 'string' ? parsed.organization : ORGANIZATION_NAME,
      documentTitle: typeof parsed.documentTitle === 'string' ? parsed.documentTitle : DOCUMENT_TITLE,
      members,
      tasks,
    };

    if (needsMigration) {
      localStorage.setItem(LOCAL_DB_STORAGE_KEY, JSON.stringify(migrated));
    }

    return migrated;
  } catch {
    return createDefaultLocalDb();
  }
}

function saveLocalDb(state: LocalDbState): void {
  try {
    localStorage.setItem(LOCAL_DB_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

function generateLocalId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rand}`;
}

function requireLocalAdmin(): void {
  if (getStoredAdminToken() !== LOCAL_ADMIN_TOKEN_VALUE) {
    const err = new Error('관리자 모드 인증이 필요합니다.') as Error & { status?: number };
    err.status = 403;
    throw err;
  }
}

class ApiUnavailableError extends Error {}

async function requestApi<T>(url: string, options: RequestInit = {}): Promise<T> {
  if (forceLocalMode || getStoredToken() === LOCAL_TOKEN_VALUE) {
    throw new ApiUnavailableError('Using local fallback store');
  }

  const token = getStoredToken();
  const adminToken = getStoredAdminToken();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (adminToken) {
    headers.set('X-Admin-Token', adminToken);
  }

  let response: Response;
  try {
    response = await fetch(url, { ...options, headers });
  } catch {
    forceLocalMode = true;
    throw new ApiUnavailableError('Network unreachable');
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    forceLocalMode = true;
    throw new ApiUnavailableError('Non-JSON response from endpoint');
  }

  if (response.status === 404 || response.status === 405 || response.status >= 502) {
    forceLocalMode = true;
    throw new ApiUnavailableError(`API unavailable (${response.status})`);
  }

  const data = await response.json().catch(() => null);
  if (!data || typeof data !== 'object') {
    forceLocalMode = true;
    throw new ApiUnavailableError('Invalid JSON payload');
  }

  if (!response.ok) {
    const message =
      typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : '요청 처리 중 오류가 발생했습니다.';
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

function getLocalAuthStatus(): AuthStatusResponse {
  const db = loadLocalDb();
  const isDefaultPin = db.pin === DEFAULT_PIN;
  return {
    isDefaultPin,
    pinHintVisible: db.pinHintVisible,
    pinLength: db.pin.length,
    isNumericPin: /^\d+$/.test(db.pin),
    organization: db.organization,
    documentTitle: db.documentTitle,
    hintPin: isDefaultPin || db.pinHintVisible ? db.pin : null,
  };
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  try {
    const res = await requestApi<AuthStatusResponse>('/api/auth/status');
    forceLocalMode = false;
    return res;
  } catch (err) {
    if (err instanceof ApiUnavailableError) {
      return getLocalAuthStatus();
    }
    return getLocalAuthStatus();
  }
}

export async function verifyPin(pin: string): Promise<{
  token: string;
  isDefaultPin: boolean;
  pinHintVisible: boolean;
}> {
  try {
    return await requestApi('/api/auth/verify', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    });
  } catch (err) {
    if (!(err instanceof ApiUnavailableError)) {
      throw err;
    }
    const db = loadLocalDb();
    if (pin.trim() !== db.pin) {
      const authErr = new Error('비밀번호가 일치하지 않습니다.') as Error & { status?: number };
      authErr.status = 401;
      throw authErr;
    }
    return {
      token: LOCAL_TOKEN_VALUE,
      isDefaultPin: db.pin === DEFAULT_PIN,
      pinHintVisible: db.pinHintVisible,
    };
  }
}

export async function logoutSession(): Promise<void> {
  try {
    if (getStoredToken() !== LOCAL_TOKEN_VALUE) {
      await requestApi('/api/auth/logout', { method: 'POST' });
    }
  } catch {
    // ignore logout errors
  } finally {
    setStoredAdminToken(null);
    setStoredToken(null);
    forceLocalMode = false;
  }
}

export async function fetchAdminStatus(): Promise<boolean> {
  const adminToken = getStoredAdminToken();
  if (!adminToken) return false;
  try {
    const res = await requestApi<{ isAdmin: boolean }>('/api/admin/status');
    return res.isAdmin;
  } catch (err) {
    if (err instanceof ApiUnavailableError) {
      return adminToken === LOCAL_ADMIN_TOKEN_VALUE;
    }
    return false;
  }
}

export async function verifyAdminPassword(password: string): Promise<string> {
  try {
    const res = await requestApi<{ adminToken: string }>('/api/admin/verify', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    setStoredAdminToken(res.adminToken);
    return res.adminToken;
  } catch (err) {
    if (!(err instanceof ApiUnavailableError)) {
      throw err;
    }
    const trimmed = password.trim();
    if (!trimmed || sha256Hex(trimmed) !== ADMIN_PASSWORD_SHA256) {
      const authErr = new Error('관리자 비밀번호가 일치하지 않습니다.') as Error & { status?: number };
      authErr.status = 403;
      throw authErr;
    }
    setStoredAdminToken(LOCAL_ADMIN_TOKEN_VALUE);
    return LOCAL_ADMIN_TOKEN_VALUE;
  }
}

export async function logoutAdmin(): Promise<void> {
  try {
    if (getStoredToken() !== LOCAL_TOKEN_VALUE) {
      await requestApi('/api/admin/logout', { method: 'POST' });
    }
  } catch {
    // ignore errors
  } finally {
    setStoredAdminToken(null);
  }
}

export async function fetchCurrentPin(): Promise<PinRevealResponse & { pinHintVisible: boolean }> {
  try {
    return await requestApi('/api/auth/pin');
  } catch (err) {
    if (!(err instanceof ApiUnavailableError)) throw err;
    requireLocalAdmin();
    const db = loadLocalDb();
    return {
      pin: db.pin,
      isDefaultPin: db.pin === DEFAULT_PIN,
      pinHintVisible: db.pinHintVisible,
    };
  }
}

export async function updatePinSettings(payload: {
  currentPin?: string;
  newPin?: string;
  pinHintVisible?: boolean;
}): Promise<PinRevealResponse & { pinHintVisible: boolean }> {
  try {
    return await requestApi('/api/auth/pin', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (!(err instanceof ApiUnavailableError)) throw err;
    requireLocalAdmin();
    const db = loadLocalDb();
    const nextHint =
      typeof payload.pinHintVisible === 'boolean' ? payload.pinHintVisible : db.pinHintVisible;

    if (!payload.newPin && typeof payload.pinHintVisible === 'boolean') {
      db.pinHintVisible = nextHint;
      saveLocalDb(db);
      return {
        pin: db.pin,
        isDefaultPin: db.pin === DEFAULT_PIN,
        pinHintVisible: db.pinHintVisible,
      };
    }

    if ((payload.currentPin ?? '').trim() !== db.pin) {
      throw new Error('현재 비밀번호가 올바르지 않습니다.');
    }
    const nextPin = (payload.newPin ?? '').trim();
    if (nextPin.length < 4 || nextPin.length > 12) {
      throw new Error('새 비밀번호는 4자리 이상 12자리 이하로 입력해주세요.');
    }
    db.pin = nextPin;
    db.pinHintVisible = nextHint;
    saveLocalDb(db);
    return {
      pin: db.pin,
      isDefaultPin: db.pin === DEFAULT_PIN,
      pinHintVisible: db.pinHintVisible,
    };
  }
}

export async function resetPinToDefault(): Promise<PinRevealResponse & { pinHintVisible: boolean }> {
  try {
    return await requestApi('/api/auth/reset-pin', { method: 'POST' });
  } catch (err) {
    if (!(err instanceof ApiUnavailableError)) throw err;
    requireLocalAdmin();
    const db = loadLocalDb();
    db.pin = DEFAULT_PIN;
    db.pinHintVisible = true;
    saveLocalDb(db);
    return {
      pin: db.pin,
      isDefaultPin: true,
      pinHintVisible: true,
    };
  }
}

export async function fetchDashboard(): Promise<DashboardPayload> {
  try {
    return await requestApi<DashboardPayload>('/api/dashboard');
  } catch (err) {
    if (!(err instanceof ApiUnavailableError)) throw err;
    const db = loadLocalDb();
    return {
      organization: db.organization,
      documentTitle: db.documentTitle,
      members: db.members,
      tasks: db.tasks,
      isDefaultPin: db.pin === DEFAULT_PIN,
      pinHintVisible: db.pinHintVisible,
    };
  }
}

export async function createMember(payload: {
  name: string;
  department: string;
  role: string;
  targetHours: number;
  isGrayed?: boolean;
  note?: string;
}): Promise<TeamMember> {
  try {
    return await requestApi<TeamMember>('/api/members', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (!(err instanceof ApiUnavailableError)) throw err;
    requireLocalAdmin();
    const db = loadLocalDb();
    const name = payload.name.trim();
    if (!name) throw new Error('담당자 이름을 입력해주세요.');
    if (db.members.some((m) => m.name === name)) {
      throw new Error('이미 동일한 이름의 담당자가 등록되어 있습니다.');
    }
    const created: TeamMember = {
      id: generateLocalId('member'),
      name,
      department: payload.department.trim() || '본원_교육품질관리팀',
      role: payload.role.trim() || '담당 업무',
      targetHours: payload.targetHours > 0 ? payload.targetHours : STANDARD_ANNUAL_HOURS,
      isGrayed: Boolean(payload.isGrayed),
      note: payload.note?.trim() ?? '',
    };
    db.members.push(created);
    saveLocalDb(db);
    return created;
  }
}

export async function updateMember(
  id: string,
  payload: Partial<Omit<TeamMember, 'id'>>,
): Promise<TeamMember> {
  try {
    return await requestApi<TeamMember>(`/api/members/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (!(err instanceof ApiUnavailableError)) throw err;
    requireLocalAdmin();
    const db = loadLocalDb();
    const member = db.members.find((m) => m.id === id);
    if (!member) throw new Error('담당자를 찾을 수 없습니다.');
    const nextName = (payload.name ?? member.name).trim();
    if (!nextName) throw new Error('담당자 이름을 입력해주세요.');
    if (db.members.some((m) => m.id !== id && m.name === nextName)) {
      throw new Error('이미 동일한 이름의 담당자가 존재합니다.');
    }
    member.name = nextName;
    if (payload.department) member.department = payload.department.trim();
    if (payload.role !== undefined) member.role = payload.role.trim();
    if (payload.targetHours && payload.targetHours > 0) member.targetHours = payload.targetHours;
    if (typeof payload.isGrayed === 'boolean') member.isGrayed = payload.isGrayed;
    if (payload.note !== undefined) member.note = payload.note.trim();
    saveLocalDb(db);
    return { ...member };
  }
}

export async function deleteMember(id: string): Promise<void> {
  try {
    await requestApi(`/api/members/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  } catch (err) {
    if (!(err instanceof ApiUnavailableError)) throw err;
    requireLocalAdmin();
    const db = loadLocalDb();
    db.members = db.members.filter((m) => m.id !== id);
    db.tasks = db.tasks.filter((t) => t.memberId !== id);
    saveLocalDb(db);
  }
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
  try {
    return await requestApi<TaskItem>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (!(err instanceof ApiUnavailableError)) throw err;
    requireLocalAdmin();
    const db = loadLocalDb();
    const annualHours =
      typeof payload.annualHours === 'number' && payload.annualHours > 0
        ? Math.round(payload.annualHours * 10) / 10
        : calculateAnnualHours(payload.cycle, payload.frequency, payload.hoursPerUnit);
    const created: TaskItem = {
      id: generateLocalId('task'),
      memberId: payload.memberId,
      majorCategory: payload.majorCategory.trim(),
      minorCategory: payload.minorCategory.trim(),
      detailTask: payload.detailTask.trim(),
      basis: payload.basis.trim(),
      cycle: payload.cycle,
      frequency: payload.frequency,
      hoursPerUnit: payload.hoursPerUnit,
      annualHours,
      note: payload.note?.trim() ?? '',
    };
    db.tasks.push(created);
    saveLocalDb(db);
    return created;
  }
}

export async function createTasksBatch(items: TaskCreateInput[]): Promise<TaskItem[]> {
  try {
    const res = await requestApi<{ tasks: TaskItem[] }>('/api/tasks/batch', {
      method: 'POST',
      body: JSON.stringify({ tasks: items }),
    });
    return res.tasks;
  } catch (err) {
    if (!(err instanceof ApiUnavailableError)) throw err;
    requireLocalAdmin();
    const db = loadLocalDb();
    if (items.length === 0) {
      throw new Error('추가할 업무 항목을 선택해주세요.');
    }
    const created: TaskItem[] = items.map((payload) => {
      const annualHours =
        typeof payload.annualHours === 'number' && payload.annualHours > 0
          ? Math.round(payload.annualHours * 10) / 10
          : calculateAnnualHours(payload.cycle, payload.frequency, payload.hoursPerUnit);
      return {
        id: generateLocalId('task'),
        memberId: payload.memberId,
        majorCategory: payload.majorCategory.trim(),
        minorCategory: payload.minorCategory.trim(),
        detailTask: payload.detailTask.trim(),
        basis: payload.basis.trim(),
        cycle: payload.cycle,
        frequency: payload.frequency,
        hoursPerUnit: payload.hoursPerUnit,
        annualHours,
        note: payload.note?.trim() ?? '',
      };
    });
    db.tasks.push(...created);
    saveLocalDb(db);
    return created;
  }
}

export async function updateTask(
  id: string,
  payload: Partial<Omit<TaskItem, 'id'>>,
): Promise<TaskItem> {
  try {
    return await requestApi<TaskItem>(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (!(err instanceof ApiUnavailableError)) throw err;
    requireLocalAdmin();
    const db = loadLocalDb();
    const task = db.tasks.find((t) => t.id === id);
    if (!task) throw new Error('업무 항목을 찾을 수 없습니다.');
    if (payload.memberId) task.memberId = payload.memberId;
    if (payload.majorCategory) task.majorCategory = payload.majorCategory.trim();
    if (payload.minorCategory) task.minorCategory = payload.minorCategory.trim();
    if (payload.detailTask) task.detailTask = payload.detailTask.trim();
    if (payload.basis) task.basis = payload.basis.trim();
    if (payload.cycle) task.cycle = payload.cycle;
    if (payload.frequency !== undefined) task.frequency = payload.frequency;
    if (payload.hoursPerUnit !== undefined) task.hoursPerUnit = payload.hoursPerUnit;
    task.annualHours =
      typeof payload.annualHours === 'number' && payload.annualHours > 0
        ? Math.round(payload.annualHours * 10) / 10
        : calculateAnnualHours(task.cycle, task.frequency, task.hoursPerUnit);
    if (payload.note !== undefined) task.note = payload.note.trim();
    saveLocalDb(db);
    return { ...task };
  }
}

export async function deleteTask(id: string): Promise<void> {
  try {
    await requestApi(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  } catch (err) {
    if (!(err instanceof ApiUnavailableError)) throw err;
    requireLocalAdmin();
    const db = loadLocalDb();
    db.tasks = db.tasks.filter((t) => t.id !== id);
    saveLocalDb(db);
  }
}

export async function resetDashboardData(): Promise<DashboardPayload> {
  try {
    return await requestApi<DashboardPayload>('/api/reset', {
      method: 'POST',
    });
  } catch (err) {
    if (!(err instanceof ApiUnavailableError)) throw err;
    requireLocalAdmin();
    const current = loadLocalDb();
    const resetState: LocalDbState = {
      ...createDefaultLocalDb(),
      pin: current.pin,
      pinHintVisible: current.pinHintVisible,
    };
    saveLocalDb(resetState);
    return {
      organization: resetState.organization,
      documentTitle: resetState.documentTitle,
      members: resetState.members,
      tasks: resetState.tasks,
      isDefaultPin: resetState.pin === DEFAULT_PIN,
      pinHintVisible: resetState.pinHintVisible,
    };
  }
}
