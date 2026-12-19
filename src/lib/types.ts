export type Plan = {
  id: string;
  name: string;
  description: string;
  minimum: number;
  duration: string;
  risk: "Moderate" | "High" | "Very high";
  return_summary: string;
};

export type Identity = {
  id: string;
  email: string;
  name: string;
  role: "customer" | "admin";
  demo?: boolean;
};

export type RequestRecord = {
  id: string;
  user_id: string;
  plan_id?: string;
  amount: number;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  kind?: "Deposit" | "Withdrawal" | "Investment";
  label?: string;
};

export type ProfileRecord = {
  id: string;
  email: string;
  full_name: string;
  status: "active" | "suspended";
};
