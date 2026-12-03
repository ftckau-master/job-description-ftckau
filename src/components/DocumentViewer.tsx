import React, { useState } from 'react';
import { Download, ExternalLink, FileSpreadsheet, RotateCcw } from 'lucide-react';
import type { TaskItem, TeamMember } from '../types/dashboard.ts';

interface DocumentViewerProps {
  isAdmin: boolean;
  members: TeamMember[];
  tasks: TaskItem[];
  onResetToBaseline: () => Promise<void>;
}

const PDF_ASSET_PATH = '/assets/aistudio/_______________________5740e377.pdf';

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function DocumentViewer({
  isAdmin,
  members,
  tasks,
  onResetToBaseline,
}: DocumentViewerProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  const handleDownloadCsv = () => {
    const memberMap = new Map(members.map((m) => [m.id, m.name]));
    const headers = [
      '담당자',
      '대분류',
      '소분류',
      '세부업무',
      '산출근거',
      '발생주기',
      '발생횟수',
      '1회당 소요시간',
      '연간 소요시간',
      '비고',
    ];
    const rows = tasks.map((task) => [
      memberMap.get(task.memberId) ?? '미지정',
      task.majorCategory,
      task.minorCategory,
      task.detailTask,
      task.basis,
      task.cycle,
      task.frequency,
      task.hoursPerUnit.toFixed(1),
      task.annualHours.toFixed(1),
      task.note ?? '',
    ]);

    const csvContent =
      '\uFEFF' +
      [headers, ...rows]
        .map((row) => row.map((cell) => escapeCsvCell(cell)).join(','))
        .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = '비행교육원_교육품질관리팀_업무현황.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleReset = async () => {
    setIsResetting(true);
    try {
      await onResetToBaseline();
      setConfirmReset(false);
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">원본 직무분석서 및 데이터 도구</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            업로드된 PDF 원본(5페이지)을 확인하거나 현재 편집된 업무 데이터를 CSV로 내보낼 수 있습니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>CSV 내보내기</span>
          </button>

          <a
            href={PDF_ASSET_PATH}
            download="비행교육원_직무분석서.pdf"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-slate-600" />
            <span>원본 PDF 저장</span>
          </a>

          {isAdmin && (
            confirmReset ? (
              <div className="inline-flex items-center gap-1.5 pl-2 border-l border-slate-200">
                <span className="text-xs font-medium text-red-600">초기 PDF 상태로 되돌릴까요?</span>
                <button
                  type="button"
                  disabled={isResetting}
                  onClick={handleReset}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors cursor-pointer"
                >
                  {isResetting ? '초기화 중...' : '확인'}
                </button>
                <button
                  type="button"
                  disabled={isResetting}
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  취소
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>원본 데이터 복원</span>
              </button>
            )
          )}
        </div>
      </div>

      {/* Embedded PDF Document */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-700">
            비행교육원 직무분석서 (소속 : 본원_교육품질관리팀 · 5페이지)
          </span>
          <a
            href={PDF_ASSET_PATH}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
          >
            <span>새 탭에서 보기</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
        <iframe
          src={PDF_ASSET_PATH}
          title="비행교육원 직무분석서 원본 PDF"
          className="w-full h-[680px] bg-slate-100"
        />
      </div>
    </div>
  );
}
