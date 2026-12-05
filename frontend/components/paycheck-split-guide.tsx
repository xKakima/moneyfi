"use client";

import { ArrowDownToLine, CreditCard, Leaf, Moon, PiggyBank, RotateCcw, Sparkles, Sun, TrendingUp, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState, type ChangeEvent } from "react";
import { AmountInput } from "@/components/amount-input";
import { useTheme } from "@/components/theme-provider";
import { currencyOptions, formatCurrency } from "@/lib/currency";

type SplitId = "essentials" | "fun" | "debt" | "save" | "invest";

const defaultSplit: Record<SplitId, number> = {
  essentials: 55,
  fun: 5,
  debt: 10,
  save: 15,
  invest: 15,
};

const categories: {
  id: SplitId;
  label: string;
  description: string;
  icon: LucideIcon;
  tone: string;
}[] = [
  { id: "essentials", label: "Essentials", description: "Housing, bills, food, and transport", icon: Wallet, tone: "bg-accent-soft text-accent" },
  { id: "fun", label: "Fun", description: "Enjoyment and personal spending", icon: Sparkles, tone: "bg-secondary-soft text-secondary" },
  { id: "debt", label: "Debt repayment", description: "Extra payments toward what you owe", icon: CreditCard, tone: "bg-raised text-ink" },
  { id: "save", label: "Save", description: "Emergency fund and savings goals", icon: PiggyBank, tone: "bg-accent-soft text-accent" },
  { id: "invest", label: "Invest", description: "Long-term investments", icon: TrendingUp, tone: "bg-secondary-soft text-secondary" },
];

function getAllocationAmounts(amount: number, currency: string, percentages: Record<SplitId, number>) {
  const fractionDigits = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  const factor = 10 ** fractionDigits;
  const totalMinorUnits = Math.round(amount * factor);
  const totalPercentage = Object.values(percentages).reduce((sum, percentage) => sum + percentage, 0);
  const allocations = categories.map((category, index) => {
    const exactMinorUnits = totalMinorUnits * percentages[category.id] / 100;
    return { id: category.id, index, minorUnits: Math.floor(exactMinorUnits), remainder: exactMinorUnits % 1 };
  });
  const remainingMinorUnits = Math.round(totalMinorUnits * totalPercentage / 100) - allocations.reduce((sum, allocation) => sum + allocation.minorUnits, 0);
  const byLargestRemainder = [...allocations].sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (let index = 0; index < remainingMinorUnits; index += 1) {
    byLargestRemainder[index % byLargestRemainder.length].minorUnits += 1;
  }

  return Object.fromEntries(allocations.map((allocation) => [allocation.id, allocation.minorUnits / factor])) as Record<SplitId, number>;
}

function GuideHeader() {
  const { theme, toggleTheme } = useTheme();
  const nextTheme = theme === "dark" ? "light" : "dark";
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/95 shadow-[0_1px_8px_rgba(30,40,30,0.04)] backdrop-blur-md">
      <div className="mx-auto flex h-[72px] max-w-[1320px] items-center justify-between px-5 sm:px-8 lg:px-12">
        <Link className="flex items-center gap-2.5" href="/" aria-label="Moneyfi overview">
          <span className="flex size-9 items-center justify-center rounded-xl bg-accent text-white"><Leaf size={19} /></span>
          <span className="font-display text-[23px] leading-none text-ink">moneyfi</span>
        </Link>
        <nav aria-label="Main navigation" className="hidden items-center gap-5 text-sm font-medium md:flex">
          <Link className="text-muted transition-colors hover:text-ink" href="/">Overview</Link>
          <Link className="text-muted transition-colors hover:text-ink" href="/transactions">Transactions</Link>
          <Link className="text-muted transition-colors hover:text-ink" href="/accounts">Accounts</Link>
          <Link className="text-muted transition-colors hover:text-ink" href="/planning">Planning</Link>
          <Link aria-current="page" className="text-ink" href="/guide">Split guide</Link>
          <Link className="text-muted transition-colors hover:text-ink" href="/adventure">Adventure</Link>
        </nav>
        <button aria-label={`Switch to ${nextTheme} theme`} className="icon-button" onClick={toggleTheme} title={`Switch to ${nextTheme} theme`} type="button">
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>
      <nav aria-label="Mobile navigation" className="mx-auto grid max-w-[1320px] grid-cols-6 border-t border-line px-2 sm:px-8 md:hidden">
        <Link className="flex min-h-12 items-center justify-center px-0.5 text-center text-[10px] font-medium leading-tight text-muted transition-colors hover:text-ink sm:text-sm" href="/">Overview</Link>
        <Link className="flex min-h-12 items-center justify-center px-0.5 text-center text-[10px] font-medium leading-tight text-muted transition-colors hover:text-ink sm:text-sm" href="/transactions"><span className="sm:hidden">Activity</span><span className="hidden sm:inline">Transactions</span></Link>
        <Link className="flex min-h-12 items-center justify-center px-0.5 text-center text-[10px] font-medium leading-tight text-muted transition-colors hover:text-ink sm:text-sm" href="/accounts">Accounts</Link>
        <Link className="flex min-h-12 items-center justify-center px-0.5 text-center text-[10px] font-medium leading-tight text-muted transition-colors hover:text-ink sm:text-sm" href="/planning">Planning</Link>
        <Link aria-current="page" className="flex min-h-12 items-center justify-center px-0.5 text-center text-[10px] font-medium leading-tight text-ink sm:text-sm" href="/guide">Split</Link>
        <Link className="flex min-h-12 items-center justify-center px-0.5 text-center text-[10px] font-medium leading-tight text-muted transition-colors hover:text-ink sm:text-sm" href="/adventure">Adventure</Link>
      </nav>
    </header>
  );
}

export function PaycheckSplitGuide() {
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("PHP");
  const [percentages, setPercentages] = useState(defaultSplit);
  const parsedAmount = Number(amount.replace(/,/g, ""));
  const validAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;
  const fractionDigits = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  const factor = 10 ** fractionDigits;
  const normalizedAmount = Math.round(parsedAmount * factor) / factor;
  const totalPercentage = Object.values(percentages).reduce((sum, percentage) => sum + percentage, 0);
  const unallocatedPercentage = Math.max(0, 100 - totalPercentage);
  const allocations = getAllocationAmounts(validAmount ? normalizedAmount : 0, currency, percentages);
  const unallocatedAmount = validAmount ? Math.max(0, normalizedAmount - Object.values(allocations).reduce((sum, allocation) => sum + allocation, 0)) : 0;

  function updatePercentage(id: SplitId, event: ChangeEvent<HTMLInputElement>) {
    const parsedValue = event.currentTarget.value === "" ? 0 : Number(event.currentTarget.value);
    if (!Number.isFinite(parsedValue)) return;
    const otherPercentage = Object.entries(percentages)
      .filter(([categoryId]) => categoryId !== id)
      .reduce((sum, [, percentage]) => sum + percentage, 0);
    const maximum = Math.max(0, 100 - otherPercentage);
    const value = Math.min(maximum, Math.max(0, parsedValue));
    setPercentages((current) => ({ ...current, [id]: value }));
  }

  return (
    <div className="min-h-screen bg-canvas transition-colors duration-300">
      <GuideHeader />
      <main className="mx-auto max-w-[1040px] px-5 pb-12 pt-8 sm:px-8 sm:pt-11 lg:px-12 lg:pt-14">
        <div className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-accent">A simple starting point</p>
          <h1 className="mt-2 font-display text-[32px] leading-tight text-ink sm:text-[40px]">Paycheck split guide</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted sm:text-base">Enter any amount you want to plan for—one paycheck, half a month’s salary, or something else—and see a suggested split.</p>
        </div>

        <section aria-label="Paycheck split calculator" className="rounded-2xl border border-line bg-surface p-5 shadow-sm sm:p-8">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_180px]">
            <label className="block text-sm font-medium text-ink" htmlFor="split-amount">
              Amount to split
              <AmountInput className="mt-2 w-full rounded-xl border border-line bg-canvas px-4 py-3 text-lg text-ink outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20" id="split-amount" onChange={setAmount} value={amount} />
            </label>
            <label className="block text-sm font-medium text-ink" htmlFor="split-currency">
              Currency
              <select className="mt-2 w-full rounded-xl border border-line bg-canvas px-4 py-3 text-base text-ink outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20" id="split-currency" onChange={(event) => setCurrency(event.target.value)} value={currency}>
                {currencyOptions.map(([code, name]) => <option key={code} value={code}>{code} — {name}</option>)}
              </select>
            </label>
          </div>

          <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-[22px] text-ink">Your suggested split</h2>
              <p className="mt-1 text-sm text-muted">Adjust any percentage to make it work for you.</p>
            </div>
            <button className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-muted transition-colors hover:bg-raised hover:text-ink" onClick={() => setPercentages(defaultSplit)} type="button">
              <RotateCcw size={15} /> Reset to 55 / 5 / 10 / 15 / 15
            </button>
          </div>

          <div aria-label={`${totalPercentage}% allocated`} className="mt-5 flex h-3 overflow-hidden rounded-full bg-raised">
            {categories.map((category) => <div aria-label={`${category.label}: ${percentages[category.id]}%`} className={category.id === "essentials" || category.id === "save" ? "bg-accent" : category.id === "fun" || category.id === "invest" ? "bg-secondary" : "bg-ink"} key={category.id} style={{ width: `${percentages[category.id]}%` }} />)}
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {categories.map((category) => {
              const Icon = category.icon;
              const otherPercentage = totalPercentage - percentages[category.id];
              return (
                <article className="rounded-xl border border-line bg-canvas p-4 sm:p-5" key={category.id}>
                  <div className="flex items-start gap-3">
                    <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${category.tone}`}><Icon size={19} /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <h3 className="font-semibold text-ink">{category.label}</h3>
                        <label className="flex items-center gap-1.5">
                          <span className="sr-only">{category.label} percentage</span>
                          <input aria-label={`${category.label} percentage`} className="w-[68px] rounded-lg border border-line bg-surface px-2 py-1.5 text-right text-sm font-semibold text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/20" max={100 - otherPercentage} min={0} onChange={(event) => updatePercentage(category.id, event)} step="0.1" type="number" value={percentages[category.id]} />
                          <span className="text-sm text-muted">%</span>
                        </label>
                      </div>
                      <p className="mt-1 text-xs leading-5 text-muted">{category.description}</p>
                      <p className="mt-3 font-display text-[22px] text-ink">{formatCurrency(allocations[category.id], currency)}</p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-raised px-4 py-3">
            <span className="text-sm font-medium text-ink">Unallocated <span className="font-normal text-muted">({unallocatedPercentage.toFixed(unallocatedPercentage % 1 === 0 ? 0 : 1)}%)</span></span>
            <span className="font-display text-lg text-ink">{formatCurrency(unallocatedAmount, currency)}</span>
          </div>
          <p className="mt-5 flex items-start gap-2 text-xs leading-5 text-muted"><ArrowDownToLine className="mt-0.5 shrink-0" size={14} />This is a flexible guide, not financial advice. Adjust the percentages to suit your priorities; anything not assigned stays unallocated.</p>
        </section>
      </main>
    </div>
  );
}
