import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { demoActivity, demoAdminRequests, demoMessages, demoUsers, samplePlans } from "./lib/demo";
import { demoMode, supabase } from "./lib/supabase";
import type { Identity, Plan, ProfileRecord, RequestRecord } from "./lib/types";

type AuthMode = "login" | "register";
type Notice = { kind: "success" | "error"; message: string };
type DashboardTab = "overview" | "activity" | "admin";
type ContactMessage = { id: string; name: string; email: string; message: string; created_at: string };

const money = (value: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);

function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    arrow: <><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
    chart: <><path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-5 5" /></>,
    layers: <><path d="m12 2 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5" /><path d="m3 17 9 5 9-5" /></>,
    clock: <><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></>,
    wallet: <><rect x="3" y="5" width="18" height="15" rx="2" /><path d="M3 9h18" /><path d="M16 14h.01" /></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5M21 12H9" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
    spark: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 14 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14Z" /></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] ?? paths.spark}</svg>;
}

function App() {
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  const [view, setView] = useState<"home" | "dashboard">("home");
  const [plans, setPlans] = useState<Plan[]>(samplePlans);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [authError, setAuthError] = useState("");
  const [backendError, setBackendError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let active = true;
    const setUser = async (user: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null) => {
      if (!user || !active) {
        if (active) setIdentity(null);
        return;
      }
      const { data, error } = await client.from("profiles").select("full_name, role, status").eq("id", user.id).single();
      if (!active) return;
      if (error) {
        setAuthError(`Could not load your account profile: ${error.message}`);
        return;
      }
      if (data.status === "suspended") {
        await client.auth.signOut();
        setIdentity(null);
        setAuthError("This account is currently disabled. Please contact support.");
        return;
      }
      setIdentity({
        id: user.id,
        email: user.email ?? "",
        name: data.full_name || user.email?.split("@")[0] || "Investor",
        role: data.role === "admin" ? "admin" : "customer",
      });
    };
    void client.auth.getSession().then(({ data, error }) => {
      if (error) setAuthError(error.message);
      else void setUser(data.session?.user ?? null);
    });
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      void setUser(session?.user ?? null);
    });
    void client.from("investment_plans").select("id,name,description,minimum,duration,risk,return_summary").order("minimum")
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setBackendError(`Could not load investment options: ${error.message}`);
        else if (data?.length) setPlans(data as Plan[]);
      });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const openDashboard = () => {
    setView("dashboard");
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const enterDemo = (role: "customer" | "admin" = "customer") => {
    setIdentity({
      id: role === "admin" ? "demo-admin" : "demo-user",
      email: role === "admin" ? "admin@example.test" : "alex.morgan@example.test",
      name: role === "admin" ? "Demo Administrator" : "Alex Morgan",
      role,
      demo: true,
    });
    setAuthMode(null);
    setAuthError("");
    openDashboard();
  };

  const signOut = async () => {
    if (identity?.demo) setIdentity(null);
    else if (supabase) {
      const { error } = await supabase.auth.signOut();
      if (error) {
        setNotice({ kind: "error", message: `Sign out failed: ${error.message}` });
        return;
      }
      setIdentity(null);
    }
    setView("home");
    setNotice({ kind: "success", message: "You have been signed out." });
  };

  const handleAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthError("");
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    if (demoMode) {
      enterDemo();
      setNotice({ kind: "success", message: "Demo session started. No account or financial data was created." });
      return;
    }
    if (!supabase) return;
    const result = authMode === "register"
      ? await supabase.auth.signUp({ email, password, options: { data: { full_name: name } } })
      : await supabase.auth.signInWithPassword({ email, password });
    if (result.error) {
      setAuthError(result.error.message);
      return;
    }
    if (authMode === "register" && !result.data.session) {
      setAuthMode(null);
      setNotice({ kind: "success", message: "Check your email to confirm your account, then sign in." });
    } else {
      setAuthMode(null);
      setNotice({ kind: "success", message: authMode === "register" ? "Your account is ready." : "Welcome back." });
      openDashboard();
    }
  };

  const submitContact = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const message = {
      name: String(form.get("name") ?? "").trim(),
      email: String(form.get("email") ?? "").trim(),
      message: String(form.get("message") ?? "").trim(),
    };
    if (supabase) {
      const { error } = await supabase.from("contact_messages").insert(message);
      if (error) {
        setNotice({ kind: "error", message: `Your message could not be sent: ${error.message}` });
        return;
      }
    }
    formElement.reset();
    setNotice({
      kind: "success",
      message: demoMode ? "Demo message received locally; it was not sent or stored." : "Message saved for the Golden Capital support team to review.",
    });
  };

  if (view === "dashboard" && identity) {
    return <Dashboard identity={identity} plans={plans} notice={notice} onDismissNotice={() => setNotice(null)} onHome={() => setView("home")} onSignOut={signOut} onNotice={setNotice} />;
  }

  return (
    <div className="site-shell">
      {demoMode && <div className="demo-ribbon"><span className="demo-dot" /> DEMO ENVIRONMENT <span>Sample data only — no real accounts, investments, or money movement.</span></div>}
      <header className="site-header">
        <a className="brand" href="#home" aria-label="Golden Capital home" onClick={() => setView("home")}>
          <span className="brand-mark">G</span><span>GOLDEN<span className="brand-light">CAPITAL</span></span>
        </a>
        <button className="mobile-menu-toggle" aria-label="Toggle navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}><Icon name={menuOpen ? "close" : "menu"} /></button>
        <nav className={menuOpen ? "main-nav open" : "main-nav"} aria-label="Main navigation">
          <a href="#about" onClick={() => setMenuOpen(false)}>Our approach</a>
          <a href="#plans" onClick={() => setMenuOpen(false)}>Investment options</a>
          <a href="#contact" onClick={() => setMenuOpen(false)}>Contact</a>
          {identity
            ? <button className="nav-login" onClick={() => { openDashboard(); setMenuOpen(false); }}>Dashboard</button>
            : <><button className="nav-login" onClick={() => { setAuthMode("login"); setMenuOpen(false); }}>Log in</button><button className="button button-dark nav-cta" onClick={() => { setAuthMode("register"); setMenuOpen(false); }}>Get started <Icon name="arrow" size={16} /></button></>}
        </nav>
      </header>

      {backendError && <div className="inline-alert" role="status">{backendError} <button onClick={() => setBackendError("")} aria-label="Dismiss">×</button></div>}

      <main>
        <section className="hero" id="home">
          <div className="hero-grid">
            <div className="hero-copy">
              <p className="eyebrow"><span className="eyebrow-line" /> A more considered way to invest</p>
              <h1>Build Your Wealth.<br /><span>Secure Your Future.</span></h1>
              <p className="hero-lede">A clear, thoughtful approach to investing — built around your goals, your timeline, and the long view.</p>
              <div className="hero-actions">
                <button className="button button-gold" onClick={() => identity ? openDashboard() : setAuthMode("register")}>Explore your options <Icon name="arrow" size={17} /></button>
                <a className="text-link light-link" href="#about">Discover our approach <span>↓</span></a>
              </div>
              <div className="hero-note"><Icon name="shield" size={17} /> Investing involves risk. The value of investments can go down as well as up.</div>
            </div>
            <div className="hero-visual" aria-label="Illustration of long-term portfolio growth">
              <div className="orbit orbit-one" /><div className="orbit orbit-two" />
              <div className="visual-caption"><span className="caption-dot" /> THE LONG VIEW</div>
              <div className="chart-card">
                <div className="chart-card-head"><span>Steady by design</span><span className="chart-period">ILLUSTRATION</span></div>
                <svg className="hero-chart" viewBox="0 0 480 210" role="img" aria-label="Illustrative, non-predictive chart">
                  <defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#d0a84a" stopOpacity=".24" /><stop offset="100%" stopColor="#d0a84a" stopOpacity="0" /></linearGradient></defs>
                  <path className="chart-fill" d="M5 174 C36 165 44 156 70 162 S113 149 137 151 S178 120 207 132 S246 99 274 111 S310 87 337 92 S378 59 398 69 S441 38 475 22 L475 210 L5 210Z" />
                  <path className="chart-line" d="M5 174 C36 165 44 156 70 162 S113 149 137 151 S178 120 207 132 S246 99 274 111 S310 87 337 92 S378 59 398 69 S441 38 475 22" />
                  <path className="chart-gridline" d="M0 54H480M0 108H480M0 162H480" />
                  <circle cx="475" cy="22" r="5" fill="#d0a84a" stroke="#131310" strokeWidth="3" />
                </svg>
                <div className="chart-labels"><span>Illustrative only</span><span>Not a forecast</span></div>
              </div>
              <div className="visual-stamp"><span className="stamp-star">✳</span><span>TIME<br />IN THE<br />MARKET</span></div>
              <div className="visual-bottom-note">Patient capital. Purposeful decisions.</div>
            </div>
          </div>
          <div className="hero-bottom">
            <span>INDEPENDENT THINKING</span><span>LONG-TERM PERSPECTIVE</span><span>TRANSPARENT BY DESIGN</span>
          </div>
        </section>

        <section className="intro-section section-wrap">
          <div className="intro-label"><span>01</span> A different perspective</div>
          <div className="intro-copy">
            <h2>Good investing starts with <em>clarity.</em></h2>
            <p>Markets move. Headlines change. A considered plan can help you focus on what matters: your goals, your time horizon, and the risks you are willing to take.</p>
            <div className="mission-vision">
              <article><span>Our mission</span><p>Make long-term investing easier to understand, with clear options and honest conversations about risk.</p></article>
              <article><span>Our vision</span><p>A future where more people can make informed financial decisions with confidence and perspective.</p></article>
            </div>
          </div>
        </section>

        <section className="plans-section section-wrap" id="plans">
          <div className="section-heading">
            <div><p className="eyebrow dark-eyebrow"><span className="eyebrow-line" /> Investment options</p><h2>Choose with <em>intention.</em></h2></div>
            <p className="section-aside">Options for different goals and risk tolerances. Returns are never guaranteed; you may get back less than you invest.</p>
          </div>
          <div className="plan-grid">
            {plans.map((plan, index) => <PlanCard key={plan.id} plan={plan} index={index} onSelect={() => { if (identity) openDashboard(); else setAuthMode("register"); }} />)}
          </div>
          <p className="disclosure"><Icon name="shield" size={16} /> These descriptions are illustrative, not personal financial advice. Investment products, returns, fees, and eligibility have not been independently verified.</p>
        </section>

        <section className="approach-section" id="about">
          <div className="section-wrap approach-inner">
            <div className="approach-title">
              <p className="eyebrow"><span className="eyebrow-line" /> Our philosophy</p>
              <h2>Steady thinking<br />for a changing <em>world.</em></h2>
              <p>We believe a strong financial future is built with patience, perspective, and a plan that makes sense for you.</p>
              <button className="button button-gold" onClick={() => identity ? openDashboard() : setAuthMode("register")}>Start a conversation <Icon name="arrow" size={16} /></button>
            </div>
            <div className="principle-list">
              <Principle number="01" title="Start with your goals" text="A meaningful plan begins with what you are working toward — and when." icon="spark" />
              <Principle number="02" title="Understand the trade-offs" text="Every investment carries risk. We make the important details easier to see." icon="chart" />
              <Principle number="03" title="Think beyond the moment" text="Long-term decisions deserve context, discipline, and room to adapt." icon="clock" />
            </div>
          </div>
        </section>

        <section className="values-section section-wrap">
          <div className="values-top">
            <div className="intro-label"><span>02</span> How we work</div>
            <h2>Confidence comes from<br />knowing <em>what you own.</em></h2>
          </div>
          <div className="value-grid">
            <ValueCard title="Plain-language updates" text="Clear information on activity, fees, and the risks behind each option." icon="layers" />
            <ValueCard title="Designed for real life" text="Tools that help you review your goals and keep your records in one place." icon="wallet" />
            <ValueCard title="No easy promises" text="We will never promise a return or suggest that investing is risk-free." icon="shield" />
          </div>
        </section>

        <section className="contact-section" id="contact">
          <div className="section-wrap contact-inner">
            <div className="contact-copy">
              <p className="eyebrow"><span className="eyebrow-line" /> Get in touch</p>
              <h2>Questions are a<br /><em>good place to start.</em></h2>
              <p>Send our team a note and we’ll be in touch. Please don’t include account numbers, passwords, or sensitive financial information.</p>
              <a className="contact-email" href="mailto:support@goldencapital.com"><Icon name="mail" size={17} /> support@goldencapital.com</a>
            </div>
            <form className="contact-form" onSubmit={submitContact}>
              <label>Your name<input name="name" required maxLength={100} placeholder="Name" /></label>
              <label>Email address<input name="email" type="email" required maxLength={254} placeholder="you@example.com" /></label>
              <label>How can we help?<textarea name="message" rows={4} required maxLength={2000} placeholder="Tell us a little about your question..." /></label>
              <button className="button button-gold" type="submit">Send message <Icon name="arrow" size={16} /></button>
              <p className="form-note">Never include passwords or sensitive payment details.</p>
            </form>
          </div>
        </section>
      </main>
      <footer className="site-footer">
        <a className="brand footer-brand" href="#home"><span className="brand-mark">G</span><span>GOLDEN<span className="brand-light">CAPITAL</span></span></a>
        <p>Build your wealth. Secure your future.</p>
        <span className="footer-legal">© {new Date().getFullYear()} Golden Capital · Investing involves risk; returns are not guaranteed.</span>
        <button className="footer-login" onClick={() => identity ? openDashboard() : setAuthMode("login")}>{identity ? "Dashboard" : "Client login"} <Icon name="arrow" size={14} /></button>
      </footer>

      {notice && <Toast notice={notice} onClose={() => setNotice(null)} />}
      {authMode && <AuthModal mode={authMode} error={authError} onMode={setAuthMode} onClose={() => { setAuthMode(null); setAuthError(""); }} onSubmit={handleAuth} onDemo={enterDemo} />}
    </div>
  );
}

function PlanCard({ plan, index, onSelect }: { plan: Plan; index: number; onSelect: () => void }) {
  return (
    <article className={`plan-card plan-card-${index + 1}`}>
      <div className="plan-top"><span className="plan-index">0{index + 1}</span><span className={`risk-pill risk-${plan.risk.toLowerCase().replace(" ", "-")}`}>{plan.risk} risk</span></div>
      <div className="plan-content"><h3>{plan.name}</h3><p>{plan.description}</p></div>
      <div className="plan-facts">
        <div><span>Minimum</span><strong>{money(plan.minimum)}</strong></div>
        <div><span>Time horizon</span><strong>{plan.duration}</strong></div>
        <div><span>Return profile</span><strong className="plan-return">{plan.return_summary}</strong></div>
      </div>
      <button className="plan-action" onClick={onSelect}>Explore this option <Icon name="arrow" size={16} /></button>
    </article>
  );
}

function Principle({ number, title, text, icon }: { number: string; title: string; text: string; icon: string }) {
  return <article className="principle"><span className="principle-number">{number}</span><div className="principle-icon"><Icon name={icon} size={20} /></div><div><h3>{title}</h3><p>{text}</p></div><span className="principle-rule" /></article>;
}

function ValueCard({ title, text, icon }: { title: string; text: string; icon: string }) {
  return <article className="value-card"><div className="value-icon"><Icon name={icon} size={22} /></div><h3>{title}</h3><p>{text}</p></article>;
}

function AuthModal({ mode, error, onMode, onClose, onSubmit, onDemo }: {
  mode: AuthMode;
  error: string;
  onMode: (mode: AuthMode) => void;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onDemo: (role?: "customer" | "admin") => void;
}) {
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => closeButton.current?.focus(), []);
  return (
    <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title" onKeyDown={event => { if (event.key === "Escape") onClose(); }}>
        <button ref={closeButton} className="modal-close" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        <div className="modal-mark">G</div>
        <p className="eyebrow dark-eyebrow"><span className="eyebrow-line" /> Golden Capital</p>
        <h2 id="auth-title">{mode === "register" ? "Begin with a clear plan." : "Welcome back."}</h2>
        <p className="modal-subtitle">{mode === "register" ? "Create your account to explore the dashboard." : "Sign in to review your account activity."}</p>
        {demoMode && <div className="demo-modal-note"><strong>Demo mode</strong> — forms below create a temporary sample session only. Nothing is stored.</div>}
        <form className="auth-form" onSubmit={onSubmit}>
          {mode === "register" && <label>Full name<input name="name" required minLength={2} maxLength={100} autoComplete="name" placeholder="Your name" /></label>}
          <label>Email address<input name="email" type="email" required autoComplete="email" placeholder="you@example.com" /></label>
          <label>Password<input name="password" type="password" required minLength={8} maxLength={128} autoComplete={mode === "register" ? "new-password" : "current-password"} placeholder="At least 8 characters" /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-dark auth-submit" type="submit">{mode === "register" ? "Create account" : "Log in"} <Icon name="arrow" size={16} /></button>
        </form>
        {demoMode && <div className="demo-shortcuts"><span>Skip the form:</span><button onClick={() => onDemo("customer")}>View demo account</button><button onClick={() => onDemo("admin")}>View demo admin</button></div>}
        <p className="auth-switch">{mode === "register" ? "Already have an account?" : "New to Golden Capital?"} <button onClick={() => onMode(mode === "register" ? "login" : "register")}>{mode === "register" ? "Log in" : "Create account"}</button></p>
        <p className="auth-disclaimer">Investments may lose value. No investment return is guaranteed.</p>
      </section>
    </div>
  );
}

function Dashboard({ identity, plans, notice, onDismissNotice, onHome, onSignOut, onNotice }: {
  identity: Identity;
  plans: Plan[];
  notice: Notice | null;
  onDismissNotice: () => void;
  onHome: () => void;
  onSignOut: () => void;
  onNotice: (notice: Notice) => void;
}) {
  const [tab, setTab] = useState<DashboardTab>("overview");
  const [activity, setActivity] = useState<RequestRecord[]>(identity.demo ? (identity.role === "admin" ? demoAdminRequests : demoActivity) : []);
  const [users, setUsers] = useState<ProfileRecord[]>(identity.demo && identity.role === "admin" ? demoUsers : []);
  const [messages, setMessages] = useState<ContactMessage[]>(identity.demo && identity.role === "admin" ? demoMessages : []);
  const [dashboardPlans, setDashboardPlans] = useState<Plan[]>(plans);
  const [loading, setLoading] = useState(!identity.demo);

  useEffect(() => {
    const client = supabase;
    if (!client || identity.demo) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      const [deposits, withdrawals, investments] = await Promise.all([
        client.from("deposit_requests").select("id,user_id,amount,status,created_at").eq("user_id", identity.id).order("created_at", { ascending: false }),
        client.from("withdrawal_requests").select("id,user_id,amount,status,created_at").eq("user_id", identity.id).order("created_at", { ascending: false }),
        client.from("investment_requests").select("id,user_id,plan_id,amount,status,created_at").eq("user_id", identity.id).order("created_at", { ascending: false }),
      ]);
      const error = deposits.error ?? withdrawals.error ?? investments.error;
      if (error) {
        onNotice({ kind: "error", message: `Could not load account activity: ${error.message}` });
      } else if (active) {
        const rows: RequestRecord[] = [
          ...(deposits.data ?? []).map(row => ({ ...row, kind: "Deposit" as const, label: "Deposit request" })),
          ...(withdrawals.data ?? []).map(row => ({ ...row, kind: "Withdrawal" as const, label: "Withdrawal request" })),
          ...(investments.data ?? []).map(row => ({ ...row, kind: "Investment" as const, label: `${plans.find(plan => plan.id === row.plan_id)?.name ?? "Investment"} request` })),
        ];
        setActivity(rows.sort((a, b) => b.created_at.localeCompare(a.created_at)));
      }
      if (identity.role === "admin") {
        const [profileRows, depositRows, withdrawalRows, investmentRows, planRows, messageRows] = await Promise.all([
          client.from("profiles").select("id,email,full_name,status").order("created_at", { ascending: false }),
          client.from("deposit_requests").select("id,user_id,amount,status,created_at").order("created_at", { ascending: false }),
          client.from("withdrawal_requests").select("id,user_id,amount,status,created_at").order("created_at", { ascending: false }),
          client.from("investment_requests").select("id,user_id,plan_id,amount,status,created_at").order("created_at", { ascending: false }),
          client.from("investment_plans").select("id,name,description,minimum,duration,risk,return_summary").order("minimum"),
          client.from("contact_messages").select("id,name,email,message,created_at").order("created_at", { ascending: false }),
        ]);
        const adminError = profileRows.error ?? depositRows.error ?? withdrawalRows.error ?? investmentRows.error ?? planRows.error ?? messageRows.error;
        if (adminError) onNotice({ kind: "error", message: `Admin data could not be loaded: ${adminError.message}` });
        else if (active) {
          setUsers((profileRows.data ?? []) as ProfileRecord[]);
          setActivity([
            ...(depositRows.data ?? []).map(row => ({ ...row, kind: "Deposit" as const, label: "Deposit request" })),
            ...(withdrawalRows.data ?? []).map(row => ({ ...row, kind: "Withdrawal" as const, label: "Withdrawal request" })),
            ...(investmentRows.data ?? []).map(row => ({ ...row, kind: "Investment" as const, label: `${plans.find(plan => plan.id === row.plan_id)?.name ?? "Investment"} request` })),
          ].sort((a, b) => b.created_at.localeCompare(a.created_at)));
          if (planRows.data) setDashboardPlans(planRows.data as Plan[]);
          if (messageRows.data) setMessages(messageRows.data as ContactMessage[]);
        }
      }
      if (active) setLoading(false);
    };
    void load();
    return () => { active = false; };
  }, [identity, onNotice, plans]);

  const updateRequest = async (row: RequestRecord, status: "approved" | "rejected") => {
    if (!identity.demo && supabase) {
      const table = row.kind === "Deposit" ? "deposit_requests" : row.kind === "Withdrawal" ? "withdrawal_requests" : "investment_requests";
      const { error } = await supabase.from(table).update({ status }).eq("id", row.id);
      if (error) {
        onNotice({ kind: "error", message: `Request could not be updated: ${error.message}` });
        return;
      }
    }
    setActivity(current => current.map(item => item.id === row.id ? { ...item, status } : item));
    onNotice({ kind: "success", message: `Request marked ${status}. This changes the request status only; it does not move funds.` });
  };

  const setUserStatus = async (user: ProfileRecord) => {
    const next = user.status === "active" ? "suspended" : "active";
    if (!identity.demo && supabase) {
      const { error } = await supabase.from("profiles").update({ status: next }).eq("id", user.id);
      if (error) {
        onNotice({ kind: "error", message: `Account status could not be updated: ${error.message}` });
        return;
      }
    }
    setUsers(current => current.map(item => item.id === user.id ? { ...item, status: next } : item));
    onNotice({ kind: "success", message: `User account ${next === "active" ? "enabled" : "suspended"}.` });
  };

  const createPlan = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const plan = {
      name: String(form.get("name") ?? "").trim(),
      description: String(form.get("description") ?? "").trim(),
      minimum: Number(form.get("minimum")),
      duration: String(form.get("duration") ?? "").trim(),
      risk: String(form.get("risk") ?? "High") as Plan["risk"],
      return_summary: String(form.get("return_summary") ?? "").trim(),
    };
    if (!plan.name || !plan.description || plan.minimum <= 0 || !plan.duration || !plan.return_summary) {
      onNotice({ kind: "error", message: "Complete each plan field with a valid value." });
      return;
    }
    if (!identity.demo && supabase) {
      const { data, error } = await supabase.from("investment_plans").insert(plan).select("id,name,description,minimum,duration,risk,return_summary").single();
      if (error) {
        onNotice({ kind: "error", message: `Investment option could not be created: ${error.message}` });
        return;
      }
      setDashboardPlans(current => [...current, data as Plan]);
    } else {
      setDashboardPlans(current => [...current, { ...plan, id: `demo-plan-${Date.now()}` }]);
    }
    formElement.reset();
    onNotice({ kind: "success", message: "Investment option added." });
  };

  const deletePlan = async (plan: Plan) => {
    if (!identity.demo && supabase) {
      const { error } = await supabase.from("investment_plans").delete().eq("id", plan.id);
      if (error) {
        onNotice({ kind: "error", message: `Investment option could not be removed: ${error.message}` });
        return;
      }
    }
    setDashboardPlans(current => current.filter(item => item.id !== plan.id));
    onNotice({ kind: "success", message: "Investment option removed." });
  };

  const summary = useMemo(() => ({
    invested: identity.demo && identity.role !== "admin" ? 8750 : 0,
    pending: activity.filter(row => row.status === "pending").length,
  }), [activity, identity.demo, identity.role]);

  return (
    <div className="dashboard-shell">
      <aside className="dashboard-sidebar">
        <a className="brand dashboard-brand" href="#" onClick={event => { event.preventDefault(); onHome(); }}><span className="brand-mark">G</span><span>GOLDEN<span className="brand-light">CAPITAL</span></span></a>
        <div className="sidebar-label">WORKSPACE</div>
        <button className={tab === "overview" ? "sidebar-link active" : "sidebar-link"} onClick={() => setTab("overview")}><Icon name="chart" size={18} /> Overview</button>
        <button className={tab === "activity" ? "sidebar-link active" : "sidebar-link"} onClick={() => setTab("activity")}><Icon name="clock" size={18} /> Activity</button>
        {identity.role === "admin" && <><div className="sidebar-label admin-label">ADMINISTRATION</div><button className={tab === "admin" ? "sidebar-link active" : "sidebar-link"} onClick={() => setTab("admin")}><Icon name="layers" size={18} /> Manage platform</button></>}
        <div className="sidebar-spacer" />
        <div className="sidebar-user"><span className="avatar">{identity.name.slice(0, 1).toUpperCase()}</span><div><strong>{identity.name}</strong><span>{identity.role === "admin" ? "Administrator" : "Investor"}</span></div></div>
        <button className="sidebar-link signout-link" onClick={onSignOut}><Icon name="logout" size={18} /> Sign out</button>
      </aside>
      <main className="dashboard-main">
        <header className="dashboard-topbar"><div><span className="breadcrumb">Workspace / </span><strong>{tab === "overview" ? "Overview" : tab === "activity" ? "Activity" : "Platform management"}</strong></div><button className="button button-outline small-button" onClick={onHome}>View website <Icon name="arrow" size={15} /></button></header>
        {identity.demo && <div className="dashboard-demo"><span className="demo-dot" /> DEMO ACCOUNT <span>All balances and activity below are sample records. They are not real funds or transactions.</span></div>}
        {loading && <div className="loading-state">Loading your secure account data…</div>}
        {!loading && tab === "overview" && <>
          <div className="dashboard-heading"><div><p className="eyebrow dark-eyebrow"><span className="eyebrow-line" /> YOUR ACCOUNT</p><h1>Good to see you, {identity.name.split(" ")[0]}.</h1><p>Here’s a clear view of your account and recent activity.</p></div></div>
          {!identity.demo && <div className="live-data-note"><Icon name="shield" size={18} /><div><strong>Request dashboard only</strong><span>No payment processor or investment custody is connected. These records do not represent a cash balance or executed trades.</span></div></div>}
          <div className="account-grid">
            <article className="account-card balance-card"><div className="account-card-head"><span>{identity.demo ? "Illustrative portfolio value" : "Live balance"}</span><span className="card-icon"><Icon name="wallet" size={18} /></span></div><strong className="balance-number">{identity.demo && identity.role !== "admin" ? money(12_480) : identity.demo ? money(0) : "—"}</strong><span className="balance-foot">{identity.demo ? "Sample balance · Demo only" : "Unavailable · No live custodian connected"}</span></article>
            <article className="account-card"><div className="account-card-head"><span>Invested to date</span><span className="card-icon"><Icon name="layers" size={18} /></span></div><strong className="account-stat">{money(summary.invested)}</strong><span className="balance-foot">{identity.demo ? "Sample record" : "Requests only; not invested"}</span></article>
            <article className="account-card"><div className="account-card-head"><span>Pending requests</span><span className="card-icon"><Icon name="clock" size={18} /></span></div><strong className="account-stat">{summary.pending}</strong><span className="balance-foot">Awaiting review</span></article>
          </div>
          <div className="dashboard-actions">
            <RequestForm kind="deposit" identity={identity} plans={dashboardPlans} onComplete={record => { setActivity(current => [record, ...current]); onNotice({ kind: "success", message: identity.demo ? "Demo deposit request added. No money was transferred." : "Deposit request submitted. No money was transferred." }); }} onNotice={onNotice} />
            <RequestForm kind="withdrawal" identity={identity} plans={dashboardPlans} onComplete={record => { setActivity(current => [record, ...current]); onNotice({ kind: "success", message: identity.demo ? "Demo withdrawal request added. No money was transferred." : "Withdrawal request submitted. No money was transferred." }); }} onNotice={onNotice} />
            <RequestForm kind="investment" identity={identity} plans={dashboardPlans} onComplete={record => { setActivity(current => [record, ...current]); onNotice({ kind: "success", message: identity.demo ? "Demo investment request added. No money was invested." : "Investment request submitted. No trade was placed." }); }} onNotice={onNotice} />
          </div>
          <section className="dashboard-panel"><div className="panel-heading"><div><h2>Recent activity</h2><p>Requests and illustrative sample records</p></div><button className="panel-link" onClick={() => setTab("activity")}>View all <Icon name="arrow" size={15} /></button></div><ActivityTable rows={activity.slice(0, 4)} /></section>
        </>}
        {!loading && tab === "activity" && <section className="dashboard-panel activity-page"><div className="panel-heading"><div><h1>Account activity</h1><p>Investment, deposit, and withdrawal request history.</p></div></div><ActivityTable rows={activity} /></section>}
        {!loading && tab === "admin" && identity.role === "admin" && <AdminPanel users={users} requests={activity} plans={dashboardPlans} messages={messages} onRequest={updateRequest} onUserStatus={setUserStatus} onCreatePlan={createPlan} onDeletePlan={deletePlan} />}
        <footer className="dashboard-footer">Golden Capital · All investment requests are subject to review. Demo data is not real.</footer>
      </main>
      {notice && <Toast notice={notice} onClose={onDismissNotice} />}
    </div>
  );
}

function RequestForm({ kind, identity, plans, onComplete, onNotice }: {
  kind: "deposit" | "withdrawal" | "investment";
  identity: Identity;
  plans: Plan[];
  onComplete: (record: RequestRecord) => void;
  onNotice: (notice: Notice) => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [planId, setPlanId] = useState(plans[0]?.id ?? "");
  const isDeposit = kind === "deposit";
  const isInvestment = kind === "investment";
  useEffect(() => {
    if (!plans.some(plan => plan.id === planId)) setPlanId(plans[0]?.id ?? "");
  }, [planId, plans]);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const amount = Number(form.get("amount"));
    const method = String(form.get("method") ?? "");
    const plan = plans.find(item => item.id === String(form.get("plan_id")));
    if (!Number.isFinite(amount) || amount <= 0) {
      onNotice({ kind: "error", message: "Enter an amount greater than zero." });
      return;
    }
    if ((isDeposit || isInvestment) && !plan) {
      onNotice({ kind: "error", message: "Choose an available investment option before submitting." });
      return;
    }
    if ((isDeposit || isInvestment) && plan && amount < plan.minimum) {
      onNotice({ kind: "error", message: `The selected option shows a minimum of ${money(plan.minimum)}. This is illustrative; no funds will be moved.` });
      return;
    }
    setBusy(true);
    const client = supabase;
    if (!identity.demo && client) {
      let record: RequestRecord;
      if (isDeposit) {
        if (!plan) {
          setBusy(false);
          onNotice({ kind: "error", message: "Choose an available investment option before submitting." });
          return;
        }
        const { data, error } = await client.from("deposit_requests").insert({ user_id: identity.id, amount, method, plan_id: plan.id }).select("id,user_id,amount,created_at").single();
        if (error) {
          setBusy(false);
          onNotice({ kind: "error", message: `Request could not be submitted: ${error.message}` });
          return;
        }
        record = { ...data, status: "pending", kind: "Deposit", label: "Deposit request" };
      } else if (isInvestment) {
        if (!plan) {
          setBusy(false);
          onNotice({ kind: "error", message: "Choose an available investment option before submitting." });
          return;
        }
        const { data, error } = await client.from("investment_requests").insert({ user_id: identity.id, amount, plan_id: plan.id }).select("id,user_id,amount,created_at").single();
        if (error) {
          setBusy(false);
          onNotice({ kind: "error", message: `Request could not be submitted: ${error.message}` });
          return;
        }
        record = { ...data, status: "pending", kind: "Investment", label: `${plan.name} request` };
      } else {
        const { data, error } = await client.from("withdrawal_requests").insert({ user_id: identity.id, amount, payout_method: method }).select("id,user_id,amount,created_at").single();
        if (error) {
          setBusy(false);
          onNotice({ kind: "error", message: `Request could not be submitted: ${error.message}` });
          return;
        }
        record = { ...data, status: "pending", kind: "Withdrawal", label: "Withdrawal request" };
      }
      setBusy(false);
      onComplete(record);
    } else {
      const record: RequestRecord = {
        id: `DEMO-${Date.now()}`,
        user_id: identity.id,
        amount,
        status: "pending",
        created_at: new Date().toISOString(),
        kind: isDeposit ? "Deposit" : isInvestment ? "Investment" : "Withdrawal",
        label: isDeposit ? "Demo deposit request" : isInvestment ? `Demo ${plan?.name ?? "investment"} request` : "Demo withdrawal request",
      };
      setBusy(false);
      onComplete(record);
    }
    formElement.reset();
    setOpen(false);
  };
  return (
    <article className="request-card">
      <div className="request-card-icon"><Icon name={isDeposit ? "plus" : isInvestment ? "chart" : "arrow"} size={20} /></div>
      <div className="request-card-copy"><h3>{isDeposit ? "Deposit request" : isInvestment ? "Investment request" : "Withdrawal request"}</h3><p>{isDeposit ? "Record a deposit intention for review." : isInvestment ? "Register an option for review; no trade will be placed." : "Submit a withdrawal request for review."}</p><small>No funds are moved by this app.</small></div>
      <button className="button button-outline request-button" onClick={() => setOpen(!open)}>{open ? "Cancel" : isDeposit ? "Add request" : isInvestment ? "Explore options" : "Request withdrawal"}</button>
      {open && <form className="request-form" onSubmit={submit}>
        <label>Amount (USD)<input name="amount" type="number" min="1" max="1000000" step="1" required placeholder="500" /></label>
        {(isDeposit || isInvestment) && <label>Intended option<select name="plan_id" value={planId} onChange={event => setPlanId(event.target.value)}>{plans.map(plan => <option key={plan.id} value={plan.id}>{plan.name} · min. {money(plan.minimum)}</option>)}</select></label>}
        {isDeposit ? <label>Intended method (not connected)<select name="method" required><option value="Bank transfer">Bank transfer — not connected</option><option value="Card">Card — not connected</option><option value="Other">Other — not connected</option></select></label> : !isInvestment && <label>Preferred payout method<select name="method" required><option value="Bank transfer">Bank transfer</option><option value="Original payment method">Original payment method</option></select></label>}
        <p className="request-warning">Submitting records a request only. Do not send funds or account credentials.</p>
        <button className="button button-dark" type="submit" disabled={busy}>{busy ? "Submitting…" : "Submit request"} <Icon name="arrow" size={15} /></button>
      </form>}
    </article>
  );
}

function AdminPanel({ users, requests, plans, messages, onRequest, onUserStatus, onCreatePlan, onDeletePlan }: {
  users: ProfileRecord[];
  requests: RequestRecord[];
  plans: Plan[];
  messages: ContactMessage[];
  onRequest: (row: RequestRecord, status: "approved" | "rejected") => void;
  onUserStatus: (user: ProfileRecord) => void;
  onCreatePlan: (event: FormEvent<HTMLFormElement>) => void;
  onDeletePlan: (plan: Plan) => void;
}) {
  const [section, setSection] = useState<"requests" | "users" | "plans" | "messages">("requests");
  return (
    <div className="admin-page">
      <div className="dashboard-heading"><div><p className="eyebrow dark-eyebrow"><span className="eyebrow-line" /> ADMINISTRATION</p><h1>Platform management</h1><p>Review accounts, requests, and investment options.</p></div><span className="admin-access"><Icon name="shield" size={16} /> Admin access</span></div>
      <div className="live-data-note admin-warning"><Icon name="shield" size={18} /><div><strong>Request controls only</strong><span>Approving a request changes its status; it does not authorize or execute a financial transaction.</span></div></div>
      <div className="admin-tabs" role="tablist"><button role="tab" aria-selected={section === "requests"} className={section === "requests" ? "selected" : ""} onClick={() => setSection("requests")}>Requests <span>{requests.length}</span></button><button role="tab" aria-selected={section === "users"} className={section === "users" ? "selected" : ""} onClick={() => setSection("users")}>Users <span>{users.length}</span></button><button role="tab" aria-selected={section === "plans"} className={section === "plans" ? "selected" : ""} onClick={() => setSection("plans")}>Investment options <span>{plans.length}</span></button><button role="tab" aria-selected={section === "messages"} className={section === "messages" ? "selected" : ""} onClick={() => setSection("messages")}>Messages <span>{messages.length}</span></button></div>
      {section === "requests" && <section className="dashboard-panel admin-panel"><div className="panel-heading"><div><h2>All requests</h2><p>Demo items are clearly labeled; live records are requests, not transfers.</p></div></div><ActivityTable rows={requests} admin onUpdate={onRequest} /></section>}
      {section === "users" && <section className="dashboard-panel admin-panel"><div className="panel-heading"><div><h2>User accounts</h2><p>Review account access and status.</p></div></div><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Account</th><th>Email</th><th>Status</th><th>Access</th></tr></thead><tbody>{users.map(user => <tr key={user.id}><td>{user.full_name || "Investor"}</td><td>{user.email}</td><td><StatusBadge status={user.status} /></td><td><button className="table-action" onClick={() => onUserStatus(user)}>{user.status === "active" ? "Suspend" : "Enable"}</button></td></tr>)}</tbody></table>{users.length === 0 && <p className="empty-state">No user records are available.</p>}</div></section>}
      {section === "messages" && <section className="dashboard-panel admin-panel"><div className="panel-heading"><div><h2>Support messages</h2><p>Messages submitted through the public contact form.</p></div></div><div className="admin-table-wrap"><table className="admin-table messages-table"><thead><tr><th>Received</th><th>From</th><th>Email</th><th>Message</th></tr></thead><tbody>{messages.map(message => <tr key={message.id}><td>{new Date(message.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</td><td>{message.name}</td><td><a href={`mailto:${encodeURIComponent(message.email)}`}>{message.email}</a></td><td className="message-body">{message.message}</td></tr>)}</tbody></table>{messages.length === 0 && <p className="empty-state">No contact messages yet.</p>}</div></section>}
      {section === "plans" && <section className="dashboard-panel admin-panel"><div className="panel-heading"><div><h2>Investment options</h2><p>Keep risk and return language factual; never state or imply guaranteed returns.</p></div></div><form className="plan-admin-form" onSubmit={onCreatePlan}><label>Plan name<input name="name" required maxLength={80} placeholder="Long-term portfolio" /></label><label>Minimum (USD)<input name="minimum" type="number" min="1" required /></label><label>Duration<input name="duration" required maxLength={80} placeholder="5+ years" /></label><label>Risk<select name="risk"><option>Moderate</option><option>High</option><option>Very high</option></select></label><label>Return profile<input name="return_summary" required maxLength={120} placeholder="Variable; no return is promised" /></label><label className="plan-description-field">Description<input name="description" required maxLength={240} placeholder="A clear explanation of the investment approach" /></label><button className="button button-dark" type="submit">Add option <Icon name="plus" size={15} /></button></form><div className="admin-plan-list">{plans.map(plan => <div className="admin-plan-row" key={plan.id}><div><strong>{plan.name}</strong><span>{money(plan.minimum)} minimum · {plan.risk} risk · {plan.return_summary}</span></div><button className="table-action danger-action" onClick={() => onDeletePlan(plan)}>Remove</button></div>)}</div></section>}
    </div>
  );
}

function ActivityTable({ rows, admin = false, onUpdate }: { rows: RequestRecord[]; admin?: boolean; onUpdate?: (row: RequestRecord, status: "approved" | "rejected") => void }) {
  if (!rows.length) return <div className="empty-state">No activity yet. Any future request will appear here.</div>;
  return <div className="activity-table-wrap"><table className="activity-table"><thead><tr>{admin && <th>Type</th>}{admin && <th>Account</th>}<th>Description</th><th>Date</th><th>Amount</th><th>Status</th>{admin && <th>Action</th>}</tr></thead><tbody>{rows.map(row => <tr key={row.id}>{admin && <td>{row.kind ?? "Request"}</td>}{admin && <td className="request-user">{row.user_id.startsWith("demo") ? "Demo account" : `${row.user_id.slice(0, 8)}…`}</td>}<td className="activity-name">{row.label ?? `${row.kind ?? "Account"} request`}{row.id.startsWith("GC-") || row.id.startsWith("DEMO-") ? <span className="demo-record">DEMO</span> : null}</td><td>{new Date(row.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</td><td className="activity-amount">{money(row.amount)}</td><td><StatusBadge status={row.status} /></td>{admin && <td>{row.status === "pending" ? <div className="request-actions"><button className="table-action" onClick={() => onUpdate?.(row, "approved")}>Mark approved</button><button className="table-action danger-action" onClick={() => onUpdate?.(row, "rejected")}>Reject</button></div> : <span className="muted-cell">—</span>}</td>}</tr>)}</tbody></table></div>;
}

function StatusBadge({ status }: { status: string }) {
  return <span className={`status-badge status-${status}`}>{status}</span>;
}

function Toast({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  return <div className={`toast toast-${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"}><span>{notice.kind === "success" ? <Icon name="check" size={18} /> : <Icon name="shield" size={18} />}</span><p>{notice.message}</p><button onClick={onClose} aria-label="Dismiss notification"><Icon name="close" size={17} /></button></div>;
}

export default App;
