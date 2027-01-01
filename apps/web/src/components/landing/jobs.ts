import { PiggyBank, House, ShoppingCart, ChartNoAxesColumnIncreasing, Plane, type LucideIcon } from "lucide-react";

/** The made-up month on the homepage. The jobs add up to the paycheque, so nothing's left. */
export const PAYCHEQUE = 4000;
export const JOBS: { name: string; amount: number; Icon: LucideIcon }[] = [
  { name: "Savings", amount: 1200, Icon: PiggyBank },
  { name: "Rent", amount: 1500, Icon: House },
  { name: "Groceries", amount: 450, Icon: ShoppingCart },
  { name: "TFSA", amount: 300, Icon: ChartNoAxesColumnIncreasing },
  { name: "Japan Trip", amount: 550, Icon: Plane },
];

/** "$1,200": whole dollars, which the app's formatCAD doesn't do. */
export const dollars = (n: number) => `$${n.toLocaleString("en-CA")}`;
