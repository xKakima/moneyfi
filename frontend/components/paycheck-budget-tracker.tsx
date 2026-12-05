"use client";

import { Check, ChevronDown, LoaderCircle, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { AmountInput } from "@/components/amount-input";
import { formatCurrency } from "@/lib/currency";
import { getAllocationAmounts, type SplitId, type SplitPercentages } from "@/lib/paycheck-split";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Bucket = { id: SplitId; label: string };
type Budget = {
  id: string;
  amount: number | string;
  currency: string;
  start_date: string;
  end_date: string;
  essentials_percentage: number | string;
  fun_percentage: number | string;
  debt_percentage: number | string;
  save_percentage: number | string;
  invest_percentage: number | string;
  category_mappings: Record<string, SplitId>;
  created_at: string;
};
type TransactionExpense = { amount: number | string; category: string | null };
type ManualSpending = { id: string; split_category: SplitId; amount: number | string; description: string; spent_on: string };

const client = getSupabaseBrowserClient();
const emptyExpenses: TransactionExpense[] = [];
const emptyManualSpending: ManualSpending[] = [];
const emptyCategories: string[] = [];
const emptyMappings: Record<string, SplitId> = {};
const buckets: Bucket[] = [
  { id: "essentials", label: "Essentials" },
  { id: "fun", label: "Fun" },
  { id: "debt", label: "Debt repayment" },
  { id: "save", label: "Save" },
  { id: "invest", label: "Invest" },
];
const percentageColumns: Record<SplitId, keyof Budget> = {
  essentials: "essentials_percentage",
  fun: "fun_percentage",
  debt: "debt_percentage",
  save: "save_percentage",
  invest: "invest_percentage",
};

function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function dateAfter(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-${String(next.getUTCDate()).padStart(2, "0")}`;
}

function budgetPercentages(budget: Budget): SplitPercentages {
  return Object.fromEntries(buckets.map(({ id }) => [id, Number(budget[percentageColumns[id]])])) as SplitPercentages;
}

function parseMappings(value: unknown): Record<string, SplitId> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, SplitId] =>
    typeof entry[0] === "string" && buckets.some(({ id }) => id === entry[1]),
  ));
}

function reportError(error: { message: string } | null, fallback: string) {
  return error?.message ?? fallback;
}

async function loadTransactionExpenses(userId: string, budget: Budget) {
  if (!client) throw new Error("The database connection is unavailable.");
  const nextDay = dateAfter(budget.end_date);
  const expenses: TransactionExpense[] = [];
  const pageSize = 1000;
  for (let page = 0; ; page += 1) {
    const { data, error: queryError } = await client.from("transactions").select("amount, category")
      .eq("user_id", userId)
      .eq("transaction_type", "expense")
      .eq("currency", budget.currency)
      .gte("created_at", new Date(`${budget.start_date}T00:00:00`).toISOString())
      .lt("created_at", new Date(`${nextDay}T00:00:00`).toISOString())
      .order("created_at", { ascending: true })
      .range(page * pageSize, (page + 1) * pageSize - 1);
    if (queryError) throw new Error(queryError.message);
    const rows = (data ?? []) as TransactionExpense[];
    expenses.push(...rows);
    if (rows.length < pageSize) return expenses;
  }
}

export function PaycheckBudgetTracker({
  amount,
  currency,
  percentages,
  onLoadTemplate,
}: {
  amount: number | null;
  currency: string;
  percentages: SplitPercentages;
  onLoadTemplate: (currency: string, percentages: SplitPercentages) => void;
}) {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!client);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [loadedBudgetsUserId, setLoadedBudgetsUserId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [expensesByBudget, setExpensesByBudget] = useState<Record<string, TransactionExpense[]>>({});
  const [manualSpendingByBudget, setManualSpendingByBudget] = useState<Record<string, ManualSpending[]>>({});
  const [transactionCategoriesByBudget, setTransactionCategoriesByBudget] = useState<Record<string, string[]>>({});
  const [mappingDrafts, setMappingDrafts] = useState<Record<string, Record<string, SplitId>>>({});
  const [loadedDetailsIds, setLoadedDetailsIds] = useState<string[]>([]);
  const [templateExists, setTemplateExists] = useState(false);
  const [templateOwnerId, setTemplateOwnerId] = useState<string | null>(null);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [savingBudget, setSavingBudget] = useState(false);
  const [savingMappings, setSavingMappings] = useState(false);
  const [savingSpending, setSavingSpending] = useState(false);
  const [startDate, setStartDate] = useState(() => localDate());
  const [endDate, setEndDate] = useState(() => {
    const end = new Date();
    end.setDate(end.getDate() + 13);
    return localDate(end);
  });
  const [spendingCategory, setSpendingCategory] = useState<SplitId>("essentials");
  const [spendingAmount, setSpendingAmount] = useState("");
  const [spendingDescription, setSpendingDescription] = useState("");
  const [spendingDate, setSpendingDate] = useState(() => localDate());
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const selectedBudget = loadedBudgetsUserId === session?.user.id ? budgets.find((budget) => budget.id === selectedId) ?? null : null;
  const expenses = selectedBudget ? expensesByBudget[selectedBudget.id] ?? emptyExpenses : emptyExpenses;
  const manualSpending = selectedBudget ? manualSpendingByBudget[selectedBudget.id] ?? emptyManualSpending : emptyManualSpending;
  const transactionCategories = selectedBudget ? transactionCategoriesByBudget[selectedBudget.id] ?? emptyCategories : emptyCategories;
  const mappingDraft = selectedBudget ? mappingDrafts[selectedBudget.id] ?? selectedBudget.category_mappings : emptyMappings;
  const loadingBudgets = Boolean(session && loadedBudgetsUserId !== session.user.id);
  const loadingDetails = Boolean(selectedBudget && !loadedDetailsIds.includes(selectedBudget.id));
  const templateLoaded = Boolean(session && loadedBudgetsUserId === session.user.id);
  const hasSavedTemplate = Boolean(session && templateOwnerId === session.user.id && templateExists);

  const actualByBucket = useMemo(() => {
    const totals = Object.fromEntries(buckets.map(({ id }) => [id, 0])) as Record<SplitId, number>;
    if (!selectedBudget || loadingDetails) return totals;
    for (const expense of expenses) {
      const category = expense.category?.trim();
      const bucket = category ? mappingDraft[category] : undefined;
      if (bucket) totals[bucket] += Math.abs(Number(expense.amount));
    }
    for (const spending of manualSpending) totals[spending.split_category] += Number(spending.amount);
    return totals;
  }, [expenses, loadingDetails, manualSpending, mappingDraft, selectedBudget]);
  const planPercentages = selectedBudget ? budgetPercentages(selectedBudget) : null;
  const planAmount = selectedBudget ? Number(selectedBudget.amount) : 0;
  const planTotal = planPercentages ? Object.values(planPercentages).reduce((sum, percentage) => sum + percentage, 0) : 0;
  const plannedByBucket = selectedBudget && planPercentages
    ? getAllocationAmounts(planAmount, selectedBudget.currency, planPercentages)
    : null;
  const unallocatedAmount = Math.max(0, planAmount - Object.values(plannedByBucket ?? {}).reduce((sum, allocation) => sum + allocation, 0));

  useEffect(() => {
    if (!client) return;
    let active = true;
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (active) {
        setSession(nextSession);
        setAuthReady(true);
      }
    });
    void client.auth.getSession().then(({ data, error: authError }) => {
      if (!active) return;
      if (authError) setError(authError.message);
      setSession(data.session);
      setAuthReady(true);
    }).catch((authError: unknown) => {
      if (!active) return;
      setError(authError instanceof Error ? authError.message : "Could not check your sign-in status.");
      setAuthReady(true);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!client || !session?.user.id) return;
    let active = true;
    void Promise.all([
      client.from("paycheck_split_templates").select("currency, essentials_percentage, fun_percentage, debt_percentage, save_percentage, invest_percentage").eq("user_id", session.user.id).maybeSingle(),
      client.from("paycheck_budgets").select("id, amount, currency, start_date, end_date, essentials_percentage, fun_percentage, debt_percentage, save_percentage, invest_percentage, category_mappings, created_at").eq("user_id", session.user.id).order("start_date", { ascending: false }).limit(50),
    ]).then(([templateResult, budgetResult]) => {
      if (!active) return;
      const queryError = templateResult.error ?? budgetResult.error;
      if (queryError) {
        setError(reportError(queryError, "Could not load your saved paycheck splits."));
        setBudgets([]);
        setLoadedBudgetsUserId(session.user.id);
        setTemplateOwnerId(session.user.id);
        setTemplateExists(false);
      } else {
        setError(null);
        const template = templateResult.data;
        if (template) {
          setTemplateExists(true);
          onLoadTemplate(template.currency, {
            essentials: Number(template.essentials_percentage),
            fun: Number(template.fun_percentage),
            debt: Number(template.debt_percentage),
            save: Number(template.save_percentage),
            invest: Number(template.invest_percentage),
          });
        } else {
          setTemplateExists(false);
        }
        setTemplateOwnerId(session.user.id);
        const loadedBudgets = (budgetResult.data ?? []).map((budget) => ({
          ...budget,
          category_mappings: parseMappings(budget.category_mappings),
        })) as Budget[];
        setBudgets(loadedBudgets);
        setSelectedId((current) => loadedBudgets.some((budget) => budget.id === current) ? current : loadedBudgets[0]?.id ?? "");
        setLoadedBudgetsUserId(session.user.id);
      }
    }).catch((queryError: unknown) => {
      if (!active) return;
      setError(queryError instanceof Error ? queryError.message : "Could not load your saved paycheck splits.");
      setBudgets([]);
      setLoadedBudgetsUserId(session.user.id);
      setTemplateOwnerId(session.user.id);
      setTemplateExists(false);
    });
    return () => {
      active = false;
    };
  }, [session?.user.id, onLoadTemplate]);

  useEffect(() => {
    if (!client || !session?.user.id || !selectedBudget) {
      return;
    }
    let active = true;
    void Promise.all([
      loadTransactionExpenses(session.user.id, selectedBudget),
      client.from("paycheck_budget_manual_spending").select("id, split_category, amount, description, spent_on").eq("user_id", session.user.id).eq("paycheck_budget_id", selectedBudget.id).order("spent_on", { ascending: false }),
    ]).then(([loadedExpenses, spendingResult]) => {
      if (!active) return;
      if (spendingResult.error) {
        setError(reportError(spendingResult.error, "Could not load spending for this budget."));
      } else {
        setExpensesByBudget((current) => ({ ...current, [selectedBudget.id]: loadedExpenses }));
        setTransactionCategoriesByBudget((current) => ({
          ...current,
          [selectedBudget.id]: Array.from(new Set(loadedExpenses.map((expense) => expense.category?.trim()).filter((category): category is string => Boolean(category)))).sort(),
        }));
        setManualSpendingByBudget((current) => ({ ...current, [selectedBudget.id]: (spendingResult.data ?? []) as ManualSpending[] }));
      }
      setLoadedDetailsIds((current) => current.includes(selectedBudget.id) ? current : [...current, selectedBudget.id]);
    }).catch((queryError: unknown) => {
      if (!active) return;
      setError(queryError instanceof Error ? queryError.message : "Could not load spending for this budget.");
      setLoadedDetailsIds((current) => current.includes(selectedBudget.id) ? current : [...current, selectedBudget.id]);
    });
    return () => {
      active = false;
    };
  }, [session?.user.id, selectedBudget]);

  async function saveTemplate() {
    if (!client || !session?.user.id) return;
    setSavingTemplate(true);
    setError(null);
    setNotice(null);
    const { error: saveError } = await client.from("paycheck_split_templates").upsert({
      user_id: session.user.id,
      currency,
      essentials_percentage: percentages.essentials,
      fun_percentage: percentages.fun,
      debt_percentage: percentages.debt,
      save_percentage: percentages.save,
      invest_percentage: percentages.invest,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });
    if (saveError) {
      setError(saveError.message);
    } else {
      setTemplateExists(true);
      setTemplateOwnerId(session.user.id);
      setNotice("Your split template has been saved.");
    }
    setSavingTemplate(false);
  }

  async function saveBudget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || !session?.user.id) return;
    if (!amount || !Number.isFinite(amount) || amount <= 0 || !startDate || !endDate || endDate < startDate) {
      setError("Enter a valid paycheck amount and a date range where the end is on or after the start.");
      return;
    }
    setSavingBudget(true);
    setError(null);
    setNotice(null);
    const { data, error: saveError } = await client.from("paycheck_budgets").insert({
      user_id: session.user.id,
      amount,
      currency,
      start_date: startDate,
      end_date: endDate,
      essentials_percentage: percentages.essentials,
      fun_percentage: percentages.fun,
      debt_percentage: percentages.debt,
      save_percentage: percentages.save,
      invest_percentage: percentages.invest,
    }).select("id, amount, currency, start_date, end_date, essentials_percentage, fun_percentage, debt_percentage, save_percentage, invest_percentage, category_mappings, created_at").single();
    if (saveError) {
      setError(saveError.message);
    } else if (data) {
      const budget = { ...data, category_mappings: parseMappings(data.category_mappings) } as Budget;
      setBudgets((current) => [budget, ...current]);
      setSelectedId(budget.id);
      setNotice("Paycheck budget saved. Map your transaction categories or add manual spending to start tracking.");
    }
    setSavingBudget(false);
  }

  async function saveMappings() {
    if (!client || !session?.user.id || !selectedBudget) return;
    setSavingMappings(true);
    setError(null);
    setNotice(null);
    const { error: saveError } = await client.from("paycheck_budgets").update({ category_mappings: mappingDraft }).eq("user_id", session.user.id).eq("id", selectedBudget.id);
    if (saveError) {
      setError(saveError.message);
    } else {
      setBudgets((current) => current.map((budget) => budget.id === selectedBudget.id ? { ...budget, category_mappings: mappingDraft } : budget));
      setNotice("Transaction category mappings saved.");
    }
    setSavingMappings(false);
  }

  async function addManualSpending(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || !session?.user.id || !selectedBudget) return;
    const numericAmount = Number(spendingAmount.replace(/,/g, ""));
    const description = spendingDescription.trim();
    const spentOn = spendingDate < selectedBudget.start_date || spendingDate > selectedBudget.end_date ? selectedBudget.start_date : spendingDate;
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || !description || description.length > 120 ||
      spentOn < selectedBudget.start_date || spentOn > selectedBudget.end_date) {
      setError(`Enter a positive amount and description. The spending date must be between ${selectedBudget.start_date} and ${selectedBudget.end_date}.`);
      return;
    }
    setSavingSpending(true);
    setError(null);
    setNotice(null);
    const { data, error: saveError } = await client.from("paycheck_budget_manual_spending").insert({
      user_id: session.user.id,
      paycheck_budget_id: selectedBudget.id,
      split_category: spendingCategory,
      amount: numericAmount,
      description,
      spent_on: spentOn,
    }).select("id, split_category, amount, description, spent_on").single();
    if (saveError) {
      setError(saveError.message);
    } else if (data) {
      setManualSpendingByBudget((current) => ({ ...current, [selectedBudget.id]: [data as ManualSpending, ...(current[selectedBudget.id] ?? [])] }));
      setSpendingAmount("");
      setSpendingDescription("");
      setSpendingDate(spentOn);
      setNotice("Manual spending added to this budget.");
    }
    setSavingSpending(false);
  }

  async function deleteManualSpending(id: string) {
    if (!client || !session?.user.id) return;
    setError(null);
    setNotice(null);
    const { error: deleteError } = await client.from("paycheck_budget_manual_spending").delete().eq("user_id", session.user.id).eq("id", id);
    if (deleteError) {
      setError(deleteError.message);
    } else {
      setManualSpendingByBudget((current) => ({
        ...current,
        [selectedId]: (current[selectedId] ?? []).filter((spending) => spending.id !== id),
      }));
      setNotice("Manual spending removed.");
    }
  }

  async function loadSavedTemplate() {
    if (!client || !session?.user.id) return;
    setError(null);
    const { data, error: loadError } = await client.from("paycheck_split_templates").select("currency, essentials_percentage, fun_percentage, debt_percentage, save_percentage, invest_percentage").eq("user_id", session.user.id).maybeSingle();
    if (loadError) {
      setError(loadError.message);
    } else if (data) {
      onLoadTemplate(data.currency, {
        essentials: Number(data.essentials_percentage),
        fun: Number(data.fun_percentage),
        debt: Number(data.debt_percentage),
        save: Number(data.save_percentage),
        invest: Number(data.invest_percentage),
      });
      setNotice("Your saved split template has been loaded.");
    }
  }

  return (
    <section aria-labelledby="saved-budget-title" className="mt-6 rounded-2xl border border-line bg-surface p-5 shadow-sm sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.12em] text-accent">Make it yours</p>
          <h2 className="mt-1 font-display text-[26px] text-ink" id="saved-budget-title">Save &amp; track your split</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Save a reusable split, create a budget for a custom date range, and track matching transactions alongside spending you enter yourself.</p>
        </div>
        {session && hasSavedTemplate && <button className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-medium text-ink hover:bg-raised" onClick={() => void loadSavedTemplate()} type="button"><ChevronDown size={16} /> Load saved split</button>}
      </div>

      {!authReady ? <p className="mt-5 text-sm text-muted">Checking your sign-in...</p> : !session ? (
        <p className="mt-5 rounded-xl bg-raised px-4 py-3 text-sm text-muted">Sign in to save your split and track paycheck budgets. <Link className="font-semibold text-accent hover:underline" href="/">Go to sign in</Link></p>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line px-4 text-sm font-semibold text-ink transition-colors hover:bg-raised disabled:cursor-not-allowed disabled:opacity-60" disabled={savingTemplate || !templateLoaded} onClick={() => void saveTemplate()} type="button">
              {savingTemplate ? <LoaderCircle className="animate-spin" size={16} /> : <Check size={16} />}
              {templateExists ? "Update saved template" : "Save as my template"}
            </button>
            {hasSavedTemplate && <span className="text-xs text-muted">Your saved template loads automatically when you return.</span>}
          </div>

          <form className="mt-6 grid gap-3 rounded-xl border border-line bg-canvas p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end" onSubmit={(event) => void saveBudget(event)}>
            <label className="block text-sm font-medium text-ink" htmlFor="budget-start-date">Budget starts
              <input className="mt-2 w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/20" id="budget-start-date" onChange={(event) => setStartDate(event.target.value)} required type="date" value={startDate} />
            </label>
            <label className="block text-sm font-medium text-ink" htmlFor="budget-end-date">Budget ends
              <input className="mt-2 w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/20" id="budget-end-date" min={startDate} onChange={(event) => setEndDate(event.target.value)} required type="date" value={endDate} />
            </label>
            <button className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60" disabled={savingBudget || !amount || !templateLoaded} type="submit">
              {savingBudget ? <LoaderCircle className="animate-spin" size={16} /> : <Plus size={16} />} Save paycheck budget
            </button>
            <p className="text-xs leading-5 text-muted sm:col-span-3">Creates a dated budget snapshot using the amount, currency, and percentages above. You can make another budget for each paycheck.</p>
          </form>

          {error && <p className="mt-4 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{error}</p>}
          {notice && <p className="mt-4 rounded-lg border border-accent/30 bg-accent-soft px-3 py-2 text-sm text-ink" role="status">{notice}</p>}

          <div className="mt-7 border-t border-line pt-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h3 className="font-display text-[21px] text-ink">Your paycheck budgets</h3>
                <p className="mt-1 text-sm text-muted">Choose a saved period to review its plan and spending.</p>
              </div>
              {budgets.length > 0 && <label className="block text-sm font-medium text-ink">Selected budget
                <select className="mt-1.5 block w-full min-w-56 rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink" onChange={(event) => setSelectedId(event.target.value)} value={selectedId}>
                  {budgets.map((budget) => <option key={budget.id} value={budget.id}>{budget.start_date} – {budget.end_date} · {formatCurrency(Number(budget.amount), budget.currency)}</option>)}
                </select>
              </label>}
            </div>
            {loadingBudgets ? <p className="py-6 text-sm text-muted">Loading saved budgets...</p> : budgets.length === 0 ? <p className="mt-4 rounded-lg bg-raised px-4 py-3 text-sm text-muted">No paycheck budgets saved yet. Enter an amount above and choose a date range to start one.</p> : selectedBudget && planPercentages ? (
              <>
                <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {buckets.map((bucket) => {
                    const planned = plannedByBucket?.[bucket.id] ?? 0;
                    const spent = actualByBucket[bucket.id];
                    const remaining = planned - spent;
                    return (
                      <article className="rounded-xl border border-line bg-canvas p-4" key={bucket.id}>
                        <p className="text-xs font-medium text-muted">{bucket.label} · {planPercentages[bucket.id]}%</p>
                        <p className="mt-2 font-display text-lg text-ink">{formatCurrency(planned, selectedBudget.currency)}</p>
                        <p className="mt-2 text-xs text-muted">Spent: {formatCurrency(spent, selectedBudget.currency)}</p>
                        <p className={`mt-1 text-xs font-semibold ${remaining < 0 ? "text-secondary" : "text-accent"}`}>{remaining < 0 ? "Over by" : "Left"} {formatCurrency(Math.abs(remaining), selectedBudget.currency)}</p>
                        <div aria-label={`${bucket.label} budget used`} className="mt-3 h-1.5 overflow-hidden rounded-full bg-raised">
                          <div className={`h-full rounded-full ${remaining < 0 ? "bg-secondary" : "bg-accent"}`} style={{ width: `${planned > 0 ? Math.min(100, spent / planned * 100) : spent > 0 ? 100 : 0}%` }} />
                        </div>
                      </article>
                    );
                  })}
                  <article className="rounded-xl border border-dashed border-line bg-canvas p-4">
                    <p className="text-xs font-medium text-muted">Unallocated · {Math.max(0, 100 - planTotal)}%</p>
                    <p className="mt-2 font-display text-lg text-ink">{formatCurrency(unallocatedAmount, selectedBudget.currency)}</p>
                    <p className="mt-2 text-xs text-muted">Not assigned to a budget bucket</p>
                  </article>
                </div>
                <p className="mt-3 text-xs text-muted">Planned total: {formatCurrency(planAmount - unallocatedAmount, selectedBudget.currency)} of {formatCurrency(planAmount, selectedBudget.currency)}. Totals combine mapped expense transactions and manual entries. Add only spending that is not already in your transactions.</p>

                <div className="mt-7 grid gap-6 lg:grid-cols-2">
                  <section aria-labelledby="transaction-mapping-title">
                    <h4 className="font-semibold text-ink" id="transaction-mapping-title">Match transaction categories</h4>
                    <p className="mt-1 text-xs leading-5 text-muted">Expenses in this date range and currency are counted in the bucket you choose. Each transaction category can belong to one bucket.</p>
                    {loadingDetails ? <p className="mt-3 text-sm text-muted">Loading transactions...</p> : transactionCategories.length === 0 ? <p className="mt-3 rounded-lg bg-raised px-3 py-2 text-sm text-muted">No categorized expenses found for this budget period and currency.</p> : (
                      <div className="mt-3 space-y-2">
                        {transactionCategories.map((category) => (
                          <label className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink" key={category}>
                            <span>{category}</span>
                            <select aria-label={`Track ${category} as`} className="rounded-md border border-line bg-surface px-2 py-1.5 text-sm text-ink" onChange={(event) => {
                              const value = event.target.value as SplitId | "";
                              setMappingDrafts((drafts) => {
                                const next = { ...(drafts[selectedBudget.id] ?? selectedBudget.category_mappings) };
                                if (value) next[category] = value;
                                else delete next[category];
                                return { ...drafts, [selectedBudget.id]: next };
                              });
                            }} value={mappingDraft[category] ?? ""}>
                              <option value="">Not tracked</option>
                              {buckets.map((bucket) => <option key={bucket.id} value={bucket.id}>{bucket.label}</option>)}
                            </select>
                          </label>
                        ))}
                        <button className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-line px-3 text-sm font-semibold text-ink hover:bg-raised disabled:opacity-60" disabled={savingMappings || loadingDetails} onClick={() => void saveMappings()} type="button">
                          {savingMappings && <LoaderCircle className="animate-spin" size={15} />} Save category mapping
                        </button>
                      </div>
                    )}
                  </section>

                  <section aria-labelledby="manual-spending-title">
                    <h4 className="font-semibold text-ink" id="manual-spending-title">Add untracked spending</h4>
                    <p className="mt-1 text-xs leading-5 text-muted">Use this for cash or other spending that is not in your transactions.</p>
                    <form className="mt-3 space-y-2" onSubmit={(event) => void addManualSpending(event)}>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <label className="block text-xs font-medium text-muted">Bucket
                          <select className="mt-1.5 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink" onChange={(event) => setSpendingCategory(event.target.value as SplitId)} value={spendingCategory}>
                            {buckets.map((bucket) => <option key={bucket.id} value={bucket.id}>{bucket.label}</option>)}
                          </select>
                        </label>
                        <label className="block text-xs font-medium text-muted">Date
                          <input className="mt-1.5 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink" max={selectedBudget.end_date} min={selectedBudget.start_date} onChange={(event) => setSpendingDate(event.target.value)} required type="date" value={spendingDate < selectedBudget.start_date || spendingDate > selectedBudget.end_date ? selectedBudget.start_date : spendingDate} />
                        </label>
                      </div>
                      <label className="block text-xs font-medium text-muted">Description
                        <input className="mt-1.5 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink" maxLength={120} onChange={(event) => setSpendingDescription(event.target.value)} placeholder="e.g. Cash groceries" required value={spendingDescription} />
                      </label>
                      <div className="flex gap-2">
                        <label className="sr-only" htmlFor="manual-spending-amount">Spending amount</label>
                        <AmountInput className="min-w-0 flex-1 rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink" id="manual-spending-amount" onChange={setSpendingAmount} value={spendingAmount} />
                        <button className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-accent px-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60" disabled={savingSpending || loadingDetails} type="submit">
                          {savingSpending ? <LoaderCircle className="animate-spin" size={15} /> : <Plus size={15} />} Add
                        </button>
                      </div>
                    </form>
                    {manualSpending.length > 0 && <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
                      {manualSpending.map((spending) => (
                        <li className="flex items-center justify-between gap-3 px-3 py-2" key={spending.id}>
                          <div className="min-w-0"><p className="truncate text-sm font-medium text-ink">{spending.description}</p><p className="text-xs text-muted">{buckets.find(({ id }) => id === spending.split_category)?.label} · {spending.spent_on}</p></div>
                          <span className="flex shrink-0 items-center gap-2 text-sm font-semibold text-ink">{formatCurrency(Number(spending.amount), selectedBudget.currency)}<button aria-label={`Remove ${spending.description}`} className="icon-button size-8" onClick={() => void deleteManualSpending(spending.id)} title="Remove manual spending" type="button"><Trash2 size={14} /></button></span>
                        </li>
                      ))}
                    </ul>}
                  </section>
                </div>
                {loadingDetails && <p className="mt-4 flex items-center gap-2 text-xs text-muted"><LoaderCircle className="animate-spin" size={14} />Updating spending totals...</p>}
              </>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}
