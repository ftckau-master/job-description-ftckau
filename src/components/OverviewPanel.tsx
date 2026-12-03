import React from 'react';
import { ArrowRight, CalendarDays, Plus, UserPlus } from 'lucide-react';
import type { TaskItem, TeamMember } from '../types/dashboard.ts';
import {
  STANDARD_ANNUAL_HOURS,
  STANDARD_HOLIDAY_DAYS,
  STANDARD_HOURS_PER_DAY,
  STANDARD_LEAVE_DAYS,
  STANDARD_TOTAL_DAYS,
  STANDARD_WEEKEND_DAYS,
  STANDARD_WORKING_DAYS,
  STANDARD_YEAR,
  calculateManMonth,
} from '../types/dashboard.ts';

interface OverviewPanelProps {
  isAdmin: boolean;
  members: TeamMember[];
  tasks: TaskItem[];
  onSelectMember: (memberId: string) => void;
  onAddTaskForMember: (memberId: string, mode?: 'reference' | 'manual') => void;
  onAddMember: () => void;
}

function getWorkloadStatus(
  hours: number,
  targetHours: number,
  isGrayed?: boolean,
): {
  label: string;
  textClass: string;
  barClass: string;
} {
  if (isGrayed) {
    return {
      label: '이전·회색',
      textClass: 'text-slate-400',
      barClass: 'bg-slate-300',
    };
  }
  if (hours === 0) {
    return {
      label: '미배정',
      textClass: 'text-slate-500',
      barClass: 'bg-slate-300',
    };
  }
  const ratio = hours / (targetHours || STANDARD_ANNUAL_HOURS);
  if (ratio > 1.15) {
    return {
      label: '과부하',
      textClass: 'text-red-600',
      barClass: 'bg-red-500',
    };
  }
  if (ratio > 1.05) {
    return {
      label: '주의',
      textClass: 'text-amber-600',
      barClass: 'bg-amber-500',
    };
  }
  return {
    label: '적정',
    textClass: 'text-emerald-600',
    barClass: 'bg-blue-600',
  };
}

export function OverviewPanel({
  isAdmin,
  members,
  tasks,
  onSelectMember,
  onAddTaskForMember,
  onAddMember,
}: OverviewPanelProps) {
  const memberSummaries = members.map((member) => {
    const memberTasks = tasks.filter((t) => t.memberId === member.id);
    const totalHours = Math.round(
      memberTasks.reduce((sum, t) => sum + t.annualHours, 0) * 10,
    ) / 10;
    const baseHours = member.targetHours || STANDARD_ANNUAL_HOURS;
    const manMonth = calculateManMonth(totalHours, baseHours);
    const utilizationPct = baseHours > 0 ? Math.round((totalHours / baseHours) * 100) : 0;
    const status = getWorkloadStatus(totalHours, baseHours, member.isGrayed);
    return {
      member,
      taskCount: memberTasks.length,
      totalHours,
      baseHours,
      manMonth,
      utilizationPct,
      status,
    };
  });

  const activeMemberIds = new Set(members.filter((m) => !m.isGrayed).map((m) => m.id));
  const activeRosterSummaries = memberSummaries.filter((m) => !m.member.isGrayed);
  const grayedCount = members.length - activeRosterSummaries.length;
  const activeTasks = tasks.filter((t) => activeMemberIds.has(t.memberId));

  const totalAnnualHours = Math.round(
    activeTasks.reduce((sum, t) => sum + t.annualHours, 0) * 10,
  ) / 10;
  const totalManMonth = calculateManMonth(totalAnnualHours, STANDARD_ANNUAL_HOURS);
  const assignedActiveMembers = activeRosterSummaries.filter((m) => m.totalHours > 0);
  const avgActiveHours = assignedActiveMembers.length > 0
    ? Math.round((totalAnnualHours / assignedActiveMembers.length) * 10) / 10
    : 0;
  const avgUtilizationPct = avgActiveHours > 0
    ? Math.round((avgActiveHours / STANDARD_ANNUAL_HOURS) * 100)
    : 0;

  const maxMemberHours = Math.max(
    2400,
    ...memberSummaries.map((m) => m.totalHours),
  );

  // Category aggregation (based on current active team workload)
  const categoryMap = new Map<string, { hours: number; count: number }>();
  for (const task of activeTasks) {
    const prev = categoryMap.get(task.majorCategory) ?? { hours: 0, count: 0 };
    categoryMap.set(task.majorCategory, {
      hours: Math.round((prev.hours + task.annualHours) * 10) / 10,
      count: prev.count + 1,
    });
  }
  const categories = Array.from(categoryMap.entries())
    .map(([name, info]) => ({
      name,
      hours: info.hours,
      count: info.count,
      share: totalAnnualHours > 0 ? Math.round((info.hours / totalAnnualHours) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.hours - a.hours);

  const categoryColors = [
    'bg-blue-600',
    'bg-slate-800',
    'bg-emerald-600',
    'bg-amber-500',
    'bg-slate-400',
    'bg-indigo-500',
  ];

  return (
    <div className="space-y-6">
      {/* 2027 Standard Working Days & Hours Specification Banner */}
      <section
        aria-label="2027년 기준 근무시간 산정 안내"
        className="bg-white border border-slate-200 rounded-xl p-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0 mt-0.5">
              <CalendarDays className="w-4 h-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  {STANDARD_YEAR}년도 기준 근무가능일 및 표준 연간시간 안내
                </h2>
                <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                <span className="text-xs font-semibold text-blue-700 font-mono tabular-nums">
                  {STANDARD_WORKING_DAYS}일 · {STANDARD_ANNUAL_HOURS.toLocaleString('ko-KR')}시간 (1.0 MM)
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                {STANDARD_YEAR}년도 {STANDARD_TOTAL_DAYS}일 중 주말 52주({STANDARD_WEEKEND_DAYS}일), 추가 공휴일({STANDARD_HOLIDAY_DAYS}일), 개인별 연차({STANDARD_LEAVE_DAYS}일)를 제외한{' '}
                <strong className="text-slate-900">근무 가능 일자는 {STANDARD_WORKING_DAYS}일</strong>이며, 1일 {STANDARD_HOURS_PER_DAY}시간으로 계산한{' '}
                <strong className="text-slate-900 font-mono tabular-nums">
                  {STANDARD_ANNUAL_HOURS.toLocaleString('ko-KR')}시간
                </strong>
                을 표준 기준시간으로 적용합니다. (각 근무자의 기존 휴가 및 공휴일 항목은 제외되어 순수 직무시간만 산출됨)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 pl-12 lg:pl-0 shrink-0 border-t pt-3 lg:border-t-0 lg:pt-0 lg:border-l lg:border-slate-100 lg:pl-6 font-mono tabular-nums">
            <div>
              <div className="text-[11px] font-sans text-slate-500">근무 가능 일자</div>
              <div className="text-base font-bold text-slate-900">{STANDARD_WORKING_DAYS}일</div>
            </div>
            <div className="text-slate-300" aria-hidden="true">×</div>
            <div>
              <div className="text-[11px] font-sans text-slate-500">1일 기준</div>
              <div className="text-base font-bold text-slate-900">{STANDARD_HOURS_PER_DAY}시간</div>
            </div>
            <div className="text-slate-300" aria-hidden="true">=</div>
            <div>
              <div className="text-[11px] font-sans text-slate-500">연간 기준시간</div>
              <div className="text-base font-bold text-blue-700">
                {STANDARD_ANNUAL_HOURS.toLocaleString('ko-KR')}h
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4-column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">팀 연간 총 소요시간 (현행)</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {totalAnnualHours.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
            <span className="ml-1 text-sm font-sans font-medium text-slate-500">시간</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {grayedCount > 0 ? '이전·회색 인원 제외 현행 합산' : '휴가·공휴일 제외 전체 직무 합산'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">총 투입 공수 (Man-Month)</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {totalManMonth.toFixed(1)}
            <span className="ml-1 text-sm font-sans font-medium text-slate-500">MM</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            2027년 {STANDARD_WORKING_DAYS}일 · {STANDARD_ANNUAL_HOURS.toLocaleString('ko-KR')}시간 = 1.0 MM
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">현행 담당자 / 세부업무</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {activeRosterSummaries.length}
            <span className="mx-1 text-sm font-sans font-medium text-slate-500">명 ·</span>
            {activeTasks.length}
            <span className="ml-1 text-sm font-sans font-medium text-slate-500">건</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            배정 {assignedActiveMembers.length}명 · 미배정 {activeRosterSummaries.length - assignedActiveMembers.length}명
            {grayedCount > 0 ? ` · 이전 ${grayedCount}명` : ''}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">배정 인원 평균 연간시간</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {avgActiveHours.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
            <span className="ml-1 text-sm font-sans font-medium text-slate-500">시간</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            기준 {STANDARD_ANNUAL_HOURS.toLocaleString('ko-KR')}h 대비{' '}
            <strong className="font-mono text-slate-700 tabular-nums">{avgUtilizationPct}%</strong> 수준
          </p>
        </div>
      </div>

      {/* 2-Column Analytical Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Member Workload Comparison */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">담당자별 연간 업무시간 현황</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                담당자를 클릭하면 해당 인원의 세부업무 내역으로 이동합니다
              </p>
            </div>
            <span className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap shrink-0">
              기준선 {STANDARD_ANNUAL_HOURS.toLocaleString('ko-KR')}h (229일 · 1.0 MM)
            </span>
          </div>

          {memberSummaries.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm text-slate-500">등록된 담당자가 없습니다.</p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={onAddMember}
                  className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>첫 담당자 추가</span>
                </button>
              )}
            </div>
          ) : (
            <div className="mt-5 space-y-2.5 flex-1">
              {memberSummaries.map(({ member, taskCount, totalHours, baseHours, manMonth, utilizationPct, status }) => {
                const widthPct = Math.min(100, (totalHours / maxMemberHours) * 100);
                const targetPct = Math.min(100, (baseHours / maxMemberHours) * 100);
                const grayed = Boolean(member.isGrayed);
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => onSelectMember(member.id)}
                    className={`w-full text-left group rounded-lg p-2.5 -mx-2.5 transition-colors cursor-pointer ${
                      grayed
                        ? 'bg-slate-100/75 hover:bg-slate-100 text-slate-400'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 mb-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`text-sm font-semibold transition-colors whitespace-nowrap ${
                            grayed
                              ? 'text-slate-400 group-hover:text-slate-600'
                              : 'text-slate-900 group-hover:text-blue-700'
                          }`}
                        >
                          {member.name}
                        </span>
                        <span className="text-xs text-slate-300" aria-hidden="true">·</span>
                        <span className={`text-xs truncate ${grayed ? 'text-slate-400' : 'text-slate-500'}`}>
                          {member.role}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums text-xs">
                        <span className={grayed ? 'text-slate-400' : 'text-slate-500'}>{taskCount}건</span>
                        <span className={`font-sans font-semibold ${status.textClass}`}>
                          {status.label} ({utilizationPct}%)
                        </span>
                        <span className={`font-bold w-20 text-right ${grayed ? 'text-slate-400' : 'text-slate-900'}`}>
                          {totalHours.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}h
                        </span>
                        <span className={`w-14 text-right ${grayed ? 'text-slate-400' : 'text-slate-500'}`}>
                          {manMonth.toFixed(1)} MM
                        </span>
                      </div>
                    </div>
                    <div className={`relative h-2.5 rounded-full overflow-hidden ${grayed ? 'bg-slate-200/70' : 'bg-slate-100'}`}>
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${status.barClass}`}
                        style={{ width: `${widthPct}%` }}
                      />
                      <div
                        className={`absolute top-0 bottom-0 w-px ${grayed ? 'bg-slate-400/70' : 'bg-slate-500/90'}`}
                        style={{ left: `${targetPct}%` }}
                        title={`2027년 기준시간 ${baseHours.toLocaleString('ko-KR')}h`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Category Breakdown */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="pb-4 border-b border-slate-100">
            <h2 className="text-base font-bold text-slate-900">대분류별 업무 비중</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              현행 인원 기준 대분류별 연간 시간 및 비중
            </p>
          </div>

          {categories.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              등록된 세부업무가 없습니다.
            </div>
          ) : (
            <div className="mt-5 flex-1 flex flex-col justify-between gap-5">
              {/* Segmented distribution bar */}
              <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden flex">
                {categories.map((cat, idx) => (
                  <div
                    key={cat.name}
                    className={`${categoryColors[idx % categoryColors.length]} h-full transition-all duration-300`}
                    style={{ width: `${cat.share}%` }}
                    title={`${cat.name}: ${cat.hours.toLocaleString('ko-KR')}h (${cat.share}%)`}
                  />
                ))}
              </div>

              <div className="divide-y divide-slate-100">
                {categories.map((cat, idx) => (
                  <div key={cat.name} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-2.5 h-2.5 rounded-sm shrink-0 ${categoryColors[idx % categoryColors.length]}`}
                      />
                      <span className="text-sm font-medium text-slate-800 truncate">
                        {cat.name}
                      </span>
                      <span className="text-xs text-slate-400 shrink-0 tabular-nums">
                        {cat.count}건
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono tabular-nums text-xs shrink-0">
                      <span className="text-slate-500">{cat.share.toFixed(1)}%</span>
                      <span className="font-semibold text-slate-900 w-20 text-right">
                        {cat.hours.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}h
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Member Quick Access Directory */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">담당자별 업무 현황</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              각 담당자의 업무 내역을 바로 확인할 수 있습니다 (기준 {STANDARD_ANNUAL_HOURS.toLocaleString('ko-KR')}h)
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={onAddMember}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>담당자 추가</span>
            </button>
          )}
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {memberSummaries.map(({ member, taskCount, totalHours, manMonth, utilizationPct, status }) => {
            const grayed = Boolean(member.isGrayed);
            return (
              <div
                key={member.id}
                className={`border rounded-xl p-4 flex flex-col justify-between gap-4 transition-colors ${
                  grayed
                    ? 'bg-slate-100/80 border-slate-200 text-slate-400'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className={`text-base font-bold ${grayed ? 'text-slate-500' : 'text-slate-900'}`}>
                        {member.name}
                      </h3>
                      <p className={`text-xs mt-0.5 ${grayed ? 'text-slate-400' : 'text-slate-500'}`}>
                        {member.role}
                      </p>
                    </div>
                    <span className={`text-xs font-semibold ${status.textClass} whitespace-nowrap font-mono tabular-nums`}>
                      {status.label} · {utilizationPct}%
                    </span>
                  </div>
                  <div
                    className={`mt-4 pt-3 border-t flex items-center justify-between text-xs ${
                      grayed ? 'border-slate-200/80' : 'border-slate-100'
                    }`}
                  >
                    <span className={grayed ? 'text-slate-400' : 'text-slate-500'}>
                      세부업무{' '}
                      <strong className={`font-mono tabular-nums ${grayed ? 'text-slate-500' : 'text-slate-900'}`}>
                        {taskCount}
                      </strong>
                      건
                    </span>
                    <span className={`font-mono font-semibold tabular-nums ${grayed ? 'text-slate-500' : 'text-slate-900'}`}>
                      {totalHours.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}h · {manMonth.toFixed(1)} MM
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectMember(member.id)}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      grayed
                        ? 'text-slate-500 bg-slate-200/70 hover:bg-slate-200'
                        : 'text-slate-700 bg-slate-50 hover:bg-slate-100'
                    }`}
                  >
                    <span>업무 내역 보기</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  {isAdmin && !grayed && (
                    <button
                      type="button"
                      onClick={() => onAddTaskForMember(member.id, taskCount === 0 ? 'reference' : 'manual')}
                      className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{taskCount === 0 ? '참조/직접 추가' : '업무 추가'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
