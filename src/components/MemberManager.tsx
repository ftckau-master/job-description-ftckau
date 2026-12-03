import React, { useState } from 'react';
import { ArrowRight, Pencil, Plus, Trash2, UserPlus } from 'lucide-react';
import type { TaskItem, TeamMember } from '../types/dashboard.ts';
import { calculateManMonth } from '../types/dashboard.ts';

interface MemberManagerProps {
  isAdmin: boolean;
  members: TeamMember[];
  tasks: TaskItem[];
  onAddMember: () => void;
  onEditMember: (member: TeamMember) => void;
  onDeleteMember: (memberId: string) => Promise<void>;
  onSelectMemberTasks: (memberId: string) => void;
  onAddTaskForMember: (memberId: string, mode?: 'reference' | 'manual') => void;
}

export function MemberManager({
  isAdmin,
  members,
  tasks,
  onAddMember,
  onEditMember,
  onDeleteMember,
  onSelectMemberTasks,
  onAddTaskForMember,
}: MemberManagerProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleConfirmDelete = async (memberId: string) => {
    setDeletingId(memberId);
    try {
      await onDeleteMember(memberId);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">담당자 인원 현황</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isAdmin
              ? '이름, 담당 역할, 기준 연간시간을 추가·수정·삭제할 수 있습니다. 각 담당자별 기존 업무 참조 추가도 지원합니다.'
              : '팀 내 등록된 담당자별 연간 소요시간 및 Man-Month 현황을 확인할 수 있습니다.'}
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={onAddMember}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>새 담당자 추가</span>
          </button>
        )}
      </div>

      {members.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl py-16 px-6 text-center">
          <p className="text-base font-semibold text-slate-900">등록된 담당자가 없습니다.</p>
          <p className="mt-1 text-sm text-slate-500">
            {isAdmin ? '새 담당자를 추가한 뒤 세부업무를 배정하세요.' : '등록된 인원 정보가 없습니다.'}
          </p>
          {isAdmin && (
            <button
              type="button"
              onClick={onAddMember}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>첫 담당자 추가</span>
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">이름</th>
                  <th className="py-3 px-4 whitespace-nowrap">소속</th>
                  <th className="py-3 px-4">담당 역할 및 비고</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">세부업무</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">연간 소요시간</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">기준 / 대비</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Man-Month</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">관리</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {members.map((member) => {
                  const memberTasks = tasks.filter((t) => t.memberId === member.id);
                  const totalHours = Math.round(
                    memberTasks.reduce((sum, t) => sum + t.annualHours, 0) * 10,
                  ) / 10;
                  const mm = calculateManMonth(totalHours, member.targetHours);
                  const ratioPct = member.targetHours > 0
                    ? Math.round((totalHours / member.targetHours) * 100)
                    : 0;
                  const isConfirming = confirmDeleteId === member.id;
                  const isDeleting = deletingId === member.id;
                  const grayed = Boolean(member.isGrayed);

                  return (
                    <tr
                      key={member.id}
                      className={`transition-colors align-middle ${
                        grayed
                          ? 'bg-slate-100/75 hover:bg-slate-100 text-slate-400'
                          : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className={`py-3.5 px-4 font-bold whitespace-nowrap ${grayed ? 'text-slate-400' : 'text-slate-900'}`}>
                        <div>{member.name}</div>
                        {grayed && (
                          <div className="text-[11px] font-normal text-slate-400">이전 · 회색</div>
                        )}
                      </td>
                      <td className={`py-3.5 px-4 whitespace-nowrap ${grayed ? 'text-slate-400' : 'text-slate-600'}`}>
                        {member.department}
                      </td>
                      <td className={`py-3.5 px-4 min-w-[220px] ${grayed ? 'text-slate-400' : 'text-slate-700'}`}>
                        <div className={`font-medium ${grayed ? 'text-slate-400' : 'text-slate-900'}`}>
                          {member.role}
                        </div>
                        {member.note && (
                          <div className={`text-xs mt-0.5 ${grayed ? 'text-slate-400' : 'text-slate-500'}`}>
                            {member.note}
                          </div>
                        )}
                      </td>
                      <td className={`py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap ${grayed ? 'text-slate-400' : 'text-slate-700'}`}>
                        {memberTasks.length}건
                      </td>
                      <td className={`py-3.5 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${grayed ? 'text-slate-400' : 'text-slate-900'}`}>
                        {totalHours.toLocaleString('ko-KR', {
                          minimumFractionDigits: 1,
                          maximumFractionDigits: 1,
                        })}h
                      </td>
                      <td className={`py-3.5 px-4 text-right font-mono tabular-nums text-xs whitespace-nowrap ${grayed ? 'text-slate-400' : 'text-slate-600'}`}>
                        {member.targetHours.toLocaleString('ko-KR')}h ({ratioPct}%)
                      </td>
                      <td className={`py-3.5 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${grayed ? 'text-slate-400' : 'text-slate-700'}`}>
                        {mm.toFixed(1)} MM
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {isConfirming ? (
                          <div className="inline-flex items-center gap-1.5">
                            <span className="text-xs text-red-600 mr-1">
                              업무 {memberTasks.length}건 포함 삭제?
                            </span>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleConfirmDelete(member.id)}
                              className="px-2.5 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md transition-colors cursor-pointer"
                            >
                              {isDeleting ? '삭제중' : '삭제 확인'}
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
                              onClick={() => onSelectMemberTasks(member.id)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                                grayed
                                  ? 'text-slate-400 hover:bg-slate-200/70 hover:text-slate-600'
                                  : 'text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              <span>업무 보기</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onAddTaskForMember(
                                      member.id,
                                      memberTasks.length === 0 ? 'reference' : 'manual',
                                    )
                                  }
                                  aria-label={`${member.name} 업무 추가`}
                                  className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                                >
                                  <Plus className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onEditMember(member)}
                                  aria-label={`${member.name} 정보 수정`}
                                  className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(member.id)}
                                  aria-label={`${member.name} 삭제`}
                                  className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
