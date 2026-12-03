import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import {
  DEFAULT_PIN,
  DOCUMENT_TITLE,
  INITIAL_MEMBERS,
  INITIAL_TASKS,
  ORGANIZATION_NAME,
  migrateDashboardRoster,
} from './src/data/initialData.ts';
import type { CycleType, TaskItem, TeamMember } from './src/types/dashboard.ts';
import {
  STANDARD_ANNUAL_HOURS,
  STANDARD_VERSION,
  calculateAnnualHours,
} from './src/types/dashboard.ts';
import { ADMIN_PASSWORD_SHA256 } from './src/utils/hash.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'dashboard.json');
const PORT = Number(process.env.PORT) || 3000;

interface StoredState {
  standardVersion?: number;
  pin: string;
  pinHintVisible: boolean;
  organization: string;
  documentTitle: string;
  members: TeamMember[];
  tasks: TaskItem[];
}

function createInitialState(): StoredState {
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

function loadState(): StoredState {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DATA_FILE)) {
      const initial = createInitialState();
      fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2), 'utf-8');
      return initial;
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoredState>;
    let members: TeamMember[] = Array.isArray(parsed.members)
      ? parsed.members
      : structuredClone(INITIAL_MEMBERS);
    let tasks: TaskItem[] = Array.isArray(parsed.tasks)
      ? parsed.tasks
      : structuredClone(INITIAL_TASKS);
    const needsMigration = parsed.standardVersion !== STANDARD_VERSION;

    if (needsMigration) {
      const migratedRoster = migrateDashboardRoster(members, tasks);
      members = migratedRoster.members;
      tasks = migratedRoster.tasks;
    }

    const migrated: StoredState = {
      standardVersion: STANDARD_VERSION,
      pin: typeof parsed.pin === 'string' && parsed.pin.length > 0 ? parsed.pin : DEFAULT_PIN,
      pinHintVisible: typeof parsed.pinHintVisible === 'boolean' ? parsed.pinHintVisible : true,
      organization: typeof parsed.organization === 'string' ? parsed.organization : ORGANIZATION_NAME,
      documentTitle: typeof parsed.documentTitle === 'string' ? parsed.documentTitle : DOCUMENT_TITLE,
      members,
      tasks,
    };

    if (needsMigration) {
      fs.writeFileSync(DATA_FILE, JSON.stringify(migrated, null, 2), 'utf-8');
    }

    return migrated;
  } catch {
    const fallback = createInitialState();
    return fallback;
  }
}

function saveState(state: StoredState): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), 'utf-8');
}

let db: StoredState = loadState();
const activeTokens = new Set<string>();
const adminTokens = new Set<string>();
const SERVER_ADMIN_HASH = process.env.ADMIN_PASSWORD_HASH || ADMIN_PASSWORD_SHA256;

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token || !activeTokens.has(token)) {
    res.status(401).json({ error: '비밀번호 인증이 필요합니다.' });
    return;
  }
  next();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const adminToken = typeof req.headers['x-admin-token'] === 'string'
    ? req.headers['x-admin-token'].trim()
    : '';
  if (!adminToken || !adminTokens.has(adminToken)) {
    res.status(403).json({ error: '관리자 모드 인증이 필요합니다.' });
    return;
  }
  next();
}

function isValidCycle(value: unknown): value is CycleType {
  return value === '년' || value === '월' || value === '주';
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Public auth status (used on PIN lock screen to show initial 0000 guidance)
  app.get('/api/auth/status', (_req: Request, res: Response) => {
    const isDefaultPin = db.pin === DEFAULT_PIN;
    res.json({
      isDefaultPin,
      pinHintVisible: db.pinHintVisible,
      pinLength: db.pin.length,
      isNumericPin: /^\d+$/.test(db.pin),
      organization: db.organization,
      documentTitle: db.documentTitle,
      hintPin: isDefaultPin || db.pinHintVisible ? db.pin : null,
    });
  });

  app.post('/api/auth/verify', (req: Request, res: Response) => {
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (!pin) {
      res.status(400).json({ error: '비밀번호를 입력해주세요.' });
      return;
    }
    if (pin !== db.pin) {
      res.status(401).json({ error: '비밀번호가 일치하지 않습니다.' });
      return;
    }
    const token = crypto.randomBytes(24).toString('hex');
    activeTokens.add(token);
    res.json({
      token,
      isDefaultPin: db.pin === DEFAULT_PIN,
      pinHintVisible: db.pinHintVisible,
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const adminToken = typeof req.headers['x-admin-token'] === 'string'
      ? req.headers['x-admin-token'].trim()
      : '';
    if (token) {
      activeTokens.delete(token);
    }
    if (adminToken) {
      adminTokens.delete(adminToken);
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/status', requireAuth, (req: Request, res: Response) => {
    const adminToken = typeof req.headers['x-admin-token'] === 'string'
      ? req.headers['x-admin-token'].trim()
      : '';
    res.json({ isAdmin: Boolean(adminToken && adminTokens.has(adminToken)) });
  });

  app.post('/api/admin/verify', requireAuth, (req: Request, res: Response) => {
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (!password) {
      res.status(400).json({ error: '관리자 비밀번호를 입력해주세요.' });
      return;
    }
    const digest = crypto.createHash('sha256').update(password).digest('hex');
    if (digest !== SERVER_ADMIN_HASH) {
      res.status(403).json({ error: '관리자 비밀번호가 일치하지 않습니다.' });
      return;
    }
    const adminToken = crypto.randomBytes(24).toString('hex');
    adminTokens.add(adminToken);
    res.json({ adminToken });
  });

  app.post('/api/admin/logout', requireAuth, (req: Request, res: Response) => {
    const adminToken = typeof req.headers['x-admin-token'] === 'string'
      ? req.headers['x-admin-token'].trim()
      : '';
    if (adminToken) {
      adminTokens.delete(adminToken);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/pin', requireAuth, requireAdmin, (_req: Request, res: Response) => {
    res.json({
      pin: db.pin,
      isDefaultPin: db.pin === DEFAULT_PIN,
      pinHintVisible: db.pinHintVisible,
    });
  });

  app.put('/api/auth/pin', requireAuth, requireAdmin, (req: Request, res: Response) => {
    const currentPin = typeof req.body?.currentPin === 'string' ? req.body.currentPin.trim() : '';
    const newPin = typeof req.body?.newPin === 'string' ? req.body.newPin.trim() : '';
    const pinHintVisible = typeof req.body?.pinHintVisible === 'boolean' ? req.body.pinHintVisible : db.pinHintVisible;

    // Allow updating only visibility toggle without changing PIN if newPin is omitted
    if (!newPin && typeof req.body?.pinHintVisible === 'boolean') {
      db.pinHintVisible = pinHintVisible;
      saveState(db);
      res.json({
        pin: db.pin,
        isDefaultPin: db.pin === DEFAULT_PIN,
        pinHintVisible: db.pinHintVisible,
      });
      return;
    }

    if (currentPin !== db.pin) {
      res.status(400).json({ error: '현재 비밀번호가 올바르지 않습니다.' });
      return;
    }
    if (newPin.length < 4 || newPin.length > 12) {
      res.status(400).json({ error: '새 비밀번호는 4자리 이상 12자리 이하로 입력해주세요.' });
      return;
    }

    db.pin = newPin;
    db.pinHintVisible = pinHintVisible;
    saveState(db);
    res.json({
      pin: db.pin,
      isDefaultPin: db.pin === DEFAULT_PIN,
      pinHintVisible: db.pinHintVisible,
    });
  });

  app.post('/api/auth/reset-pin', requireAuth, requireAdmin, (_req: Request, res: Response) => {
    db.pin = DEFAULT_PIN;
    db.pinHintVisible = true;
    saveState(db);
    res.json({
      pin: db.pin,
      isDefaultPin: true,
      pinHintVisible: true,
    });
  });

  app.get('/api/dashboard', requireAuth, (_req: Request, res: Response) => {
    res.json({
      organization: db.organization,
      documentTitle: db.documentTitle,
      members: db.members,
      tasks: db.tasks,
      isDefaultPin: db.pin === DEFAULT_PIN,
      pinHintVisible: db.pinHintVisible,
    });
  });

  // Member CRUD (Admin only)
  app.post('/api/members', requireAuth, requireAdmin, (req: Request, res: Response) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const department = typeof req.body?.department === 'string' && req.body.department.trim()
      ? req.body.department.trim()
      : '본원_교육품질관리팀';
    const role = typeof req.body?.role === 'string' && req.body.role.trim()
      ? req.body.role.trim()
      : '담당 업무';
    const targetHours =
      Number(req.body?.targetHours) > 0
        ? Number(req.body.targetHours)
        : STANDARD_ANNUAL_HOURS;
    const isGrayed = Boolean(req.body?.isGrayed);
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';

    if (!name) {
      res.status(400).json({ error: '담당자 이름을 입력해주세요.' });
      return;
    }
    if (db.members.some((m) => m.name === name)) {
      res.status(409).json({ error: '이미 동일한 이름의 담당자가 등록되어 있습니다.' });
      return;
    }

    const newMember: TeamMember = {
      id: `member-${crypto.randomUUID().slice(0, 8)}`,
      name,
      department,
      role,
      targetHours,
      isGrayed,
      note,
    };
    db.members.push(newMember);
    saveState(db);
    res.status(201).json(newMember);
  });

  app.put('/api/members/:id', requireAuth, requireAdmin, (req: Request, res: Response) => {
    const member = db.members.find((m) => m.id === req.params.id);
    if (!member) {
      res.status(404).json({ error: '담당자를 찾을 수 없습니다.' });
      return;
    }
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : member.name;
    if (!name) {
      res.status(400).json({ error: '담당자 이름을 입력해주세요.' });
      return;
    }
    if (db.members.some((m) => m.id !== member.id && m.name === name)) {
      res.status(409).json({ error: '이미 동일한 이름의 담당자가 존재합니다.' });
      return;
    }

    member.name = name;
    if (typeof req.body?.department === 'string' && req.body.department.trim()) {
      member.department = req.body.department.trim();
    }
    if (typeof req.body?.role === 'string') {
      member.role = req.body.role.trim();
    }
    if (Number(req.body?.targetHours) > 0) {
      member.targetHours = Number(req.body.targetHours);
    }
    if (typeof req.body?.isGrayed === 'boolean') {
      member.isGrayed = req.body.isGrayed;
    }
    if (typeof req.body?.note === 'string') {
      member.note = req.body.note.trim();
    }

    saveState(db);
    res.json(member);
  });

  app.delete('/api/members/:id', requireAuth, requireAdmin, (req: Request, res: Response) => {
    const idx = db.members.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: '담당자를 찾을 수 없습니다.' });
      return;
    }
    const [removed] = db.members.splice(idx, 1);
    db.tasks = db.tasks.filter((t) => t.memberId !== removed.id);
    saveState(db);
    res.json({ deletedMember: removed });
  });

  // Task CRUD (Admin only)
  app.post('/api/tasks', requireAuth, requireAdmin, (req: Request, res: Response) => {
    const memberId = typeof req.body?.memberId === 'string' ? req.body.memberId.trim() : '';
    const majorCategory = typeof req.body?.majorCategory === 'string' ? req.body.majorCategory.trim() : '';
    const minorCategory = typeof req.body?.minorCategory === 'string' ? req.body.minorCategory.trim() : '';
    const detailTask = typeof req.body?.detailTask === 'string' ? req.body.detailTask.trim() : '';
    const basis = typeof req.body?.basis === 'string' ? req.body.basis.trim() : '';
    const cycle = req.body?.cycle;
    const frequency = Number(req.body?.frequency);
    const hoursPerUnit = Number(req.body?.hoursPerUnit);
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';

    if (!db.members.some((m) => m.id === memberId)) {
      res.status(400).json({ error: '유효한 담당자를 선택해주세요.' });
      return;
    }
    if (!majorCategory || !minorCategory || !detailTask || !basis) {
      res.status(400).json({ error: '대분류, 소분류, 세부업무, 산출근거를 모두 입력해주세요.' });
      return;
    }
    if (!isValidCycle(cycle)) {
      res.status(400).json({ error: '발생주기는 년, 월, 주 중 하나여야 합니다.' });
      return;
    }
    if (!Number.isFinite(frequency) || frequency <= 0 || !Number.isFinite(hoursPerUnit) || hoursPerUnit <= 0) {
      res.status(400).json({ error: '발생횟수와 1회당 소요시간은 0보다 큰 숫자여야 합니다.' });
      return;
    }

    const annualHours = typeof req.body?.annualHours === 'number' && req.body.annualHours > 0
      ? Math.round(req.body.annualHours * 10) / 10
      : calculateAnnualHours(cycle, frequency, hoursPerUnit);

    const newTask: TaskItem = {
      id: `task-${crypto.randomUUID().slice(0, 8)}`,
      memberId,
      majorCategory,
      minorCategory,
      detailTask,
      basis,
      cycle,
      frequency,
      hoursPerUnit,
      annualHours,
      note,
    };

    db.tasks.push(newTask);
    saveState(db);
    res.status(201).json(newTask);
  });

  app.post('/api/tasks/batch', requireAuth, requireAdmin, (req: Request, res: Response) => {
    const rawItems = Array.isArray(req.body?.tasks) ? req.body.tasks : [];
    if (rawItems.length === 0) {
      res.status(400).json({ error: '추가할 업무 항목을 선택해주세요.' });
      return;
    }

    const created: TaskItem[] = [];
    for (const item of rawItems) {
      const memberId = typeof item?.memberId === 'string' ? item.memberId.trim() : '';
      const majorCategory = typeof item?.majorCategory === 'string' ? item.majorCategory.trim() : '';
      const minorCategory = typeof item?.minorCategory === 'string' ? item.minorCategory.trim() : '';
      const detailTask = typeof item?.detailTask === 'string' ? item.detailTask.trim() : '';
      const basis = typeof item?.basis === 'string' ? item.basis.trim() : '';
      const cycle = item?.cycle;
      const frequency = Number(item?.frequency);
      const hoursPerUnit = Number(item?.hoursPerUnit);
      const note = typeof item?.note === 'string' ? item.note.trim() : '';

      if (
        !db.members.some((m) => m.id === memberId) ||
        !majorCategory ||
        !minorCategory ||
        !detailTask ||
        !basis ||
        !isValidCycle(cycle) ||
        !Number.isFinite(frequency) ||
        frequency <= 0 ||
        !Number.isFinite(hoursPerUnit) ||
        hoursPerUnit <= 0
      ) {
        res.status(400).json({ error: '선택한 업무 항목 중 유효하지 않은 데이터가 포함되어 있습니다.' });
        return;
      }

      const annualHours = typeof item?.annualHours === 'number' && item.annualHours > 0
        ? Math.round(item.annualHours * 10) / 10
        : calculateAnnualHours(cycle, frequency, hoursPerUnit);

      created.push({
        id: `task-${crypto.randomUUID().slice(0, 8)}`,
        memberId,
        majorCategory,
        minorCategory,
        detailTask,
        basis,
        cycle,
        frequency,
        hoursPerUnit,
        annualHours,
        note,
      });
    }

    db.tasks.push(...created);
    saveState(db);
    res.status(201).json({ tasks: created });
  });

  app.put('/api/tasks/:id', requireAuth, requireAdmin, (req: Request, res: Response) => {
    const task = db.tasks.find((t) => t.id === req.params.id);
    if (!task) {
      res.status(404).json({ error: '업무 항목을 찾을 수 없습니다.' });
      return;
    }

    const memberId = typeof req.body?.memberId === 'string' ? req.body.memberId.trim() : task.memberId;
    if (!db.members.some((m) => m.id === memberId)) {
      res.status(400).json({ error: '유효한 담당자를 선택해주세요.' });
      return;
    }

    const majorCategory = typeof req.body?.majorCategory === 'string' ? req.body.majorCategory.trim() : task.majorCategory;
    const minorCategory = typeof req.body?.minorCategory === 'string' ? req.body.minorCategory.trim() : task.minorCategory;
    const detailTask = typeof req.body?.detailTask === 'string' ? req.body.detailTask.trim() : task.detailTask;
    const basis = typeof req.body?.basis === 'string' ? req.body.basis.trim() : task.basis;
    const cycle = req.body?.cycle ?? task.cycle;
    const frequency = req.body?.frequency !== undefined ? Number(req.body.frequency) : task.frequency;
    const hoursPerUnit = req.body?.hoursPerUnit !== undefined ? Number(req.body.hoursPerUnit) : task.hoursPerUnit;
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : (task.note ?? '');

    if (!majorCategory || !minorCategory || !detailTask || !basis) {
      res.status(400).json({ error: '대분류, 소분류, 세부업무, 산출근거를 모두 입력해주세요.' });
      return;
    }
    if (!isValidCycle(cycle)) {
      res.status(400).json({ error: '발생주기는 년, 월, 주 중 하나여야 합니다.' });
      return;
    }
    if (!Number.isFinite(frequency) || frequency <= 0 || !Number.isFinite(hoursPerUnit) || hoursPerUnit <= 0) {
      res.status(400).json({ error: '발생횟수와 1회당 소요시간은 0보다 큰 숫자여야 합니다.' });
      return;
    }

    task.memberId = memberId;
    task.majorCategory = majorCategory;
    task.minorCategory = minorCategory;
    task.detailTask = detailTask;
    task.basis = basis;
    task.cycle = cycle;
    task.frequency = frequency;
    task.hoursPerUnit = hoursPerUnit;
    task.annualHours = typeof req.body?.annualHours === 'number' && req.body.annualHours > 0
      ? Math.round(req.body.annualHours * 10) / 10
      : calculateAnnualHours(cycle, frequency, hoursPerUnit);
    task.note = note;

    saveState(db);
    res.json(task);
  });

  app.delete('/api/tasks/:id', requireAuth, requireAdmin, (req: Request, res: Response) => {
    const idx = db.tasks.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: '업무 항목을 찾을 수 없습니다.' });
      return;
    }
    const [removed] = db.tasks.splice(idx, 1);
    saveState(db);
    res.json({ deletedTask: removed });
  });

  app.post('/api/reset', requireAuth, requireAdmin, (_req: Request, res: Response) => {
    const currentPin = db.pin;
    const currentHintVisible = db.pinHintVisible;
    db = {
      ...createInitialState(),
      pin: currentPin,
      pinHintVisible: currentHintVisible,
    };
    saveState(db);
    res.json({
      organization: db.organization,
      documentTitle: db.documentTitle,
      members: db.members,
      tasks: db.tasks,
      isDefaultPin: db.pin === DEFAULT_PIN,
      pinHintVisible: db.pinHintVisible,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
