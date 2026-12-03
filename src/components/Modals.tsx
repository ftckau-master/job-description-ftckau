import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, RotateCcw, X } from 'lucide-react';
import { MAJOR_CATEGORIES, MINOR_CATEGORIES } from '../data/initialData.ts';
import type { CycleType, TaskItem, TeamMember } from '../types/dashboard.ts';
import { STANDARD_ANNUAL_HOURS, calculateAnnualHours } from '../types/dashboard.ts';

interface TaskFormModalProps {
  isOpen: boolean;
  members: TeamMember[];
  initialMemberId?: string;
  editingTask: TaskItem | null;
  onClose: () => void;
  onSubmit: (payload: {
    memberId: string;
    majorCategory: string;
    minorCategory: string;
    detailTask: string;
    basis: string;
    cycle: CycleType;
    frequency: number;
    hoursPerUnit: number;
    annualHours: number;
    note?: string;
  }) => Promise<void>;
}

export function TaskFormModal({
  isOpen,
  members,
  initialMemberId,
  editingTask,
  onClose,
  onSubmit,
}: TaskFormModalProps) {
  const [memberId, setMemberId] = useState('');
  const [majorCategory, setMajorCategory] = useState('교육 및 사업 운영');
  const [minorCategory, setMinorCategory] = useState('교육운영');
  const [detailTask, setDetailTask] = useState('');
  const [basis, setBasis] = useState('');
  const [cycle, setCycle] = useState<CycleType>('년');
  const [frequency, setFrequency] = useState('1');
  const [hoursPerUnit, setHoursPerUnit] = useState('8.0');
  const [manualAnnual, setManualAnnual] = useState(false);
  const [customAnnualHours, setCustomAnnualHours] = useState('8.0');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingTask) {
      setMemberId(editingTask.memberId);
      setMajorCategory(editingTask.majorCategory);
      setMinorCategory(editingTask.minorCategory);
      setDetailTask(editingTask.detailTask);
      setBasis(editingTask.basis);
      setCycle(editingTask.cycle);
      setFrequency(String(editingTask.frequency));
      setHoursPerUnit(String(editingTask.hoursPerUnit));
      const computed = calculateAnnualHours(
        editingTask.cycle,
        editingTask.frequency,
        editingTask.hoursPerUnit,
      );
      const differs = Math.abs(computed - editingTask.annualHours) > 0.05;
      setManualAnnual(differs);
      setCustomAnnualHours(String(editingTask.annualHours));
      setNote(editingTask.note ?? '');
    } else {
      setMemberId(initialMemberId || members[0]?.id || '');
      setMajorCategory('교육 및 사업 운영');
      setMinorCategory('교육운영');
      setDetailTask('');
      setBasis('');
      setCycle('년');
      setFrequency('1');
      setHoursPerUnit('8.0');
      setManualAnnual(false);
      setCustomAnnualHours('8.0');
      setNote('');
    }
  }, [isOpen, editingTask, initialMemberId, members]);

  if (!isOpen) return null;

  const freqNum = Number(frequency) || 0;
  const hoursNum = Number(hoursPerUnit) || 0;
  const computedAnnual = calculateAnnualHours(cycle, freqNum, hoursNum);
  const finalAnnual = manualAnnual ? Number(customAnnualHours) || 0 : computedAnnual;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!memberId) {
      setError('담당자를 선택해주세요.');
      return;
    }
    if (!majorCategory.trim() || !minorCategory.trim() || !detailTask.trim() || !basis.trim()) {
      setError('대분류, 소분류, 세부업무, 산출근거를 모두 입력해주세요.');
      return;
    }
    if (freqNum <= 0 || hoursNum <= 0 || finalAnnual <= 0) {
      setError('발생횟수와 소요시간은 0보다 커야 합니다.');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({
        memberId,
        majorCategory: majorCategory.trim(),
        minorCategory: minorCategory.trim(),
        detailTask: detailTask.trim(),
        basis: basis.trim(),
        cycle,
        frequency: freqNum,
        hoursPerUnit: hoursNum,
        annualHours: Math.round(finalAnnual * 10) / 10,
        note: note.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '저장 중 오류가 발생했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            {editingTask ? '업무 내용 수정' : '새 업무 내용 추가'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                담당자 *
              </label>
              <select
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.role})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                발생주기 *
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg h-10">
                {(['년', '월', '주'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCycle(c)}
                    className={`text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      cycle === c
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {c} ({c === '주' ? '×52' : c === '월' ? '×12' : '×1'})
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                대분류 *
              </label>
              <input
                type="text"
                list="major-category-options"
                value={majorCategory}
                onChange={(e) => setMajorCategory(e.target.value)}
                placeholder="예: 교육 및 사업 운영"
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <datalist id="major-category-options">
                {MAJOR_CATEGORIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                소분류 *
              </label>
              <input
                type="text"
                list="minor-category-options"
                value={minorCategory}
                onChange={(e) => setMinorCategory(e.target.value)}
                placeholder="예: 교육운영"
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <datalist id="minor-category-options">
                {MINOR_CATEGORIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              세부업무 *
            </label>
            <input
              type="text"
              value={detailTask}
              onChange={(e) => setDetailTask(e.target.value)}
              placeholder="예: APP 교육과정, 매뉴얼 제.개정, 훈련생 관리"
              className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              산출근거 *
            </label>
            <textarea
              rows={2}
              value={basis}
              onChange={(e) => setBasis(e.target.value)}
              placeholder="예: 학술 강의, FTD 실습 강의, 교육과정평가 회의"
              className="w-full p-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                발생횟수 ({cycle}당) *
              </label>
              <input
                type="number"
                step="1"
                min="0.1"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                1회당 소요시간 (h) *
              </label>
              <input
                type="number"
                step="0.5"
                min="0.1"
                value={hoursPerUnit}
                onChange={(e) => setHoursPerUnit(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-700">연간 소요시간 (h)</label>
                <button
                  type="button"
                  onClick={() => {
                    setManualAnnual((prev) => !prev);
                    if (!manualAnnual) setCustomAnnualHours(String(computedAnnual));
                  }}
                  className="text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
                >
                  {manualAnnual ? '자동계산' : '직접입력'}
                </button>
              </div>
              {manualAnnual ? (
                <input
                  type="number"
                  step="0.5"
                  min="0.1"
                  value={customAnnualHours}
                  onChange={(e) => setCustomAnnualHours(e.target.value)}
                  className="w-full h-10 px-3 text-sm font-mono font-bold tabular-nums bg-white border border-blue-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              ) : (
                <div className="w-full h-10 px-3 flex items-center justify-between text-sm font-mono font-bold tabular-nums bg-slate-50 border border-slate-200 rounded-lg text-slate-900">
                  <span>{computedAnnual.toLocaleString('ko-KR', { minimumFractionDigits: 1 })}</span>
                  <span className="text-xs font-sans font-normal text-slate-500">시간</span>
                </div>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              비고 (선택)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="추가 참고사항이 있으면 입력하세요"
              className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {error && (
            <p className="text-sm font-medium text-red-600" role="alert">
              {error}
            </p>
          )}

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              {submitting ? '저장 중...' : editingTask ? '수정 저장' : '업무 추가'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface MemberFormModalProps {
  isOpen: boolean;
  editingMember: TeamMember | null;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    department: string;
    role: string;
    targetHours: number;
    note?: string;
  }) => Promise<void>;
}

export function MemberFormModal({
  isOpen,
  editingMember,
  onClose,
  onSubmit,
}: MemberFormModalProps) {
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('본원_교육품질관리팀');
  const [role, setRole] = useState('');
  const [targetHours, setTargetHours] = useState(String(STANDARD_ANNUAL_HOURS));
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingMember) {
      setName(editingMember.name);
      setDepartment(editingMember.department);
      setRole(editingMember.role);
      setTargetHours(String(editingMember.targetHours));
      setNote(editingMember.note ?? '');
    } else {
      setName('');
      setDepartment('본원_교육품질관리팀');
      setRole('');
      setTargetHours(String(STANDARD_ANNUAL_HOURS));
      setNote('');
    }
  }, [isOpen, editingMember]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('담당자 이름을 입력해주세요.');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        department: department.trim() || '본원_교육품질관리팀',
        role: role.trim() || '담당 업무',
        targetHours: Number(targetHours) > 0 ? Number(targetHours) : STANDARD_ANNUAL_HOURS,
        note: note.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '저장 중 오류가 발생했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            {editingMember ? '담당자 정보 수정' : '새 담당자 추가'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              담당자 이름 *
            </label>
            <input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="예: 홍길동"
              className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              소속
            </label>
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                담당 역할
              </label>
              <input
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="예: 교육운영 및 평가"
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                연간 기준시간 (2027년 1.0 MM = 1,832h)
              </label>
              <input
                type="number"
                min="100"
                step="10"
                value={targetHours}
                onChange={(e) => setTargetHours(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              비고 (선택)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="참고 메모"
              className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {error && (
            <p className="text-sm font-medium text-red-600" role="alert">
              {error}
            </p>
          )}

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              {submitting ? '저장 중...' : editingMember ? '수정 저장' : '담당자 추가'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface PinSettingsModalProps {
  isOpen: boolean;
  currentPinValue: string;
  isDefaultPin: boolean;
  pinHintVisible: boolean;
  onClose: () => void;
  onUpdatePin: (payload: {
    currentPin?: string;
    newPin?: string;
    pinHintVisible?: boolean;
  }) => Promise<void>;
  onResetPin: () => Promise<void>;
  onLockNow: () => void;
}

export function PinSettingsModal({
  isOpen,
  currentPinValue,
  isDefaultPin,
  pinHintVisible,
  onClose,
  onUpdatePin,
  onResetPin,
  onLockNow,
}: PinSettingsModalProps) {
  const [revealPin, setRevealPin] = useState(true);
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setRevealPin(true);
    setCurrentPinInput('');
    setNewPinInput('');
    setConfirmPinInput('');
    setError(null);
    setSuccessMsg(null);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!currentPinInput.trim()) {
      setError('현재 비밀번호를 입력해주세요.');
      return;
    }
    if (newPinInput.trim().length < 4 || newPinInput.trim().length > 12) {
      setError('새 비밀번호는 4~12자리로 입력해주세요.');
      return;
    }
    if (newPinInput.trim() !== confirmPinInput.trim()) {
      setError('새 비밀번호 확인이 일치하지 않습니다.');
      return;
    }

    setSubmitting(true);
    try {
      await onUpdatePin({
        currentPin: currentPinInput.trim(),
        newPin: newPinInput.trim(),
        pinHintVisible,
      });
      setCurrentPinInput('');
      setNewPinInput('');
      setConfirmPinInput('');
      setSuccessMsg('비밀번호가 변경되었습니다.');
    } catch (err) {
      setError(err instanceof Error ? err.message : '비밀번호 변경에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleHint = async () => {
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await onUpdatePin({ pinHintVisible: !pinHintVisible });
      setSuccessMsg(
        !pinHintVisible
          ? '잠금 화면에 비밀번호 안내가 표시됩니다.'
          : '잠금 화면의 비밀번호 안내를 숨겼습니다.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '설정 변경에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async () => {
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await onResetPin();
      setSuccessMsg('비밀번호가 초기값(0000)으로 초기화되었습니다.');
    } catch (err) {
      setError(err instanceof Error ? err.message : '초기화에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-slate-700" />
            <h2 className="text-base font-bold text-slate-900">비밀번호 및 잠금 관리</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Current PIN Display */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-500">현재 설정된 비밀번호</p>
                <p className="mt-1 text-lg font-mono font-bold tracking-[0.25em] text-slate-900 tabular-nums">
                  {revealPin ? currentPinValue : '••••'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRevealPin((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                {revealPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{revealPin ? '번호 숨기기' : '번호 보이기'}</span>
              </button>
            </div>

            <div className="pt-2.5 border-t border-slate-200 flex items-center justify-between gap-3">
              <div className="text-xs text-slate-600">
                잠금 화면에서 비밀번호 안내 표시
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={handleToggleHint}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  pinHintVisible
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                }`}
              >
                {pinHintVisible ? '표시 중' : '숨김'}
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              최초 기본 비밀번호는 <span className="font-mono font-semibold text-slate-800">0000</span>으로 설정되어 있습니다.
            </p>
          </div>

          {/* Change PIN Form */}
          <form onSubmit={handleChangePin} className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900">비밀번호 변경</h3>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                현재 비밀번호
              </label>
              <input
                type="text"
                value={currentPinInput}
                onChange={(e) => setCurrentPinInput(e.target.value)}
                placeholder={`현재 비밀번호 입력 (예: ${currentPinValue})`}
                className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  새 비밀번호 (4~12자리)
                </label>
                <input
                  type="text"
                  value={newPinInput}
                  onChange={(e) => setNewPinInput(e.target.value)}
                  placeholder="새 번호"
                  className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  새 비밀번호 확인
                </label>
                <input
                  type="text"
                  value={confirmPinInput}
                  onChange={(e) => setConfirmPinInput(e.target.value)}
                  placeholder="다시 입력"
                  className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            {error && (
              <p className="text-xs font-medium text-red-600" role="alert">
                {error}
              </p>
            )}
            {successMsg && (
              <p className="text-xs font-medium text-emerald-600" role="status">
                {successMsg}
              </p>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              {!isDefaultPin ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>0000으로 초기화</span>
                </button>
              ) : (
                <span />
              )}
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                비밀번호 저장
              </button>
            </div>
          </form>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              onClick={onLockNow}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>지금 화면 잠금</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              닫기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface AdminAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onVerify: (password: string) => Promise<void>;
}

export function AdminAuthModal({
  isOpen,
  onClose,
  onVerify,
}: AdminAuthModalProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setPassword('');
    setError(null);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim() || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await onVerify(password.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '비밀번호가 일치하지 않습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">관리자 인증</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label htmlFor="admin-password-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
              관리자 비밀번호
            </label>
            <input
              id="admin-password-input"
              type="password"
              autoFocus
              autoComplete="off"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="비밀번호 입력"
              className="w-full h-10 px-3 text-sm font-mono tracking-widest bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-700"
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-red-600" role="alert">
              {error}
            </p>
          )}

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={!password.trim() || submitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
            >
              {submitting ? '확인 중...' : '확인'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

