import React, { useCallback, useEffect, useState } from 'react';
import {
  FileText,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  Lock,
  Menu,
  Plus,
  ShieldOff,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  createMember,
  createTask,
  createTasksBatch,
  deleteMember,
  deleteTask,
  fetchAdminStatus,
  fetchAuthStatus,
  fetchCurrentPin,
  fetchDashboard,
  getStoredToken,
  logoutAdmin,
  logoutSession,
  resetDashboardData,
  resetPinToDefault,
  setStoredToken,
  updateMember,
  updatePinSettings,
  updateTask,
  verifyAdminPassword,
  verifyPin,
} from './api/client.ts';
import type { AuthStatusResponse } from './api/client.ts';
import { DocumentViewer } from './components/DocumentViewer.tsx';
import { MemberManager } from './components/MemberManager.tsx';
import {
  AdminAuthModal,
  MemberFormModal,
  PinSettingsModal,
  TaskFormModal,
} from './components/Modals.tsx';
import { OverviewPanel } from './components/OverviewPanel.tsx';
import { PinLockScreen } from './components/PinLockScreen.tsx';
import { TaskTable } from './components/TaskTable.tsx';
import type { TaskCreateInput, TaskItem, TeamMember } from './types/dashboard.ts';

type ActiveTab = 'overview' | 'tasks' | 'members' | 'document';

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [organization, setOrganization] = useState('비행교육원 · 본원 교육품질관리팀');
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [selectedMemberId, setSelectedMemberId] = useState<string>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Modal states
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskModalMemberId, setTaskModalMemberId] = useState<string | undefined>(undefined);
  const [taskModalMode, setTaskModalMode] = useState<'reference' | 'manual'>('reference');
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);

  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);

  const [adminModalOpen, setAdminModalOpen] = useState(false);

  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [currentPinValue, setCurrentPinValue] = useState('0000');
  const [isDefaultPin, setIsDefaultPin] = useState(true);
  const [pinHintVisible, setPinHintVisible] = useState(true);

  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadDashboardData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [dashboard, adminActive] = await Promise.all([
        fetchDashboard(),
        fetchAdminStatus(),
      ]);
      setOrganization(dashboard.organization);
      setMembers(dashboard.members);
      setTasks(dashboard.tasks);
      setIsDefaultPin(dashboard.isDefaultPin);
      setPinHintVisible(dashboard.pinHintVisible);
      setIsAdmin(adminActive);
      if (adminActive) {
        const pinInfo = await fetchCurrentPin().catch(() => null);
        if (pinInfo) {
          setCurrentPinValue(pinInfo.pin);
          setIsDefaultPin(pinInfo.isDefaultPin);
          setPinHintVisible(pinInfo.pinHintVisible);
        }
      }
      setIsUnlocked(true);
    } catch (err) {
      const status = (err as Error & { status?: number })?.status;
      if (status === 401) {
        setStoredToken(null);
        setIsAdmin(false);
        setIsUnlocked(false);
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const status = await fetchAuthStatus();
      setAuthStatus(status);
      setIsDefaultPin(status.isDefaultPin);
      setPinHintVisible(status.pinHintVisible);
    } catch {
      // ignore initial status fetch errors
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      await refreshAuthStatus();
      const existingToken = getStoredToken();
      if (existingToken && active) {
        await loadDashboardData();
      }
      if (active) {
        setAuthChecked(true);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, [loadDashboardData, refreshAuthStatus]);

  const handlePinSubmit = async (pin: string) => {
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const res = await verifyPin(pin);
      setStoredToken(res.token);
      await loadDashboardData();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : '비밀번호가 일치하지 않습니다.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAdminVerify = async (password: string) => {
    await verifyAdminPassword(password);
    setIsAdmin(true);
    const pinInfo = await fetchCurrentPin().catch(() => null);
    if (pinInfo) {
      setCurrentPinValue(pinInfo.pin);
      setIsDefaultPin(pinInfo.isDefaultPin);
      setPinHintVisible(pinInfo.pinHintVisible);
    }
    showToast('관리자 모드가 활성화되었습니다.');
  };

  const handleExitAdmin = async () => {
    await logoutAdmin();
    setIsAdmin(false);
    setTaskModalOpen(false);
    setMemberModalOpen(false);
    setPinModalOpen(false);
    showToast('일반 열람 모드로 전환되었습니다.');
  };

  const handleLockNow = async () => {
    setPinModalOpen(false);
    setAdminModalOpen(false);
    setIsAdmin(false);
    await logoutSession();
    setIsUnlocked(false);
    await refreshAuthStatus();
  };

  // Member Handlers (Admin only)
  const handleSaveMember = async (payload: {
    name: string;
    department: string;
    role: string;
    targetHours: number;
    isGrayed: boolean;
    note?: string;
  }) => {
    if (editingMember) {
      const updated = await updateMember(editingMember.id, payload);
      setMembers((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      showToast(`${updated.name} 담당자 정보가 수정되었습니다.`);
    } else {
      const created = await createMember(payload);
      setMembers((prev) => [...prev, created]);
      showToast(`${created.name} 담당자가 추가되었습니다.`);
    }
  };

  const handleDeleteMember = async (memberId: string) => {
    const target = members.find((m) => m.id === memberId);
    await deleteMember(memberId);
    setMembers((prev) => prev.filter((m) => m.id !== memberId));
    setTasks((prev) => prev.filter((t) => t.memberId !== memberId));
    if (selectedMemberId === memberId) {
      setSelectedMemberId('all');
    }
    showToast(`${target?.name ?? '담당자'} 및 연결된 업무가 삭제되었습니다.`);
  };

  // Task Handlers (Admin only)
  const handleSaveTask = async (payload: TaskCreateInput) => {
    if (editingTask) {
      const updated = await updateTask(editingTask.id, payload);
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      showToast('업무 내용이 수정되었습니다.');
    } else {
      const created = await createTask(payload);
      setTasks((prev) => [...prev, created]);
      showToast('새 업무 내용이 추가되었습니다.');
    }
  };

  const handleSaveTasksBatch = async (items: TaskCreateInput[]) => {
    const createdList = await createTasksBatch(items);
    setTasks((prev) => [...prev, ...createdList]);
    showToast(`참조 업무 ${createdList.length}건이 추가되었습니다.`);
  };

  const handleDeleteTask = async (taskId: string) => {
    await deleteTask(taskId);
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    showToast('업무 항목이 삭제되었습니다.');
  };

  const handleUpdatePin = async (payload: {
    currentPin?: string;
    newPin?: string;
    pinHintVisible?: boolean;
  }) => {
    const res = await updatePinSettings(payload);
    setCurrentPinValue(res.pin);
    setIsDefaultPin(res.isDefaultPin);
    setPinHintVisible(res.pinHintVisible);
    await refreshAuthStatus();
  };

  const handleResetPin = async () => {
    const res = await resetPinToDefault();
    setCurrentPinValue(res.pin);
    setIsDefaultPin(res.isDefaultPin);
    setPinHintVisible(res.pinHintVisible);
    await refreshAuthStatus();
  };

  const handleResetBaseline = async () => {
    const restored = await resetDashboardData();
    setMembers(restored.members);
    setTasks(restored.tasks);
    setSelectedMemberId('all');
    showToast('원본 PDF 직무분석 데이터로 복원되었습니다.');
  };

  const openAddTaskModal = (defaultMemberId?: string, mode: 'reference' | 'manual' = 'reference') => {
    if (!isAdmin) return;
    if (members.length === 0) {
      showToast('먼저 담당자를 추가해주세요.');
      setEditingMember(null);
      setMemberModalOpen(true);
      return;
    }
    setEditingTask(null);
    setTaskModalMemberId(defaultMemberId);
    setTaskModalMode(mode);
    setTaskModalOpen(true);
  };

  const openEditTaskModal = (task: TaskItem) => {
    if (!isAdmin) return;
    setEditingTask(task);
    setTaskModalMemberId(task.memberId);
    setTaskModalMode('manual');
    setTaskModalOpen(true);
  };

  const openAddMemberModal = () => {
    if (!isAdmin) return;
    setEditingMember(null);
    setMemberModalOpen(true);
  };

  const openEditMemberModal = (member: TeamMember) => {
    if (!isAdmin) return;
    setEditingMember(member);
    setMemberModalOpen(true);
  };

  const openPinSettingsModal = async () => {
    if (!isAdmin) return;
    const pinInfo = await fetchCurrentPin().catch(() => null);
    if (pinInfo) {
      setCurrentPinValue(pinInfo.pin);
      setIsDefaultPin(pinInfo.isDefaultPin);
      setPinHintVisible(pinInfo.pinHintVisible);
    }
    setPinModalOpen(true);
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500">대시보드 준비 중...</div>
      </div>
    );
  }

  if (!isUnlocked) {
    return (
      <PinLockScreen
        authStatus={authStatus}
        onSubmitPin={handlePinSubmit}
        error={authError}
        isSubmitting={authSubmitting}
      />
    );
  }

  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: '전체 현황', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'tasks', label: isAdmin ? '업무 내역 관리' : '업무 내역 조회', icon: <ListChecks className="w-4 h-4" /> },
    { id: 'members', label: isAdmin ? '담당자 관리' : '담당자 현황', icon: <Users className="w-4 h-4" /> },
    { id: 'document', label: '원본 직무분석서', icon: <FileText className="w-4 h-4" /> },
  ];

  const activeTabTitle: Record<ActiveTab, string> = {
    overview: '전체 직무분석 현황',
    tasks: isAdmin ? '세부업무 내역 관리' : '세부업무 내역 조회',
    members: isAdmin ? '담당자 인원 관리' : '담당자 인원 현황',
    document: '원본 직무분석서 및 내보내기',
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[264px] bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-5 py-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">비행교육원</p>
            <h1 className="text-base font-bold text-slate-900 tracking-tight">
              본원 교육품질관리팀
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="메뉴 닫기"
            className="p-1.5 text-slate-400 hover:text-slate-700 lg:hidden cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="p-3 space-y-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Member Quick Filter */}
        <div className="px-3 py-3 border-t border-slate-100 flex-1 overflow-y-auto">
          <div className="px-2 pb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">담당자별 바로가기</span>
            {isAdmin && (
              <button
                type="button"
                onClick={openAddMemberModal}
                aria-label="담당자 추가"
                className="p-1 text-slate-400 hover:text-slate-900 rounded cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                setSelectedMemberId('all');
                setActiveTab('tasks');
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-2.5 py-2 text-xs rounded-lg transition-colors cursor-pointer ${
                activeTab === 'tasks' && selectedMemberId === 'all'
                  ? 'bg-blue-50 text-blue-800 font-semibold'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span>전체 인원</span>
              <span className="font-mono tabular-nums">{tasks.length}건</span>
            </button>
            {members.map((m) => {
              const memberHours = tasks
                .filter((t) => t.memberId === m.id)
                .reduce((sum, t) => sum + t.annualHours, 0);
              const isSelected = activeTab === 'tasks' && selectedMemberId === m.id;
              const grayed = Boolean(m.isGrayed);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setSelectedMemberId(m.id);
                    setActiveTab('tasks');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 text-xs rounded-lg transition-colors cursor-pointer ${
                    isSelected
                      ? grayed
                        ? 'bg-slate-200/80 text-slate-600 font-semibold'
                        : 'bg-blue-50 text-blue-800 font-semibold'
                      : grayed
                        ? 'text-slate-400 bg-slate-100/60 hover:bg-slate-100'
                        : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">
                    {m.name}
                    {grayed && <span className="ml-1 text-[10px] text-slate-400">· 이전</span>}
                  </span>
                  <span className={`font-mono tabular-nums ${grayed ? 'text-slate-400' : 'text-slate-500'}`}>
                    {memberHours.toLocaleString('ko-KR', { maximumFractionDigits: 0 })}h
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sidebar Password & Lock Footer */}
        <div className="p-3 border-t border-slate-100 space-y-2 bg-slate-50/70">
          {isAdmin ? (
            <>
              <div className="px-2.5 py-2 rounded-lg bg-white border border-slate-200 flex items-center justify-between text-xs">
                <span className="text-slate-500">입장 비밀번호</span>
                <button
                  type="button"
                  onClick={openPinSettingsModal}
                  className="font-mono font-bold text-slate-900 hover:text-blue-700 tabular-nums cursor-pointer"
                >
                  {currentPinValue}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={openPinSettingsModal}
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>번호 변경</span>
                </button>
                <button
                  type="button"
                  onClick={handleLockNow}
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>화면 잠금</span>
                </button>
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={handleLockNow}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>화면 잠금</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract */}
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="메뉴 열기"
              className="p-2 -ml-2 text-slate-600 hover:text-slate-900 lg:hidden cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap shrink-0">
                {organization}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h2 className="font-bold text-slate-900 truncate">
                {activeTabTitle[activeTab]}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin ? (
              <>
                <button
                  type="button"
                  onClick={openAddMemberModal}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>담당자 추가</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openAddTaskModal(selectedMemberId !== 'all' ? selectedMemberId : undefined)
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>업무 추가</span>
                </button>
                <button
                  type="button"
                  onClick={handleExitAdmin}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ShieldOff className="w-3.5 h-3.5" />
                  <span>관리자 종료</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setAdminModalOpen(true)}
                aria-label="관리자 모드"
                className="px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:text-slate-500 hover:bg-slate-100/70 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                관리자
              </button>
            )}
          </div>
        </header>

        {/* Viewport Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {loadingData ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse"
                  />
                ))}
              </div>
              <div className="h-80 bg-white border border-slate-200 rounded-xl animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewPanel
                  isAdmin={isAdmin}
                  members={members}
                  tasks={tasks}
                  onSelectMember={(memberId) => {
                    setSelectedMemberId(memberId);
                    setActiveTab('tasks');
                  }}
                  onAddTaskForMember={(memberId, mode) => openAddTaskModal(memberId, mode)}
                  onAddMember={openAddMemberModal}
                />
              )}

              {activeTab === 'tasks' && (
                <TaskTable
                  isAdmin={isAdmin}
                  members={members}
                  tasks={tasks}
                  selectedMemberId={selectedMemberId}
                  onChangeMemberFilter={setSelectedMemberId}
                  onAddTask={openAddTaskModal}
                  onEditTask={openEditTaskModal}
                  onDeleteTask={handleDeleteTask}
                />
              )}

              {activeTab === 'members' && (
                <MemberManager
                  isAdmin={isAdmin}
                  members={members}
                  tasks={tasks}
                  onAddMember={openAddMemberModal}
                  onEditMember={openEditMemberModal}
                  onDeleteMember={handleDeleteMember}
                  onSelectMemberTasks={(memberId) => {
                    setSelectedMemberId(memberId);
                    setActiveTab('tasks');
                  }}
                  onAddTaskForMember={(memberId, mode) => openAddTaskModal(memberId, mode)}
                />
              )}

              {activeTab === 'document' && (
                <DocumentViewer
                  isAdmin={isAdmin}
                  members={members}
                  tasks={tasks}
                  onResetToBaseline={handleResetBaseline}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Modals */}
      <AdminAuthModal
        isOpen={adminModalOpen}
        onClose={() => setAdminModalOpen(false)}
        onVerify={handleAdminVerify}
      />

      {isAdmin && (
        <>
          <TaskFormModal
            isOpen={taskModalOpen}
            members={members}
            tasks={tasks}
            initialMemberId={taskModalMemberId}
            initialMode={taskModalMode}
            editingTask={editingTask}
            onClose={() => setTaskModalOpen(false)}
            onSubmit={handleSaveTask}
            onSubmitBatch={handleSaveTasksBatch}
          />

          <MemberFormModal
            isOpen={memberModalOpen}
            editingMember={editingMember}
            onClose={() => setMemberModalOpen(false)}
            onSubmit={handleSaveMember}
          />

          <PinSettingsModal
            isOpen={pinModalOpen}
            currentPinValue={currentPinValue}
            isDefaultPin={isDefaultPin}
            pinHintVisible={pinHintVisible}
            onClose={() => setPinModalOpen(false)}
            onUpdatePin={handleUpdatePin}
            onResetPin={handleResetPin}
            onLockNow={handleLockNow}
          />
        </>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-slate-900 text-white text-xs font-medium rounded-xl shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
