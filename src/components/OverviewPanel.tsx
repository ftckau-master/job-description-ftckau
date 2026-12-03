import React from 'react';
import { ArrowRight, Plus, UserPlus } from 'lucide-react';
import type { TaskItem, TeamMember } from '../types/dashboard.ts';
import { calculateManMonth } from '../types/dashboard.ts';

interface OverviewPanelProps {
  members: TeamMember[];
  tasks: TaskItem[];
  onSelectMember: (memberId: string) => void;
  onAddTaskForMember: (memberId: string) => void;
  onAddMember: () => void;
}

function getWorkloadStatus(hours: number, targetHours: number): {
  label: string;
  textClass: string;
  barClass: string;
} {
  if (hours === 0) {
    return {
      label: '미배정',
      textClass: 'text-slate-500',
      barClass: 'bg-slate-300',
    };
  }
  const ratio = hours / (targetHours || 2080);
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
    const manMonth = calculateManMonth(totalHours, member.targetHours);
    const status = getWorkloadStatus(totalHours, member.targetHours);
    return {
      member,
      taskCount: memberTasks.length,
      totalHours,
      manMonth,
      status,
    };
  });

  const totalAnnualHours = Math.round(
    tasks.reduce((sum, t) => sum + t.annualHours, 0) * 10,
  ) / 10;
  const totalManMonth = calculateManMonth(totalAnnualHours, 2080);
  const activeMembers = memberSummaries.filter((m) => m.totalHours > 0);
  const avgActiveHours = activeMembers.length > 0
    ? Math.round((totalAnnualHours / activeMembers.length) * 10) / 10
    : 0;

  const maxMemberHours = Math.max(
    2600,
    ...memberSummaries.map((m) => m.totalHours),
  );

  // Category aggregation
  const categoryMap = new Map<string, { hours: number; count: number }>();
  for (const task of tasks) {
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
      {/* 4-column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">팀 연간 총 소요시간</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {totalAnnualHours.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
            <span className="ml-1 text-sm font-sans font-medium text-slate-500">시간</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">전체 등록 세부업무 합산</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">총 투입 공수 (Man-Month)</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {totalManMonth.toFixed(1)}
            <span className="ml-1 text-sm font-sans font-medium text-slate-500">MM</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">기준 근로 2,080시간 = 1.0 MM</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">등록 담당자 / 세부업무</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {members.length}
            <span className="mx-1 text-sm font-sans font-medium text-slate-500">명 ·</span>
            {tasks.length}
            <span className="ml-1 text-sm font-sans font-medium text-slate-500">건</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            배정 완료 {activeMembers.length}명 · 미배정 {members.length - activeMembers.length}명
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">배정 인원 평균 연간시간</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {avgActiveHours.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
            <span className="ml-1 text-sm font-sans font-medium text-slate-500">시간</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            기준 대비 {avgActiveHours > 0 ? `${Math.round((avgActiveHours / 2080) * 100)}%` : '0%'} 수준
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
              기준선 2,080h (1.0 MM)
            </span>
          </div>

          {memberSummaries.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm text-slate-500">등록된 담당자가 없습니다.</p>
              <button
                type="button"
                onClick={onAddMember}
                className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>첫 담당자 추가</span>
              </button>
            </div>
          ) : (
            <div className="mt-5 space-y-4 flex-1">
              {memberSummaries.map(({ member, taskCount, totalHours, manMonth, status }) => {
                const widthPct = Math.min(100, (totalHours / maxMemberHours) * 100);
                const targetPct = Math.min(100, ((member.targetHours || 2080) / maxMemberHours) * 100);
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => onSelectMember(member.id)}
                    className="w-full text-left group rounded-lg p-2.5 -mx-2.5 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-4 mb-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-semibold text-slate-900 group-hover:text-blue-700 transition-colors whitespace-nowrap">
                          {member.name}
                        </span>
                        <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                        <span className="text-xs text-slate-500 truncate">{member.role}</span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums text-xs">
                        <span className="text-slate-500">{taskCount}건</span>
                        <span className={`font-sans font-semibold ${status.textClass}`}>
                          {status.label}
                        </span>
                        <span className="font-bold text-slate-900 w-20 text-right">
                          {totalHours.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}h
                        </span>
                        <span className="text-slate-500 w-14 text-right">
                          {manMonth.toFixed(1)} MM
                        </span>
                      </div>
                    </div>
                    <div className="relative h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${status.barClass}`}
                        style={{ width: `${widthPct}%` }}
                      />
                      <div
                        className="absolute top-0 bottom-0 w-px bg-slate-400/80"
                        style={{ left: `${targetPct}%` }}
                        title={`기준 시간 ${member.targetHours}h`}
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
              직무분석서 기준 대분류별 연간 시간 및 비중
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
            <h2 className="text-base font-bold text-slate-900">담당자별 빠른 관리</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              각 담당자의 업무 내역을 바로 확인하거나 새로운 세부업무를 추가할 수 있습니다
            </p>
          </div>
          <button
            type="button"
            onClick={onAddMember}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>담당자 추가</span>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {memberSummaries.map(({ member, taskCount, totalHours, manMonth, status }) => (
            <div
              key={member.id}
              className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{member.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{member.role}</p>
                  </div>
                  <span className={`text-xs font-semibold ${status.textClass} whitespace-nowrap`}>
                    {status.label}
                  </span>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-500">
                    세부업무 <strong className="font-mono text-slate-900 tabular-nums">{taskCount}</strong>건
                  </span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {totalHours.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}h · {manMonth.toFixed(1)} MM
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSelectMember(member.id)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>업무 내역 보기</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onAddTaskForMember(member.id)}
                  className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>업무 추가</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
