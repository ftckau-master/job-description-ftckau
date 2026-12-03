import React, { useMemo, useState } from 'react';
import { Copy, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { CycleType, TaskItem, TeamMember } from '../types/dashboard.ts';
import { STANDARD_ANNUAL_HOURS, calculateManMonth } from '../types/dashboard.ts';

interface TaskTableProps {
  isAdmin: boolean;
  members: TeamMember[];
  tasks: TaskItem[];
  selectedMemberId: string;
  onChangeMemberFilter: (memberId: string) => void;
  onAddTask: (defaultMemberId?: string, mode?: 'reference' | 'manual') => void;
  onEditTask: (task: TaskItem) => void;
  onDeleteTask: (taskId: string) => Promise<void>;
}

export function TaskTable({
  isAdmin,
  members,
  tasks,
  selectedMemberId,
  onChangeMemberFilter,
  onAddTask,
  onEditTask,
  onDeleteTask,
}: TaskTableProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [majorFilter, setMajorFilter] = useState<string>('all');
  const [cycleFilter, setCycleFilter] = useState<'all' | CycleType>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const memberById = useMemo(() => {
    const map = new Map<string, TeamMember>();
    for (const m of members) {
      map.set(m.id, m);
    }
    return map;
  }, [members]);

  const majorCategories = useMemo(() => {
    const set = new Set<string>();
    for (const t of tasks) {
      set.add(t.majorCategory);
    }
    return Array.from(set);
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return tasks.filter((task) => {
      if (selectedMemberId !== 'all' && task.memberId !== selectedMemberId) return false;
      if (majorFilter !== 'all' && task.majorCategory !== majorFilter) return false;
      if (cycleFilter !== 'all' && task.cycle !== cycleFilter) return false;
      if (!query) return true;

      const memberName = memberById.get(task.memberId)?.name ?? '';
      return (
        memberName.toLowerCase().includes(query) ||
        task.majorCategory.toLowerCase().includes(query) ||
        task.minorCategory.toLowerCase().includes(query) ||
        task.detailTask.toLowerCase().includes(query) ||
        task.basis.toLowerCase().includes(query)
      );
    });
  }, [tasks, selectedMemberId, majorFilter, cycleFilter, searchQuery, memberById]);

  const filteredTotalHours = useMemo(
    () => Math.round(filteredTasks.reduce((sum, t) => sum + t.annualHours, 0) * 10) / 10,
    [filteredTasks],
  );
  const selectedMember = selectedMemberId !== 'all' ? memberById.get(selectedMemberId) : null;
  const filteredManMonth = calculateManMonth(
    filteredTotalHours,
    selectedMember?.targetHours || STANDARD_ANNUAL_HOURS,
  );

  const handleConfirmDelete = async (taskId: string) => {
    setDeletingId(taskId);
    try {
      await onDeleteTask(taskId);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="세부업무, 산출근거, 소분류, 담당자 검색"
                className="w-full h-10 pl-9 pr-8 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="검색어 지우기"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <select
              value={selectedMemberId}
              onChange={(e) => onChangeMemberFilter(e.target.value)}
              aria-label="담당자 필터"
              className="h-10 px-3 text-sm text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
            >
              <option value="all">전체 담당자 ({members.length}명)</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}{m.isGrayed ? ' (이전·회색)' : ''}
                </option>
              ))}
            </select>

            <select
              value={majorFilter}
              onChange={(e) => setMajorFilter(e.target.value)}
              aria-label="대분류 필터"
              className="h-10 px-3 text-sm text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
            >
              <option value="all">전체 대분류</option>
              {majorCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
              {(['all', '년', '월', '주'] as const).map((cycle) => (
                <button
                  key={cycle}
                  type="button"
                  onClick={() => setCycleFilter(cycle)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    cycleFilter === cycle
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cycle === 'all' ? '전체 주기' : `${cycle} 단위`}
                </button>
              ))}
            </div>
          </div>

          {isAdmin && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onAddTask(selectedMemberId !== 'all' ? selectedMemberId : undefined, 'reference')
                }
                className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>기존 업무 참조</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onAddTask(selectedMemberId !== 'all' ? selectedMemberId : undefined, 'manual')
                }
                className="inline-flex items-center gap-1.5 h-10 px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>직접 입력 추가</span>
              </button>
            </div>
          )}
        </div>

        {/* Summary Strip inside Toolbar */}
        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <span>
              조회 대상:{' '}
              <strong className={selectedMember?.isGrayed ? 'text-slate-500' : 'text-slate-900'}>
                {selectedMember
                  ? `${selectedMember.name} (${selectedMember.role})`
                  : '전체 등록 인원 (이전 인원 포함)'}
              </strong>
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {filteredTasks.length}건
            </span>
          </div>
          <div className="flex items-center gap-3 font-mono tabular-nums">
            <span>
              합계 소요시간:{' '}
              <strong className="text-slate-900">
                {filteredTotalHours.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}h
              </strong>
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>
              공수: <strong className="text-slate-900">{filteredManMonth.toFixed(1)} MM</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Data Grid */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredTasks.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <p className="text-base font-semibold text-slate-900">
              {selectedMember
                ? `${selectedMember.name} 담당자에게 등록된 조건의 업무가 없습니다.`
                : '조건에 일치하는 업무 내역이 없습니다.'}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {isAdmin
                ? '기존 담당자의 업무를 참조해 선택 추가하거나 새 업무를 직접 입력할 수 있습니다.'
                : '관리자 모드에서 기존 업무를 참조하거나 직접 입력하여 업무를 등록할 수 있습니다.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              {(searchQuery || majorFilter !== 'all' || cycleFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setMajorFilter('all');
                    setCycleFilter('all');
                  }}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  필터 초기화
                </button>
              )}
              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      onAddTask(selectedMemberId !== 'all' ? selectedMemberId : undefined, 'reference')
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>기존 업무 참조하여 추가</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onAddTask(selectedMemberId !== 'all' ? selectedMemberId : undefined, 'manual')
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{selectedMember ? `${selectedMember.name} 직접 입력 추가` : '새 업무 직접 입력'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">담당자</th>
                  <th className="py-3 px-4 whitespace-nowrap">분류 (대분류 · 소분류)</th>
                  <th className="py-3 px-4 whitespace-nowrap">세부업무</th>
                  <th className="py-3 px-4">산출근거</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">주기</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">횟수</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">1회(h)</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">연간(h)</th>
                  {isAdmin && <th className="py-3 px-4 text-right whitespace-nowrap">관리</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredTasks.map((task) => {
                  const member = memberById.get(task.memberId);
                  const grayed = Boolean(member?.isGrayed);
                  const isConfirming = confirmDeleteId === task.id;
                  const isDeleting = deletingId === task.id;
                  return (
                    <tr
                      key={task.id}
                      className={`transition-colors align-top ${
                        grayed
                          ? 'bg-slate-100/70 hover:bg-slate-100 text-slate-400'
                          : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className={`py-3 px-4 font-semibold whitespace-nowrap ${grayed ? 'text-slate-400' : 'text-slate-900'}`}>
                        <div>{member?.name ?? '미지정'}</div>
                        {grayed && <div className="text-[11px] font-normal text-slate-400">이전·회색</div>}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className={`font-medium ${grayed ? 'text-slate-400' : 'text-slate-800'}`}>
                          {task.minorCategory}
                        </div>
                        <div className={`text-xs ${grayed ? 'text-slate-400' : 'text-slate-500'}`}>
                          {task.majorCategory}
                        </div>
                      </td>
                      <td className={`py-3 px-4 font-medium min-w-[140px] ${grayed ? 'text-slate-400' : 'text-slate-900'}`}>
                        {task.detailTask}
                      </td>
                      <td className={`py-3 px-4 min-w-[220px] max-w-md leading-relaxed ${grayed ? 'text-slate-400' : 'text-slate-600'}`}>
                        {task.basis}
                        {task.note && (
                          <div className="mt-1 text-xs text-slate-400">비고: {task.note}</div>
                        )}
                      </td>
                      <td className={`py-3 px-3 text-center whitespace-nowrap ${grayed ? 'text-slate-400' : 'text-slate-700'}`}>
                        {task.cycle}
                      </td>
                      <td className={`py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap ${grayed ? 'text-slate-400' : 'text-slate-700'}`}>
                        {task.frequency}
                      </td>
                      <td className={`py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap ${grayed ? 'text-slate-400' : 'text-slate-700'}`}>
                        {task.hoursPerUnit.toFixed(1)}
                      </td>
                      <td className={`py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${grayed ? 'text-slate-400' : 'text-slate-900'}`}>
                        {task.annualHours.toLocaleString('ko-KR', {
                          minimumFractionDigits: 1,
                          maximumFractionDigits: 1,
                        })}
                      </td>
                      {isAdmin && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {isConfirming ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => handleConfirmDelete(task.id)}
                                className="px-2.5 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md transition-colors cursor-pointer"
                              >
                                {isDeleting ? '삭제중' : '확인'}
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                              >
                                취소
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEditTask(task)}
                                aria-label={`${task.detailTask} 수정`}
                                className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(task.id)}
                                aria-label={`${task.detailTask} 삭제`}
                                className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50 text-sm font-semibold text-slate-900">
                  <td colSpan={7} className="py-3 px-4 text-right">
                    조회된 업무 연간 총 소요시간
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {filteredTotalHours.toLocaleString('ko-KR', {
                      minimumFractionDigits: 1,
                      maximumFractionDigits: 1,
                    })}
                  </td>
                  {isAdmin && (
                    <td className="py-3 px-4 text-right text-xs font-mono tabular-nums text-slate-500">
                      {filteredManMonth.toFixed(1)} MM
                    </td>
                  )}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
