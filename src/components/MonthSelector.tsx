import React, { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { CurrencyCode, CurrencyInfo } from '../types/finance';
import { addMonthsToMonthKey, formatMonthLabel } from '../utils/loanMath';

interface MonthSelectorProps {
  selectedMonth: string;
  onChangeMonth: (monthKey: string) => void;
  dashboardCurrency: CurrencyCode;
  currencies: CurrencyInfo[];
  onChangeCurrency: (code: CurrencyCode) => void;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const MonthSelector: React.FC<MonthSelectorProps> = ({
  selectedMonth,
  onChangeMonth,
  dashboardCurrency,
  currencies,
  onChangeCurrency,
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const selectedYear = parseInt(selectedMonth.slice(0, 4), 10) || 2026;
  const selectedMonthIndex = (parseInt(selectedMonth.slice(5, 7), 10) || 12) - 1;
  const [viewYear, setViewYear] = useState(selectedYear);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setViewYear(selectedYear);
  }, [selectedYear]);

  useEffect(() => {
    if (!pickerOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPickerOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [pickerOpen]);

  const selectMonthYear = (year: number, monthIdx: number) => {
    const key = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
    onChangeMonth(key);
    setPickerOpen(false);
  };

  return (
    <div className="flex items-center gap-2 max-w-full">
      {/* Month & Year Stepper Pill */}
      <div
        className="relative flex items-center justify-between flex-1 min-w-0 bg-white border border-slate-200/90 rounded-2xl p-1 shadow-[0_1px_2px_rgba(11,31,58,0.04)]"
        ref={containerRef}
      >
        <button
          type="button"
          onClick={() => onChangeMonth(addMonthsToMonthKey(selectedMonth, -1))}
          className="h-10 w-10 flex items-center justify-center rounded-xl text-[#0B1F3A] hover:bg-slate-100 active:scale-95 transition-all shrink-0"
          aria-label="Previous month"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setPickerOpen((o) => !o)}
          aria-expanded={pickerOpen}
          aria-label="Choose month and year"
          className="h-10 flex-1 flex items-center justify-center gap-2 px-2 rounded-xl hover:bg-slate-50 active:bg-slate-100 transition-colors cursor-pointer min-w-0"
        >
          <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="text-sm sm:text-[15px] font-extrabold text-[#0B1F3A] tracking-tight whitespace-nowrap truncate">
            {formatMonthLabel(selectedMonth)}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
              pickerOpen ? 'rotate-180 text-emerald-600' : ''
            }`}
          />
        </button>

        <button
          type="button"
          onClick={() => onChangeMonth(addMonthsToMonthKey(selectedMonth, 1))}
          className="h-10 w-10 flex items-center justify-center rounded-xl text-[#0B1F3A] hover:bg-slate-100 active:scale-95 transition-all shrink-0"
          aria-label="Next month"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        {pickerOpen && (
          <div className="absolute left-0 top-full mt-2 z-40 w-72 bg-white border border-slate-200 rounded-2xl shadow-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <button
                type="button"
                onClick={() => setViewYear((y) => y - 1)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-slate-100 text-[#0B1F3A]"
                aria-label="Previous year"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-display text-sm font-bold text-[#0B1F3A] font-num">
                {viewYear}
              </span>
              <button
                type="button"
                onClick={() => setViewYear((y) => y + 1)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-slate-100 text-[#0B1F3A]"
                aria-label="Next year"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {SHORT_MONTHS.map((label, idx) => {
                const isSelected = viewYear === selectedYear && idx === selectedMonthIndex;
                const now = new Date();
                const isCurrentMonth = viewYear === now.getFullYear() && idx === now.getMonth();
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => selectMonthYear(viewYear, idx)}
                    className={`min-h-[44px] rounded-xl flex flex-col items-center justify-center leading-tight transition-colors ${
                      isSelected
                        ? 'bg-emerald-600 text-white'
                        : isCurrentMonth
                          ? 'bg-emerald-50 text-[#0B1F3A] ring-1 ring-emerald-300 hover:bg-emerald-100/70'
                          : 'text-[#0B1F3A] hover:bg-slate-100'
                    }`}
                  >
                    <span className="text-xs font-bold">{label}</span>
                    <span
                      className={`text-[10px] font-num ${
                        isSelected ? 'text-emerald-100' : 'text-slate-400'
                      }`}
                    >
                      {viewYear}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Crisp Currency Selector Pill */}
      <div className="relative shrink-0">
        <select
          value={dashboardCurrency}
          onChange={(e) => onChangeCurrency(e.target.value)}
          aria-label="Main display currency"
          className="h-12 appearance-none pl-3.5 pr-8 rounded-2xl bg-[#0B1F3A] hover:bg-slate-800 text-white text-xs sm:text-sm font-extrabold tracking-wide shadow-[0_1px_2px_rgba(11,31,58,0.12)] focus:outline-none focus:ring-2 focus:ring-emerald-500/40 cursor-pointer transition-colors"
        >
          {currencies.map((c) => (
            <option key={c.code} value={c.code} className="bg-white text-[#0B1F3A]">
              {c.code}
            </option>
          ))}
        </select>
        <ChevronDown className="w-3.5 h-3.5 text-emerald-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
      </div>
    </div>
  );
};
