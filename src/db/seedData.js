const PLACEMENT_TRACKS = [
  {
    id: "dsa",
    title: "DSA & Coding Interviews",
    level: "Zero → Hero",
    duration: "10 Weeks",
    summary:
      "Master problem-solving patterns from foundational arrays to dynamic programming and timed mock rounds.",
    steps: [
      {
        id: "dsa-1",
        stage: "Stage 1 · Foundations",
        title: "Time/Space Complexity, Arrays, Strings & Hash Maps",
        resource: "Practice 25 sliding-window and prefix-sum problems",
      },
      {
        id: "dsa-2",
        stage: "Stage 1 · Foundations",
        title: "Two Pointers, Binary Search & Sorting Patterns",
        resource: "Master binary search on answer space & monotonic stacks",
      },
      {
        id: "dsa-3",
        stage: "Stage 2 · Core Structures",
        title: "Linked Lists, Stacks, Queues & Heaps",
        resource: "Build LRU Cache and top-K priority queue problems",
      },
      {
        id: "dsa-4",
        stage: "Stage 2 · Core Structures",
        title: "Recursion, Backtracking & Tree Traversals",
        resource: "DFS, BFS, LCA, BST validation, and trie fundamentals",
      },
      {
        id: "dsa-5",
        stage: "Stage 3 · Advanced",
        title: "Graphs: Shortest Paths, Topo Sort & Union-Find",
        resource: "Dijkstra, Kahn's algorithm, DSU, and grid BFS",
      },
      {
        id: "dsa-6",
        stage: "Stage 4 · Hero",
        title: "Dynamic Programming & 5 Timed Mock Interviews",
        resource: "1D/2D DP, knapsack, LIS, plus peer mock coding rounds",
      },
    ],
  },
  {
    id: "fullstack",
    title: "Full-Stack Web Engineering",
    level: "Zero → Hero",
    duration: "8 Weeks",
    summary:
      "Build production web apps with clean UI, authentication, relational databases, and cloud deployment.",
    steps: [
      {
        id: "fs-1",
        stage: "Stage 1 · Foundations",
        title: "Semantic HTML, Responsive CSS Grid/Flexbox & Accessibility",
        resource: "Ship a dark/light adaptive landing page without layout bugs",
      },
      {
        id: "fs-2",
        stage: "Stage 1 · Foundations",
        title: "Modern JavaScript, Async/Await, Fetch & DOM Events",
        resource: "Understand event loop, closures, and optimistic UI updates",
      },
      {
        id: "fs-3",
        stage: "Stage 2 · Backend",
        title: "Node.js, Express Routing, Validation & Error Handling",
        resource: "Design REST endpoints, rate limits, and clean middleware",
      },
      {
        id: "fs-4",
        stage: "Stage 2 · Backend",
        title: "PostgreSQL Schema Design, Joins, Indexes & Transactions",
        resource: "Model relational data and eliminate N+1 query bottlenecks",
      },
      {
        id: "fs-5",
        stage: "Stage 3 · Security & Scale",
        title: "Auth (HttpOnly Cookies, JWT, Bcrypt), Caching & Testing",
        resource: "Write automated integration tests for core API workflows",
      },
      {
        id: "fs-6",
        stage: "Stage 4 · Hero",
        title: "Deploy Live on Cloud + System Design Case Studies",
        resource: "CI/CD, observability logs, and URL shortener/feed design",
      },
    ],
  },
  {
    id: "aiml",
    title: "AI / ML & GenAI Systems",
    level: "Zero → Hero",
    duration: "10 Weeks",
    summary:
      "Go from Python and classical ML to LLM apps, RAG pipelines, evaluations, and agentic workflows.",
    steps: [
      {
        id: "ai-1",
        stage: "Stage 1 · Foundations",
        title: "Python, NumPy, Pandas & Linear Algebra Intuition",
        resource: "Clean datasets, vectorized operations, and exploratory plots",
      },
      {
        id: "ai-2",
        stage: "Stage 2 · Core ML",
        title: "Supervised & Unsupervised ML with Scikit-Learn",
        resource: "Cross-validation, feature engineering, trees, and metrics",
      },
      {
        id: "ai-3",
        stage: "Stage 2 · Deep Learning",
        title: "PyTorch Tensors, Autograd, CNNs & Training Loops",
        resource: "Train an image or text classifier and track validation loss",
      },
      {
        id: "ai-4",
        stage: "Stage 3 · GenAI",
        title: "Transformers, Embeddings & Vector Search (RAG)",
        resource: "Build citation-backed document Q&A with chunking evals",
      },
      {
        id: "ai-5",
        stage: "Stage 4 · Hero",
        title: "Tool-Calling Agents, Guardrails & Production Deployment",
        resource: "Ship an evaluated AI assistant with latency/cost monitoring",
      },
    ],
  },
  {
    id: "research",
    title: "Research & Higher Studies",
    level: "Zero → Hero",
    duration: "12 Weeks",
    summary:
      "Learn how to read papers, reproduce experiments, publish undergraduate research, and prepare MS/PhD apps.",
    steps: [
      {
        id: "res-1",
        stage: "Stage 1 · Reading",
        title: "Three-Pass Paper Reading & Literature Mapping",
        resource: "Summarize 10 top venue papers (NeurIPS/ICLR/ACL/OSDI)",
      },
      {
        id: "res-2",
        stage: "Stage 2 · Reproducibility",
        title: "Reproduce a Baseline Paper on GitHub with Clean Ablations",
        resource: "Document dataset splits, seeds, and failure modes",
      },
      {
        id: "res-3",
        stage: "Stage 3 · Writing",
        title: "Formulate Hypothesis, Run Experiments & Draft LaTeX Paper",
        resource: "Target student workshops, arXiv preprints, or IEEE/ACM venues",
      },
      {
        id: "res-4",
        stage: "Stage 4 · Applications",
        title: "Craft SOP, Research CV & Outreach Emails to Advisors",
        resource: "Tailor outreach around specific recent lab publications",
      },
    ],
  },
];

const RESUME_CHECKLIST = [
  { id: "cv-1", title: "1-page clean single-column ATS-friendly PDF" },
  { id: "cv-2", title: "Every project bullet shows Action + Tech + Measurable Impact" },
  { id: "cv-3", title: "Live deployed demo URL + clean README on top 2 projects" },
  { id: "cv-4", title: "GitHub profile pinned with active commits & tests" },
  { id: "cv-5", title: "Tailored skills section matching target SWE/ML/Research roles" },
  { id: "cv-6", title: "No typos, consistent dates, and verified contact links" },
];

const STARTER_HACKATHONS = [
  {
    id: "hack_global_ai_2026",
    title: "Global Campus AI & Agents Buildathon",
    organizer: "Open Builders Collective",
    mode: "Online · Global",
    domain: "AI/ML & Agents",
    prize: "$15,000 + Cloud Credits",
    deadline: "2026-12-28",
    event_date: "Jan 10 – Jan 12",
    link: "https://devpost.com",
    description:
      "48-hour global student hackathon building practical AI copilots for education, accessibility, and campus life.",
  },
  {
    id: "hack_fintech_2027",
    title: "UniHack FinTech & Open Web Challenge",
    organizer: "VishwaTech Student Chapter",
    mode: "Hybrid · Global + Pune",
    domain: "Full-Stack & FinTech",
    prize: "₹2,50,000 + Startup Fast-Track",
    deadline: "2027-01-08",
    event_date: "Jan 18 – Jan 19",
    link: "https://unstop.com",
    description:
      "Build student micro-savings, split-expense, or verified campus credential products. Open to undergrads worldwide.",
  },
  {
    id: "hack_climate_oss",
    title: "GreenStack Open Source Sprint",
    organizer: "Campus OSS Network",
    mode: "Online · Global",
    domain: "Open Innovation",
    prize: "$5,000 + Mentorship",
    deadline: "2027-01-15",
    event_date: "Jan 24 – Jan 26",
    link: "https://mlh.io",
    description:
      "Ship climate-tech, smart-campus energy tracking, or sustainable logistics tools with open-source mentors.",
  },
];

const STARTER_HACKATHON_TEAMS = [
  {
    id: "team_01",
    hackathon_title: "Global Campus AI & Agents Buildathon",
    role_needed: "Frontend & UI/UX Engineer",
    my_skills: "Python, FastAPI, Postgres, LLM RAG",
    timezone: "IST (UTC+5:30) / Flexible",
    contact: "Discord: @aarav_ml",
    notes:
      "Building an interactive study-roadmap + research paper explainer agent. Need 1 teammate for clean React/HTML UI and pitch deck.",
    author_name: "Aarav Kulkarni",
  },
  {
    id: "team_02",
    hackathon_title: "UniHack FinTech & Open Web Challenge",
    role_needed: "Backend / Security Engineer",
    my_skills: "Figma, Tailwind, Next.js, Product Pitch",
    timezone: "UTC / Europe & India overlap",
    contact: "GitHub: @meera-designs",
    notes:
      "Working on a zero-friction student housing & mess split ledger. Looking for 1-2 backend/API builders.",
    author_name: "Meera Nair",
  },
];

const STARTER_STARTUPS = [
  {
    id: "startup_01",
    company: "CampusFlow AI",
    stage: "Pre-Seed · Student Founded",
    role_title: "Full-Stack Engineering Intern",
    role_type: "Internship · Remote",
    compensation: "₹18,000 / mo + PPO",
    skills: "Node.js, Express, PostgreSQL, React",
    location: "Remote (Global)",
    apply_url: "mailto:founders@campusflow.example.com",
    description:
      "Help build automated timetable & placement tracking workflows for 40+ partner colleges. Flexible exam-friendly hours.",
    author_name: "Rohan Deshmukh",
  },
  {
    id: "startup_02",
    company: "LabBridge Research Tools",
    stage: "Seed",
    role_title: "Applied ML / Python Contributor",
    role_type: "Part-Time · Remote",
    compensation: "$400 / mo + Co-author credit",
    skills: "Python, PyTorch, HuggingFace, Eval",
    location: "Remote Worldwide",
    apply_url: "mailto:team@labbridge.example.com",
    description:
      "Curate benchmark evaluation datasets for scientific PDF parsing and citation verification.",
    author_name: "Dr. Ananya Rao",
  },
  {
    id: "startup_03",
    company: "HostelMate",
    stage: "Campus Venture",
    role_title: "Growth & Campus Ambassador Lead",
    role_type: "Campus Role · Hybrid",
    compensation: "Stipend + Equity Pool",
    skills: "Community, Operations, Product Feedback",
    location: "Pune / Multi-Campus",
    apply_url: "mailto:hello@hostelmate.example.com",
    description:
      "Lead campus onboarding for verified student roommate matching, mess feedback, and local housing reviews.",
    author_name: "Vikram Joshi",
  },
];

const STARTER_PROJECTS = [
  {
    id: "proj_01",
    title: "MessPulse — Live Hostel Menu & Feedback Tracker",
    stack: "Node.js, Postgres, PWA",
    looking_for: "Mobile UI Contributor",
    repo_url: "https://github.com/shankarramavat",
    summary:
      "Crowdsourced daily hostel mess ratings, nutrition alerts, and meal-skip tracking to reduce campus food waste.",
    author_name: "Siddharth Patil",
    upvotes: 14,
  },
  {
    id: "proj_02",
    title: "PaperTrace — Visual Citation Graph for Beginners",
    stack: "Python, D3.js, Semantic Scholar API",
    looking_for: "Frontend + Graph Visualization",
    repo_url: "https://github.com/shankarramavat",
    summary:
      "Paste an arXiv link to visualize prerequisite papers in order so undergrads can learn a research subfield faster.",
    author_name: "Neha Verma",
    upvotes: 22,
  },
];

const STARTER_MENTORS = [
  {
    id: "mentor_01",
    name: "Dr. Kavita Iyer",
    headline: "ML Research Scientist · Ex-IIT / NeurIPS Reviewer",
    domain: "Research & AI/ML",
    affiliation: "Applied AI Lab",
    availability: "Sat 5–7 PM IST (Global Zoom)",
    topics: "Reading papers, first workshop publication, MS/PhD SOP review",
    bio: "Guided 25+ undergraduate students from zero research experience to published conference workshops and funded MS admits.",
  },
  {
    id: "mentor_02",
    name: "Arjun Mehta",
    headline: "Senior Backend Engineer · Placement Mentor",
    domain: "Placements & System Design",
    affiliation: "Cloud Infrastructure",
    availability: "Sun 11 AM–1 PM IST",
    topics: "DSA study plans, backend resume reviews, mock coding interviews",
    bio: "Helps tier-2/3 college students build production-grade projects and crack product-company SDE internships.",
  },
  {
    id: "mentor_03",
    name: "Priya Sen",
    headline: "2x Hackathon Winner & Campus Startup Founder",
    domain: "Startups & Hackathons",
    affiliation: "Student Ventures Collective",
    availability: "Wed & Fri 8–9 PM IST",
    topics: "Winning hackathon pitches, MVP scoping in 36h, finding co-founders",
    bio: "Mentors early student teams on shipping fast demos, user discovery, and applying to campus grants.",
  },
];

const STARTER_BLOGS = [
  {
    id: "blog_01",
    title: "Zero to First SWE Internship: A Realistic 12-Week College Playbook",
    category: "Placement Prep",
    read_time: "6 min read",
    tags: "DSA, Projects, Resume, Internships",
    summary:
      "How to split your week between DSA patterns, one standout deployed full-stack project, and cold outreach that actually gets replies.",
    content:
      "Most students burn out trying to finish 600 random coding problems before building anything real.\n\n1. Pick one primary language (C++, Java, or Python) and focus on core patterns: sliding window, two pointers, trees, graphs, and basic DP.\n2. Build ONE real deployed project that solves an actual problem (like VishwaConnect, a hostel tracker, or an AI study helper) with clean tests and documentation.\n3. Write short engineering notes or blogs explaining tradeoffs you solved — recruiters and startup founders read proof-of-work.\n4. Do 2 mock interviews every weekend with a friend from the Hackathon/Partner Finder hub.",
    author_name: "Arjun Mehta",
    upvotes: 31,
  },
  {
    id: "blog_02",
    title: "How to Start Research as an Undergrad (Even Without a PhD Advisor Yet)",
    category: "Research & Papers",
    read_time: "5 min read",
    tags: "Research, Papers, SOP, Higher Studies",
    summary:
      "A step-by-step guide to reading papers, reproducing baselines cleanly, and writing cold emails professors actually open.",
    content:
      "You do not need a fancy lab badge to start doing meaningful research.\n\nStart with the Three-Pass Method: read the title/abstract/figures first, skim methodology second, and only dive into proofs on the third pass.\n\nNext, pick one recent open-source paper and reproduce its baseline table in a clean GitHub repo. Test one concrete hypothesis (for example, a failure case on low-resource inputs or smaller models). When you email a professor or senior researcher, share a 4-line summary of what you reproduced and observed — that immediately puts you in the top 5% of applicants.",
    author_name: "Dr. Kavita Iyer",
    upvotes: 27,
  },
  {
    id: "blog_03",
    title: "First-Year Survival Guide: Hostel, Mess Hacks & Finding Your Tribe",
    category: "Hostel & Campus Life",
    read_time: "4 min read",
    tags: "Hostel, Mess, Campus, Freshers",
    summary:
      "Practical advice on balancing hostel routines, healthy mess habits, late-night coding clubs, and avoiding first-semester FOMO.",
    content:
      "College growth happens both in the lab and in late-night hostel conversations.\n\nKeep a consistent sleep anchor, join at least one builder club or hackathon squad early, and ask questions openly in campus Q&A threads — chances are 50 other freshers have the exact same hostel, WiFi, mess timing, or syllabus doubt.",
    author_name: "Priya Sen",
    upvotes: 19,
  },
];

const STARTER_INTERVIEW_EXPERIENCES = [
  {
    id: "exp_01",
    company: "Atlassian (Campus SDE Intern)",
    role: "Software Engineer Intern",
    difficulty: "Medium",
    outcome: "Selected",
    rounds: "OA (3 DSA) + Coding/DS (Rate Limiter) + Values Round",
    tips:
      "Write clean modular code in the LLD/DS round, talk through edge cases before coding, and prepare real team conflict stories.",
    author_name: "Rohan Deshmukh",
    upvotes: 18,
  },
  {
    id: "exp_02",
    company: "Early-Stage AI Startup",
    role: "Full-Stack + AI Intern",
    difficulty: "Practical",
    outcome: "Selected",
    rounds: "Take-home API task + 45-min Live Debugging & Architecture",
    tips:
      "They cared far more about clean Postgres queries, error handling, and deployed demo quality than trick puzzles.",
    author_name: "Aarav Kulkarni",
    upvotes: 15,
  },
];

const QNA_CATEGORIES = [
  {
    name: "Web Development",
    image: "/images/amico.svg",
    tagline: "Frontend, Backend, APIs & Deployment",
  },
  {
    name: "Hostel",
    image: "/images/hostel.svg",
    tagline: "Rooms, WiFi, Rules & Campus Stay",
  },
  {
    name: "Canteen",
    image: "/images/canteen.svg",
    tagline: "Mess Timings, Food & Campus Cafes",
  },
  {
    name: "Competitive Programming",
    image: "/images/bro.svg",
    tagline: "DSA, Contests & Problem Solving",
  },
  {
    name: "App Development",
    image: "/images/cuate.svg",
    tagline: "Android, iOS, Flutter & React Native",
  },
  {
    name: "Machine Learning",
    image: "/images/Skull.svg",
    tagline: "Models, Datasets & Math Foundations",
  },
  {
    name: "Artificial Intelligence",
    image: "/images/Artificial.svg",
    tagline: "LLMs, Agents, Prompting & Research",
  },
  {
    name: "Placements & Internships",
    image: "/images/rafiki.svg",
    tagline: "Resumes, Interviews & Off-Campus Drives",
  },
  {
    name: "Others",
    image: "/images/pana.svg",
    tagline: "Exams, Clubs, Scholarships & General",
  },
];

const STARTER_QUESTIONS = [
  {
    id: "507f1f77bcf86cd799439101",
    question: "How reliable is the hostel WiFi for late-night online hackathons and interviews?",
    category: "Hostel",
  },
  {
    id: "507f1f77bcf86cd799439102",
    question: "What are the mess and canteen timings during exam weeks?",
    category: "Canteen",
  },
  {
    id: "507f1f77bcf86cd799439103",
    question: "Which full-stack project best stands out on a fresher resume for product companies?",
    category: "Web Development",
  },
  {
    id: "507f1f77bcf86cd799439104",
    question: "How many DSA problems are enough before applying to off-campus internships?",
    category: "Placements & Internships",
  },
];

module.exports = {
  PLACEMENT_TRACKS,
  RESUME_CHECKLIST,
  STARTER_HACKATHONS,
  STARTER_HACKATHON_TEAMS,
  STARTER_STARTUPS,
  STARTER_PROJECTS,
  STARTER_MENTORS,
  STARTER_BLOGS,
  STARTER_INTERVIEW_EXPERIENCES,
  QNA_CATEGORIES,
  STARTER_QUESTIONS,
};
