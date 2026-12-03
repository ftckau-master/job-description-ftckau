import React, { useRef, useState } from 'react';
import { Delete, Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import type { AuthStatusResponse } from '../api/client.ts';

interface PinLockScreenProps {
  authStatus: AuthStatusResponse | null;
  onSubmitPin: (pin: string) => Promise<void>;
  error: string | null;
  isSubmitting: boolean;
}

export function PinLockScreen({
  authStatus,
  onSubmitPin,
  error,
  isSubmitting,
}: PinLockScreenProps) {
  const [pin, setPin] = useState('');
  const [showDigits, setShowDigits] = useState(true);
  const lastSubmittedRef = useRef<string>('');

  const expectedLength = authStatus?.pinLength ?? 4;
  const isNumericPin = authStatus?.isNumericPin ?? true;

  const normalizeInput = (raw: string): string => {
    if (!isNumericPin) return raw;
    // Allow 'o'/'O' or 'ㅇ' to act as '0' for effortless 0000 entry
    return raw.replace(/[oOㅇ]/g, '0');
  };

  const applyPinAndMaybeSubmit = (nextRaw: string) => {
    const normalized = normalizeInput(nextRaw).slice(0, 12);
    setPin(normalized);

    if (normalized.length < expectedLength) {
      lastSubmittedRef.current = '';
      return;
    }

    if (
      normalized.length === expectedLength &&
      !isSubmitting &&
      lastSubmittedRef.current !== normalized
    ) {
      lastSubmittedRef.current = normalized;
      void onSubmitPin(normalized);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = normalizeInput(pin).trim();
    if (!trimmed || isSubmitting) return;
    lastSubmittedRef.current = trimmed;
    await onSubmitPin(trimmed);
  };

  const handleDigitClick = (digit: string) => {
    if (pin.length >= 12 || isSubmitting) return;
    applyPinAndMaybeSubmit(pin + digit);
  };

  const handleBackspace = () => {
    lastSubmittedRef.current = '';
    setPin((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    lastSubmittedRef.current = '';
    setPin('');
  };

  const handleFillDefault = () => {
    const targetPin = authStatus?.hintPin ?? '0000';
    applyPinAndMaybeSubmit(targetPin);
  };

  const effectiveHintPin =
    authStatus === null ? '0000' : authStatus.hintPin;
  const effectiveIsDefault =
    authStatus === null ? true : authStatus.isDefaultPin;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
        <div className="flex items-start justify-between gap-4 pb-6 border-b border-slate-100">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {authStatus?.organization || '비행교육원 · 본원 교육품질관리팀'}
            </p>
            <h1 className="mt-1 text-xl font-bold text-slate-900 tracking-tight">
              업무관리 대시보드 잠금
            </h1>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
        </div>

        {/* Password visibility & initial 0000 guidance */}
        <div className="mt-5 rounded-xl bg-blue-50/70 border border-blue-200/80 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <KeyRound className="w-4 h-4 text-blue-700 mt-0.5 shrink-0" />
              <div className="text-sm">
                <p className="font-semibold text-slate-900">
                  {effectiveIsDefault
                    ? '초기 비밀번호 안내'
                    : effectiveHintPin
                      ? '설정된 비밀번호 안내'
                      : '비밀번호 안내'}
                </p>
                {effectiveHintPin ? (
                  <p className="mt-0.5 text-slate-700">
                    {effectiveIsDefault ? '초기 비밀번호는 ' : '현재 비밀번호는 '}
                    <span className="font-mono font-bold text-blue-800 tracking-wider tabular-nums">
                      {effectiveHintPin}
                    </span>{' '}
                    이며, <strong>0</strong>(또는 o)을 4번 입력하면 바로 입장됩니다.
                  </p>
                ) : (
                  <p className="mt-0.5 text-slate-600">
                    비밀번호 안내 표시가 꺼져 있습니다. 최초 기본값은{' '}
                    <span className="font-mono font-semibold text-slate-900">0000</span>
                    이었습니다.
                  </p>
                )}
              </div>
            </div>
            {effectiveHintPin && (
              <button
                type="button"
                onClick={handleFillDefault}
                className="px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-white border border-blue-200 rounded-lg hover:bg-blue-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {effectiveHintPin} 바로입장
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleFormSubmit} className="mt-6 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="pin-input" className="text-sm font-medium text-slate-700">
                비밀번호 입력 ({expectedLength}자리 입력 시 자동 입장)
              </label>
              <button
                type="button"
                onClick={() => setShowDigits((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
              >
                {showDigits ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>번호 숨기기</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    <span>번호 보이기</span>
                  </>
                )}
              </button>
            </div>
            <input
              id="pin-input"
              type={showDigits ? 'text' : 'password'}
              inputMode="numeric"
              autoFocus
              value={pin}
              onChange={(e) => applyPinAndMaybeSubmit(e.target.value)}
              placeholder="0을 4번 입력 (초기값: 0000)"
              className="w-full px-4 py-3 text-center text-xl font-mono font-semibold tracking-[0.35em] text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white transition-colors tabular-nums"
            />
          </div>

          {error && (
            <p className="text-sm font-medium text-red-600 text-center" role="alert">
              {error}
            </p>
          )}

          {/* Numeric Keypad */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => handleDigitClick(digit)}
                className="h-11 rounded-xl border border-slate-200 bg-white text-base font-mono font-semibold text-slate-800 hover:bg-slate-50 active:bg-slate-100 transition-colors tabular-nums cursor-pointer"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              onClick={handleClear}
              className="h-11 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              전체 지움
            </button>
            <button
              type="button"
              onClick={() => handleDigitClick('0')}
              className="h-11 rounded-xl border border-slate-200 bg-white text-base font-mono font-semibold text-slate-800 hover:bg-slate-50 active:bg-slate-100 transition-colors tabular-nums cursor-pointer"
            >
              0
            </button>
            <button
              type="button"
              onClick={handleBackspace}
              aria-label="한 글자 지우기"
              className="h-11 rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 transition-colors flex items-center justify-center cursor-pointer"
            >
              <Delete className="w-4 h-4" />
            </button>
          </div>

          <button
            type="submit"
            disabled={!pin.trim() || isSubmitting}
            className="w-full h-11 mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{isSubmitting ? '확인 중...' : '대시보드 열기'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
