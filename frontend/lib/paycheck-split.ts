export type SplitId = "essentials" | "fun" | "debt" | "save" | "invest";
export type SplitPercentages = Record<SplitId, number>;

export const defaultSplit: SplitPercentages = {
  essentials: 55,
  fun: 5,
  debt: 10,
  save: 15,
  invest: 15,
};

const splitOrder: SplitId[] = ["essentials", "fun", "debt", "save", "invest"];

export function getAllocationAmounts(amount: number, currency: string, percentages: SplitPercentages) {
  const fractionDigits = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  const factor = 10 ** fractionDigits;
  const totalMinorUnits = Math.round(amount * factor);
  const totalPercentage = Object.values(percentages).reduce((sum, percentage) => sum + percentage, 0);
  const allocations = splitOrder.map((id, index) => {
    const exactMinorUnits = totalMinorUnits * percentages[id] / 100;
    return { id, index, minorUnits: Math.floor(exactMinorUnits), remainder: exactMinorUnits % 1 };
  });
  const remainingMinorUnits = Math.round(totalMinorUnits * totalPercentage / 100) - allocations.reduce((sum, allocation) => sum + allocation.minorUnits, 0);
  const byLargestRemainder = [...allocations].sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (let index = 0; index < remainingMinorUnits; index += 1) {
    byLargestRemainder[index % byLargestRemainder.length].minorUnits += 1;
  }

  return Object.fromEntries(allocations.map((allocation) => [allocation.id, allocation.minorUnits / factor])) as Record<SplitId, number>;
}
