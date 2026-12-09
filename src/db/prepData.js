// Curated structured study notebooks, 3-tab syllabi, quick notes & resources across all streams
// Inspired by clean notebook progressive disclosure for cross-department student preparation

const PREP_STEPS = [
  {
    step: "01",
    title: "Pick Your Stream & Focus Mode",
    description: "Select your discipline or exam track in the top Focus ribbon so distractions disappear.",
    url: "/exams",
    cta: "Select Focus Track",
  },
  {
    step: "02",
    title: "Follow a Structured Syllabus",
    description: "Work unit by unit inside a subject notebook and tick off completed concepts.",
    url: "/prep/dsa",
    cta: "Open DSA Notebook",
  },
  {
    step: "03",
    title: "Revise Quick Notes Before Mocks",
    description: "Scan concise formula tables, edge cases, landmark articles & clinical criteria.",
    url: "/prep/core-cs",
    cta: "Read Quick Notes",
  },
  {
    step: "04",
    title: "Solve Daily Timed Drills",
    description: "Test active recall inside the Practice Arena and review weak areas in Plan Analyzer.",
    url: "/practice",
    cta: "Open Practice Arena",
  },
  {
    step: "05",
    title: "Plan Hours, Offers & Mentorship",
    description: "Build a dated week-by-week schedule in Prep Tools and book a 1st-free mentor review.",
    url: "/tools",
    cta: "Open Prep Tools",
  },
];

const PREP_PATHS = [
  {
    id: "path_early",
    badge: "Years 1–2",
    title: "Foundation Builders",
    summary: "Build strong fundamentals in programming, design grammar, economics, or core sciences before specialization.",
    url: "/prep/dsa",
    cta: "Start Foundation Notebook",
  },
  {
    id: "path_placement",
    badge: "Final Year",
    title: "Campus Placements & Tech Roles",
    summary: "Structured DSA, Core CS (OS/DBMS/SQL/CN), System Design & Resume readiness for SDE/Analyst offers.",
    url: "/prep/core-cs",
    cta: "Open Placement Prep",
  },
  {
    id: "path_finance",
    badge: "Commerce & MBA",
    title: "CA, CFA, CAT & Valuation Track",
    summary: "Accounting standards, DCF modeling, Corporate Finance, Quantitative DI/LR & IIM/CFA exam rigor.",
    url: "/prep/finance-ca-cfa",
    cta: "Open Finance Notebook",
  },
  {
    id: "path_public",
    badge: "Law & Civil",
    title: "UPSC, State PSC, CLAT & Judiciary",
    summary: "Constitutional Articles, GS Polity & Economy, legal reasoning passages & ethics case frameworks.",
    url: "/prep/law-upsc",
    cta: "Open Law & Civil Prep",
  },
  {
    id: "path_medical",
    badge: "Med & Psych",
    title: "NEET PG, USMLE & Clinical Psychology",
    summary: "High-yield clinical differentials, pharmacology, DSM/research stats & wellbeing pacing.",
    url: "/prep/medical-psych",
    cta: "Open Medical Notebook",
  },
  {
    id: "path_abroad",
    badge: "Global & PhD",
    title: "GRE, PhD JRF & Study Abroad",
    summary: "Statement of Purpose structuring, literature critique, supervisor outreach & scholarship timelines.",
    url: "/prep/phd-abroad",
    cta: "Open Global Research Track",
  },
];

const PREP_SUBJECTS = [
  {
    slug: "dsa",
    track: "tech",
    title: "Data Structures & Algorithms",
    shortLabel: "DSA Notebook",
    category: "Software & GATE",
    tagline: "Arrays to Graphs & Dynamic Programming organized by coding interview patterns.",
    sections: [
      {
        title: "Arrays, Hashing & Two Pointers",
        topics: [
          { id: "prep_dsa_1", title: "Time & Space Complexity + Asymptotic Bounds", meta: "Foundation" },
          { id: "prep_dsa_2", title: "Prefix Sums, Difference Arrays & Subarray Sum Equals K", meta: "Pattern" },
          { id: "prep_dsa_3", title: "Fixed & Variable Sliding Window Templates", meta: "Pattern" },
          { id: "prep_dsa_4", title: "Two Pointers on Sorted Arrays & Dutch National Flag", meta: "Pattern" },
        ],
      },
      {
        title: "Binary Search, Stacks, Heaps & Linked Lists",
        topics: [
          { id: "prep_dsa_5", title: "Binary Search on Monotonic Answer Spaces", meta: "Core" },
          { id: "prep_dsa_6", title: "Monotonic Stack & Next Greater Element Patterns", meta: "Core" },
          { id: "prep_dsa_7", title: "Priority Queue / Two-Heap Running Median", meta: "Core" },
          { id: "prep_dsa_8", title: "Fast/Slow Pointers, Reversal & LRU Cache Design", meta: "Interview Classic" },
        ],
      },
      {
        title: "Trees, Graphs & Dynamic Programming",
        topics: [
          { id: "prep_dsa_9", title: "DFS, BFS, LCA & Diameter in Binary Trees / BST", meta: "Core" },
          { id: "prep_dsa_10", title: "Topological Sort (Kahn's), Dijkstra & Union-Find (DSU)", meta: "Graphs" },
          { id: "prep_dsa_11", title: "1D / Grid / Knapsack DP State Transitions", meta: "DP" },
          { id: "prep_dsa_12", title: "LCS, Edit Distance & LIS (O(n log n))", meta: "DP" },
        ],
      },
    ],
    quickNotes: [
      {
        q: "When do I pick BFS vs Dijkstra vs Bellman-Ford vs Floyd-Warshall?",
        a: "Unweighted graph shortest path: BFS O(V+E). Non-negative edge weights: Dijkstra with Min-Heap O((V+E) log V). Negative edges or negative cycle detection: Bellman-Ford O(VE). All-pairs shortest path on dense graphs (N <= 400): Floyd-Warshall O(N^3).",
      },
      {
        q: "How to spot Binary Search on Answer in an unseen problem?",
        a: "Whenever the prompt asks to minimize the maximum (e.g., allocate pages, ship capacity within D days) or maximize the minimum (aggressive cows) over a feasible threshold range [low, high] where feasibility(x) is monotonic.",
      },
      {
        q: "Top-Down Memoization vs Bottom-Up Tabulation trade-offs",
        a: "Memoization only explores reachable states and is fast to derive from recursion, while Tabulation avoids recursion stack overflow and allows rolling-array O(N) space optimization.",
      },
    ],
    resources: [
      { title: "CSES Problem Set (Structured Classical Practice)", type: "Practice", pricing: "Free", url: "https://cses.fi/problemset/" },
      { title: "CodeChef Rated Practice & Starters", type: "Practice", pricing: "Free", url: "https://www.codechef.com/practice" },
      { title: "Striver / FreeCodeCamp DSA Playlist", type: "Video", pricing: "Free", url: "https://www.youtube.com/watch?v=8hly31xKli0" },
    ],
  },
  {
    slug: "core-cs",
    track: "tech",
    title: "Core CS — OS, DBMS, SQL & Networks",
    shortLabel: "Core CS",
    category: "Technical Interviews & GATE",
    tagline: "High-frequency computer fundamentals asked in both campus placements and GATE CS.",
    sections: [
      {
        title: "Operating Systems & Concurrency",
        topics: [
          { id: "prep_cs_1", title: "Processes vs Threads, Context Switch & CPU Scheduling", meta: "OS" },
          { id: "prep_cs_2", title: "Deadlock Coffman Conditions, Banker's & Mutex/Semaphores", meta: "OS" },
          { id: "prep_cs_3", title: "Virtual Memory, Paging, TLB Hit Ratio & Thrashing", meta: "OS" },
        ],
      },
      {
        title: "DBMS & SQL Query Mastery",
        topics: [
          { id: "prep_cs_4", title: "ACID Properties, MVCC & Isolation Levels", meta: "DBMS" },
          { id: "prep_cs_5", title: "Normalization (1NF–BCNF) & B+ Tree Indexing", meta: "DBMS" },
          { id: "prep_cs_6", title: "Window Functions (RANK, DENSE_RANK, LAG/LEAD) & CTEs", meta: "SQL" },
        ],
      },
      {
        title: "Computer Networks & HTTP",
        topics: [
          { id: "prep_cs_7", title: "TCP 3-Way Handshake, Flow Control vs Congestion Control", meta: "CN" },
          { id: "prep_cs_8", title: "DNS Resolution, TLS 1.3 Handshake & HTTP/2 Multiplexing", meta: "Web" },
        ],
      },
    ],
    quickNotes: [
      {
        q: "SQL Window Functions: ROW_NUMBER() vs RANK() vs DENSE_RANK()",
        a: "For scores [100, 100, 90]: ROW_NUMBER gives 1, 2, 3 (no ties); RANK gives 1, 1, 3 (skips gap); DENSE_RANK gives 1, 1, 2 (contiguous rank for Nth highest salary problems).",
      },
      {
        q: "Why do databases use B+ Trees instead of Hash Indexes or plain Binary Trees?",
        a: "B+ Trees minimize disk I/O with high branching factor, store all data pointers in sorted linked leaf nodes, and accelerate both exact lookups and range scans (BETWEEN, ORDER BY).",
      },
      {
        q: "Process vs Thread — what is shared and what stays private?",
        a: "Threads in the same process share code, heap data, and open file descriptors, whereas each thread maintains its own register set, program counter, and execution stack.",
      },
    ],
    resources: [
      { title: "NPTEL Operating Systems & DBMS Full Lectures", type: "Official", pricing: "Free", url: "https://nptel.ac.in/" },
      { title: "HackerRank SQL Domain Practice", type: "Practice", pricing: "Free", url: "https://www.hackerrank.com/domains/sql" },
    ],
  },
  {
    slug: "system-design",
    track: "tech",
    title: "System Design — HLD & Low-Level Design",
    shortLabel: "System Design",
    category: "Backend & Architecture",
    tagline: "Design scalable distributed systems, clean OOP schemas, caching & message queues.",
    sections: [
      {
        title: "High-Level Distributed Architecture",
        topics: [
          { id: "prep_sd_1", title: "Load Balancers, CDN Edge Caching & Consistent Hashing", meta: "HLD" },
          { id: "prep_sd_2", title: "SQL Sharding, Read Replicas, CAP & PACELC Trade-offs", meta: "HLD" },
          { id: "prep_sd_3", title: "Message Queues, Rate Limiting & Idempotent Payment APIs", meta: "HLD" },
        ],
      },
      {
        title: "Low-Level Object-Oriented Design",
        topics: [
          { id: "prep_sd_4", title: "SOLID Principles & Dependency Injection in Clean Code", meta: "LLD" },
          { id: "prep_sd_5", title: "Strategy, Factory, Observer & Singleton Patterns", meta: "LLD" },
          { id: "prep_sd_6", title: "Design Exercises: Parking Lot, Notification Engine & Splitwise", meta: "LLD" },
        ],
      },
    ],
    quickNotes: [
      {
        q: "4-Step System Design Interview Structure (45 Minutes)",
        a: "1) Clarify functional + non-functional requirements (DAU, QPS, latency SLA) in 5 mins; 2) API contracts & DB schema in 10 mins; 3) Core architecture + data flow in 15 mins; 4) Bottlenecks, caching, sharding & failure recovery in 15 mins.",
      },
      {
        q: "Cache-Aside vs Write-Through vs Write-Back",
        a: "Cache-Aside reads cache -> fallback DB -> populates cache (most common, e.g., Redis + Postgres). Write-Through keeps cache synchronous on writes. Write-Back buffers writes asynchronously for ultra-high throughput at risk of cache crash.",
      },
    ],
    resources: [
      { title: "System Design Primer (GitHub Open Guide)", type: "Notebook", pricing: "Free", url: "https://github.com/donnemartin/system-design-primer" },
      { title: "Refactoring Guru Design Patterns", type: "Reference", pricing: "Free", url: "https://refactoring.guru/design-patterns" },
    ],
  },
  {
    slug: "design-ux",
    track: "design",
    title: "UI/UX & Product Design Portfolio",
    shortLabel: "Design & UI/UX",
    category: "Design & Media",
    tagline: "Typography, hierarchy, WCAG contrast, Figma component systems & case study storytelling.",
    sections: [
      {
        title: "Visual Craft, Grid & Accessibility",
        topics: [
          { id: "prep_des_1", title: "4px/8px Spatial Grid, Type Scale & Optical Alignment", meta: "Visual" },
          { id: "prep_des_2", title: "WCAG AA Color Contrast (>= 4.5:1) & Focus Indicators", meta: "Accessibility" },
          { id: "prep_des_3", title: "Figma Auto-Layout, Variables & Design Token Systems", meta: "Tooling" },
        ],
      },
      {
        title: "UX Research & Case Studies",
        topics: [
          { id: "prep_des_4", title: "User Interviews, Journey Maps & Heuristic Evaluation", meta: "Research" },
          { id: "prep_des_5", title: "Checkout & Onboarding Conversion Redesign Critique", meta: "Case Study" },
        ],
      },
    ],
    quickNotes: [
      {
        q: "How to structure a high-impact UI/UX Portfolio Case Study?",
        a: "Lead with Outcome & Problem first (2 sentences + metric), show key constraints & 2 discarded alternatives (proves design thinking), detail final interactive states + accessibility decisions, and quantify impact.",
      },
      {
        q: "Nielsen's 3 Highest-ROI Usability Heuristics for Student Audits",
        a: "Visibility of System Status (clear loading/saved states), Error Prevention before validation messages, and Recognition Rather Than Recall (scannable labels + inline hints).",
      },
    ],
    resources: [
      { title: "DailyUI 100-Day Prompt Archive", type: "Practice", pricing: "Free", url: "https://www.dailyui.co/" },
      { title: "Laws of UX (Psychological Design Principles)", type: "Reference", pricing: "Free", url: "https://lawsofux.com/" },
    ],
  },
  {
    slug: "finance-ca-cfa",
    track: "finance",
    title: "Finance, CA, CFA & Valuation Prep",
    shortLabel: "Finance & CA/CFA",
    category: "Finance, Commerce & MBA",
    tagline: "3-Statement linkage, DCF/WACC valuation, ICAI Ind-AS & MBA CAT/GMAT Quant prep.",
    sections: [
      {
        title: "Accounting & Financial Reporting",
        topics: [
          { id: "prep_fin_1", title: "Income Statement, Balance Sheet & Cash Flow Linkage", meta: "Core" },
          { id: "prep_fin_2", title: "Depreciation Tax Shield & Working Capital Impact on FCF", meta: "Modeling" },
          { id: "prep_fin_3", title: "Ind-AS / IFRS Revenue Recognition & Lease Accounting", meta: "CA / CFA" },
        ],
      },
      {
        title: "Corporate Finance & Valuation",
        topics: [
          { id: "prep_fin_4", title: "WACC, Cost of Equity (CAPM) & Unlevering/Relevering Beta", meta: "Valuation" },
          { id: "prep_fin_5", title: "FCFF vs FCFE & Exit Multiple vs Gordon Growth Terminal Value", meta: "Valuation" },
          { id: "prep_fin_6", title: "Fixed Income Duration, Convexity & Derivative Payoffs", meta: "CFA" },
        ],
      },
    ],
    quickNotes: [
      {
        q: "Walk through a $100 increase in Depreciation across all 3 statements (30% tax rate)",
        a: "Income Statement: EBIT drops $100, Net Income drops $70. Cash Flow: Start with Net Income (-$70), add back non-cash Depreciation (+$100) -> Cash increases by +$30 tax shield. Balance Sheet: Cash +$30, PP&E -$100 -> Assets -$70; Retained Earnings -$70 (balanced).",
      },
      {
        q: "Enterprise Value (EV) vs Equity Value — when to use which multiple?",
        a: "Match numerator to denominator: EV belongs to both debt and equity holders, so use EV/EBITDA, EV/EBIT, or EV/Revenue. Equity Value (Market Cap) pairs with P/E (after interest) and P/B.",
      },
    ],
    resources: [
      { title: "SEBI Investor Portal & Market Education", type: "Official", pricing: "Free", url: "https://investor.sebi.gov.in/" },
      { title: "India Union Budget & Economic Survey Docs", type: "Primary Data", pricing: "Free", url: "https://www.indiabudget.gov.in/" },
    ],
  },
  {
    slug: "law-upsc",
    track: "law-civil",
    title: "Law (CLAT/Judiciary) & UPSC / State PSC",
    shortLabel: "Law & Civil Services",
    category: "Public Policy, Law & Administration",
    tagline: "Constitutional Basic Structure, Statutory Interpretation, GS Frameworks & Mains Ethics.",
    sections: [
      {
        title: "Constitutional Law & Polity",
        topics: [
          { id: "prep_law_1", title: "Fundamental Rights (Art 12–35) & Due Process Evolution", meta: "Polity" },
          { id: "prep_law_2", title: "Kesavananda Bharati, Minerva Mills & Basic Structure Doctrine", meta: "Landmark" },
          { id: "prep_law_3", title: "Federalism, GST Council & Centre-State Legislative Lists", meta: "Governance" },
        ],
      },
      {
        title: "Mains Answer Writing, Policy & Ethics",
        topics: [
          { id: "prep_law_4", title: "Intro-Body-Way Forward Structure with Committee Citations", meta: "UPSC / PSC" },
          { id: "prep_law_5", title: "GS-IV Stakeholder Matrix & Constitutional Morality in Case Studies", meta: "Ethics" },
        ],
      },
    ],
    quickNotes: [
      {
        q: "High-Scoring Structure for Any UPSC / State PSC Mains 10/15-Marker",
        a: "Start with a crisp definition or recent Supreme Court/NITI data intro (2 lines); divide Body under clear subheadings covering Constitutional, Economic, Social & Institutional angles (use flowcharts/bullet points); conclude with actionable Way Forward citing SDG or Law Commission goals.",
      },
      {
        q: "CLAT Legal Reasoning Golden Rule",
        a: "Never import outside prior statutory knowledge if a passage defines a modified rule—apply ONLY the Principle + Facts strictly within the passage boundary.",
      },
    ],
    resources: [
      { title: "PRS Legislative Research (Bills & Act Summaries)", type: "Policy", pricing: "Free", url: "https://prsindia.org/" },
      { title: "SWAYAM Law & Public Administration Modules", type: "Official", pricing: "Free", url: "https://swayam.gov.in/" },
    ],
  },
  {
    slug: "medical-psych",
    track: "medical-psych",
    title: "Medical (NEET PG/USMLE) & Clinical Psychology",
    shortLabel: "Medical & Psych",
    category: "Healthcare & Behavioral Sciences",
    tagline: "First-principles clinical vignettes, Pharmacology mechanisms & DSM/Research design mastery.",
    sections: [
      {
        title: "High-Yield Clinical Medicine",
        topics: [
          { id: "prep_med_1", title: "Cardiology ECG Patterns, Murmurs & Shock Differentials", meta: "Medicine" },
          { id: "prep_med_2", title: "Acid-Base Compensation Rules (Winter's Formula & Anion Gap)", meta: "Physiology" },
          { id: "prep_med_3", title: "Autonomic Pharmacology, Antimicrobial Stewardship & ADRs", meta: "Pharma" },
        ],
      },
      {
        title: "Psychology, Statistics & Assessment",
        topics: [
          { id: "prep_med_4", title: "Experimental Validity, ANOVA vs Non-Parametric & Effect Size", meta: "Research" },
          { id: "prep_med_5", title: "CBT, ACT & Evidence-Based Differential Clinical Frameworks", meta: "Clinical" },
        ],
      },
    ],
    quickNotes: [
      {
        q: "Rapid Acid-Base Vignette Check (Winter's & Delta-Delta)",
        a: "First check pH (<7.35 acidosis, >7.45 alkalosis), next PaCO2 vs HCO3- to classify respiratory vs metabolic. In metabolic acidosis, Expected PaCO2 = 1.5*(HCO3-) + 8 +/- 2 (Winter's); always calculate Serum Anion Gap = Na - (Cl + HCO3).",
      },
      {
        q: "Acute Pericarditis vs Anterior STEMI on ECG",
        a: "Pericarditis shows diffuse concave-upward ST elevations + PR-segment depression across non-anatomical leads and pleuritic pain improved by leaning forward; STEMI shows convex/localized ST elevations with reciprocal depressions.",
      },
    ],
    resources: [
      { title: "PubMed Peer-Reviewed Clinical Literature", type: "Research", pricing: "Free", url: "https://pubmed.ncbi.nlm.nih.gov/" },
      { title: "NIMHANS Clinical Resources (24/7 Tele-MANAS: 14416)", type: "Official", pricing: "Free", url: "https://www.nimhans.ac.in/" },
    ],
  },
  {
    slug: "phd-abroad",
    track: "phd-abroad",
    title: "PhD Research, JRF & Global Admissions",
    shortLabel: "PhD & Abroad",
    category: "Research & Graduate Study",
    tagline: "Research gap framing, literature matrices, SOP drafting, cold emailing advisors & DAAD/Fulbright prep.",
    sections: [
      {
        title: "Research Methodology & Reading Papers",
        topics: [
          { id: "prep_phd_1", title: "3-Pass Paper Reading & Building a Literature Comparison Matrix", meta: "Research" },
          { id: "prep_phd_2", title: "Hypotheses, Null Rejection, Power Analysis & Reproducibility", meta: "Stats" },
        ],
      },
      {
        title: "Admissions, SOP & Funded Fellowships",
        topics: [
          { id: "prep_phd_3", title: "Structuring a Research-First SOP + Faculty Match Paragraphs", meta: "Admits" },
          { id: "prep_phd_4", title: "Cold Emailing Principal Investigators with Concise 1-Pager", meta: "Outreach" },
        ],
      },
    ],
    quickNotes: [
      {
        q: "How to write a Cold Email to a PhD Advisor that gets replies?",
        a: "Keep it under 160 words: state specific paper of theirs you read (1 sentence showing insight), summarize 1 tangible method/result from your own work (1 sentence), mention exact alignment with a funded project, and attach CV only—skip generic praise.",
      },
    ],
    resources: [
      { title: "arXiv Open Preprint Archive", type: "Papers", pricing: "Free", url: "https://arxiv.org/" },
      { title: "UGC / e-PG Pathshala Postgraduate Modules", type: "Official", pricing: "Free", url: "https://epgp.inflibnet.ac.in/" },
    ],
  },
];

module.exports = {
  PREP_STEPS,
  PREP_PATHS,
  PREP_SUBJECTS,
};
