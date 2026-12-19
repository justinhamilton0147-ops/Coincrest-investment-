import type { Plan, RequestRecord } from "./types";

export const samplePlans: Plan[] = [
  {
    id: "balanced",
    name: "Balanced Growth",
    description: "A diversified approach across established markets and income assets.",
    minimum: 250,
    duration: "3+ years",
    risk: "Moderate",
    return_summary: "Variable; no return is promised",
  },
  {
    id: "global",
    name: "Global Opportunities",
    description: "Broader exposure to global companies, sectors, and currencies.",
    minimum: 1000,
    duration: "5+ years",
    risk: "High",
    return_summary: "Market-linked; capital may fall",
  },
  {
    id: "frontier",
    name: "Emerging Markets",
    description: "A higher-volatility allocation to developing economies.",
    minimum: 500,
    duration: "7+ years",
    risk: "Very high",
    return_summary: "Highly variable; loss is possible",
  },
];

const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

export const demoActivity: RequestRecord[] = [
  { id: "gc-1042", user_id: "demo-user", amount: 1250, status: "approved", created_at: ago(2), kind: "Deposit", label: "Demo deposit request" },
  { id: "gc-1038", user_id: "demo-user", amount: 500, status: "pending", created_at: ago(7), kind: "Investment", label: "Balanced Growth request" },
  { id: "gc-1024", user_id: "demo-user", amount: 300, status: "rejected", created_at: ago(14), kind: "Withdrawal", label: "Demo withdrawal request" },
];

export const demoUsers = [
  { id: "demo-1", email: "alex.morgan@example.test", full_name: "Alex Morgan", status: "active" as const },
  { id: "demo-2", email: "jamie.chen@example.test", full_name: "Jamie Chen", status: "active" as const },
  { id: "demo-3", email: "taylor.reed@example.test", full_name: "Taylor Reed", status: "suspended" as const },
];

export const demoAdminRequests: RequestRecord[] = [
  { id: "GC-2081", user_id: "demo-1", amount: 850, status: "pending", created_at: ago(1), kind: "Deposit", label: "Deposit request" },
  { id: "GC-2079", user_id: "demo-2", amount: 300, status: "pending", created_at: ago(2), kind: "Withdrawal", label: "Withdrawal request" },
  { id: "GC-2072", user_id: "demo-3", amount: 1200, status: "approved", created_at: ago(6), kind: "Investment", label: "Global Opportunities request" },
];

export const demoMessages = [
  { id: "demo-message-1", name: "Jordan Lee", email: "jordan.lee@example.test", message: "Could you explain the time horizon for the Balanced Growth option?", created_at: ago(1) },
];
