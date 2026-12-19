import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { FinanceState } from '../types/finance';
import { convertCurrency, formatMoney } from './currency';
import { computeFinancialSnapshot } from './financeEngine';
import { formatMonthLabel, getTodayDateString } from './loanMath';

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportTransactionsToCsv(
  state: FinanceState,
  dateFrom?: string,
  dateTo?: string,
  budgetMonthKey?: string
): void {
  const snap = computeFinancialSnapshot(state);
  const rows = snap.unifiedTransactions.filter((t) => {
    if (budgetMonthKey) return t.monthKey === budgetMonthKey;
    if (dateFrom && t.date < dateFrom) return false;
    if (dateTo && t.date > dateTo) return false;
    return true;
  });

  const headers = [
    'Date',
    'Month',
    'Type',
    'Title',
    'Category',
    'Original Amount',
    'Currency',
    `Converted (${state.dashboardCurrency})`,
    'Account / Card',
    'Notes',
  ];

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) =>
      [
        r.date,
        r.monthKey,
        r.txType,
        r.title,
        r.category,
        r.amount.toFixed(2),
        r.currency,
        r.convertedAmount.toFixed(2),
        r.accountLabel || '',
        r.notes || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    ),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `MY_FINANCE_Report_${state.selectedMonth}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportToExcel(state: FinanceState): void {
  const wb = XLSX.utils.book_new();
  const dashCurr = state.dashboardCurrency;
  const snap = computeFinancialSnapshot(state);

  const summaryRows = [
    { Metric: 'Dashboard Currency', Value: dashCurr },
    { Metric: 'Selected Month', Value: formatMonthLabel(state.selectedMonth) },
    { Metric: 'Total Month Income', Value: snap.totalMonthIncome },
    { Metric: 'Total Month Expenses (incl. CC purchases & EMIs)', Value: snap.totalMonthExpenses },
    { Metric: 'Total Savings Balance', Value: snap.totalSavingsBalance },
    { Metric: 'Available Bank & Cash Balance', Value: snap.availableBalance },
    { Metric: 'Total Loan Outstanding', Value: snap.totalLoanOutstanding },
    { Metric: 'Credit Card Outstanding', Value: snap.totalCreditCardOutstanding },
    { Metric: 'Total Investments Value', Value: snap.totalInvestmentsValue },
    { Metric: 'Total Assets', Value: snap.totalAssets },
    { Metric: 'Total Liabilities', Value: snap.totalLiabilities },
    { Metric: 'Net Worth', Value: snap.netWorth },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Summary');

  const txRows = snap.unifiedTransactions.map((t) => ({
    Date: t.date,
    Type: t.txType,
    Title: t.title,
    Category: t.category,
    Amount: t.amount,
    Currency: t.currency,
    [`In ${dashCurr}`]: t.convertedAmount,
    Account: t.accountLabel || '',
    Notes: t.notes || '',
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(txRows.length ? txRows : [{ Info: 'No transactions' }]),
    'Transactions'
  );

  const accountRows = snap.computedAccounts.map((a) => ({
    Bank: a.bankName,
    Nickname: a.nickname,
    Type: a.accountType,
    Currency: a.currency,
    OpeningBalance: a.openingBalance,
    CurrentBalance: a.currentBalance,
    [`In ${dashCurr}`]: a.convertedBalance,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(accountRows.length ? accountRows : [{ Info: 'No accounts' }]),
    'Bank Accounts'
  );

  const loanRows = snap.computedLoans.map((l) => ({
    Loan: l.name,
    Lender: l.lender,
    Type: l.loanType || 'Personal Loan',
    Currency: l.currency,
    OriginalPrincipal: l.originalAmount,
    RatePct: l.interestRate,
    MonthlyEMI: l.monthlyEmi,
    EMIsPaid: l.emisPaid,
    EMIsRemaining: l.emisRemaining,
    TotalPaid: l.totalPaid,
    OutstandingBalance: l.outstandingBalance,
    [`Outstanding (${dashCurr})`]: Number(
      convertCurrency(l.outstandingBalance, l.currency, dashCurr, state.currencies).toFixed(2)
    ),
    Status: l.status,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(loanRows.length ? loanRows : [{ Info: 'No loans' }]),
    'Loans'
  );

  const cardRows = snap.computedCards.map((c) => ({
    Card: c.cardName,
    Bank: c.bankName,
    Currency: c.currency,
    Limit: c.creditLimit,
    Outstanding: c.outstandingBalance,
    AvailableCredit: c.availableCredit,
    DueDay: c.paymentDueDay,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(cardRows.length ? cardRows : [{ Info: 'No credit cards' }]),
    'Credit Cards'
  );

  const invRows = state.investments.map((i) => ({
    Name: i.name,
    Category: i.category,
    PurchaseDate: i.purchaseDate,
    Currency: i.currency,
    Units: i.units,
    Invested: i.purchaseAmount,
    CurrentValue: i.currentValuation,
    ProfitLoss: Number((i.currentValuation - i.purchaseAmount).toFixed(2)),
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(invRows.length ? invRows : [{ Info: 'No investments' }]),
    'Investments'
  );

  XLSX.writeFile(wb, `MY_FINANCE_${state.selectedMonth}.xlsx`);
}

export function exportToPdf(state: FinanceState): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const dashCurr = state.dashboardCurrency;
  const snap = computeFinancialSnapshot(state);

  doc.setFillColor(11, 31, 58);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 78, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('MY FINANCE — Financial Statement', 40, 36);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Period: ${formatMonthLabel(state.selectedMonth)}  |  Display Currency: ${dashCurr}  |  Generated: ${getTodayDateString()}`,
    40,
    56
  );

  doc.setTextColor(11, 31, 58);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('1. Financial Summary & Net Worth', 40, 106);

  autoTable(doc, {
    startY: 116,
    head: [['Metric', `Amount (${dashCurr})`]],
    body: [
      ['Monthly Income', formatMoney(snap.totalMonthIncome, dashCurr, state.currencies)],
      ['Monthly Expenses (incl. CC purchases & EMIs)', formatMoney(snap.totalMonthExpenses, dashCurr, state.currencies)],
      ['Available Bank & Cash Balance', formatMoney(snap.availableBalance, dashCurr, state.currencies)],
      ['Total Savings Balance', formatMoney(snap.totalSavingsBalance, dashCurr, state.currencies)],
      ['Total Investments Value', formatMoney(snap.totalInvestmentsValue, dashCurr, state.currencies)],
      ['Total Loan Outstanding', formatMoney(snap.totalLoanOutstanding, dashCurr, state.currencies)],
      ['Credit Card Outstanding', formatMoney(snap.totalCreditCardOutstanding, dashCurr, state.currencies)],
      ['Total Assets', formatMoney(snap.totalAssets, dashCurr, state.currencies)],
      ['Total Liabilities', formatMoney(snap.totalLiabilities, dashCurr, state.currencies)],
      ['Net Worth', formatMoney(snap.netWorth, dashCurr, state.currencies)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [11, 31, 58], textColor: 255 },
    styles: { fontSize: 9.5, cellPadding: 6 },
    columnStyles: { 1: { halign: 'right' } },
  });

  const afterSummaryY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 320;
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('2. Loans & Credit Cards', 40, afterSummaryY + 26);

  autoTable(doc, {
    startY: afterSummaryY + 36,
    head: [['Account / Loan', 'Institution', 'Original / Limit', 'Outstanding', 'Status']],
    body: [
      ...snap.computedLoans.map((l) => [
        l.name,
        l.lender,
        formatMoney(l.originalAmount, l.currency, state.currencies, { hideDecimalsIfWhole: true }),
        formatMoney(l.outstandingBalance, l.currency, state.currencies),
        `${l.emisRemaining} EMIs left`,
      ]),
      ...snap.computedCards.map((c) => [
        `${c.cardName} (Card)`,
        c.bankName,
        formatMoney(c.creditLimit, c.currency, state.currencies, { hideDecimalsIfWhole: true }),
        formatMoney(c.outstandingBalance, c.currency, state.currencies),
        `Due day ${c.paymentDueDay}`,
      ]),
    ],
    theme: 'striped',
    headStyles: { fillColor: [5, 150, 105], textColor: 255 },
    styles: { fontSize: 8.5, cellPadding: 5 },
  });

  const afterLoansY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 500;
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(`3. Expense Categories (${formatMonthLabel(state.selectedMonth)})`, 40, afterLoansY + 26);

  autoTable(doc, {
    startY: afterLoansY + 36,
    head: [['Category', `Spent (${dashCurr})`, 'Share']],
    body: snap.expenseCategoryBreakdown.length
      ? snap.expenseCategoryBreakdown.map((c) => [
          c.category,
          formatMoney(c.amount, dashCurr, state.currencies),
          `${c.pct.toFixed(1)}%`,
        ])
      : [['No expenses recorded for this month', '-', '-']],
    theme: 'striped',
    headStyles: { fillColor: [11, 31, 58], textColor: 255 },
    styles: { fontSize: 8.5, cellPadding: 5 },
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' } },
  });

  doc.save(`MY_FINANCE_${state.selectedMonth}.pdf`);
}

export function downloadJsonBackup(state: FinanceState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `MY_FINANCE_Backup_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
