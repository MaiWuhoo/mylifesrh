// Sample data for demo mode only (never written to Firestore).
import { addDays, iso, today, uid } from "./format";
import { createVaultMeta, encrypt } from "./crypto";
import type {
  Client,
  Credential,
  Db,
  Module,
  ProjectLink,
  VaultMeta,
  Zone,
} from "./types";

export const DEMO_PASS = "demo1234";

export async function buildDemoData(): Promise<{ db: Db; vault: VaultMeta }> {
  const { meta, key } = await createVaultMeta(DEMO_PASS);
  const enc = (s: string) =>
    encrypt(key, s).then((e) => ({
      ...e,
      updatedAt: addDays(-Math.floor(Math.random() * 30)),
    }));
  const ex = (p: string) => `https://docmost.example.com/${p}`;
  const slug = (n: string) => n.toLowerCase().replace(/ /g, "-");
  const sub = (name: string, epic = "", frontend = "", backend = "") => ({
    id: uid(),
    name,
    epic,
    frontend,
    backend,
  });
  const mod = (name: string, subs: ReturnType<typeof sub>[]): Module => ({
    id: uid(),
    name,
    subs,
  });
  const L = (
    group: string,
    name: string,
    url = "",
    notes = "",
  ): ProjectLink => ({ id: uid(), group, name, url, notes });
  const plinks = (name: string, has: boolean, bo = "", erd = "") => {
    const s = slug(name);
    return [
      L("Documentation", "Backend Overview", bo),
      L("Documentation", "ERD", erd),
      L("Documentation", "Docmost Space", has ? ex(s) : ""),
      L(
        "Documentation",
        "API Docs (Swagger)",
        has ? `https://staging-${s}.example.com/explorer` : "",
      ),
      L(
        "Code",
        "Repo Backend",
        has ? `https://github.com/example/${s}-api` : "",
      ),
      L(
        "Code",
        "Repo Frontend",
        has ? `https://github.com/example/${s}-web` : "",
      ),
      L(
        "Environment",
        "Staging",
        has ? `https://staging-${s}.example.com` : "",
        "Test accounts in Docmost",
      ),
      L("Environment", "Production", ""),
      L(
        "Communication",
        "Discord Channel",
        has ? "https://discord.com/channels/0/1" : "",
      ),
    ];
  };
  const CR = async (
    env: string,
    host: string,
    role: string,
    username: string,
    pw: string,
    notes = "",
  ): Promise<Credential> => ({
    id: uid(),
    env,
    url: `https://${host}.example.com`,
    role,
    username,
    notes,
    secrets: { password: await enc(pw) },
  });

  const PCY = uid();
  const OCS = uid(),
    HR = uid(),
    CMS = uid(),
    JD = uid(),
    VMS = uid(),
    REST = uid(),
    I1 = uid(),
    I2 = uid();
  const P = (
    id: string,
    name: string,
    role: "PIC" | "Developer",
    phase: string,
    versionLive: string,
    versionStaging: string,
    nm: string,
    md: string | null,
    blocker: string,
    links: ProjectLink[],
    modules: Module[] = [],
    creds: Credential[] = [],
  ) =>
    ({
      id,
      name,
      role,
      phase,
      versionLive,
      versionStaging,
      nextMilestone: nm,
      milestoneDate: md,
      blocker,
      links,
      modules,
      creds,
    }) as Db["projects"][number];

  const projects = [
    P(
      OCS,
      "Online Claim System",
      "PIC",
      "Development",
      "v3.2.0",
      "v5.4.32",
      "Finish approval flow module",
      addDays(10),
      "",
      plinks(
        "Online Claim System",
        true,
        ex("ocs/backend-overview"),
        ex("ocs/erd"),
      ),
      [
        mod("Authentication", [
          sub(
            "Login & Refresh Token",
            ex("ocs/epic-auth"),
            "",
            ex("ocs/be-auth"),
          ),
        ]),
        mod("Claim", [
          sub(
            "Submit Claim",
            ex("ocs/epic-claim"),
            ex("ocs/fe-claim"),
            ex("ocs/be-claim"),
          ),
          sub("Approval Flow", ex("ocs/epic-approval")),
          sub("Claim History"),
        ]),
        mod("Reporting", [sub("Monthly Report")]),
      ],
      [
        await CR(
          "Staging",
          "staging-online-claim-system",
          "Admin",
          "admin@ocs.test",
          "Ocs!Stg2026",
        ),
        await CR(
          "Staging",
          "staging-online-claim-system",
          "Approver L1",
          "approver1@ocs.test",
          "Appr1#ocs",
          "Approval flow level 1",
        ),
      ],
    ),
    P(
      HR,
      "HR Payroll",
      "PIC",
      "Development",
      "Ver.1.1.4",
      "Ver.1.1.0-dev16",
      "Payroll Run (internal UAT)",
      addDays(6),
      "EPF deduction formula not confirmed yet",
      plinks("HR Payroll", true, ex("hr/backend-overview"), ex("hr/erd")),
      [
        mod("Authentication & Authorization", [
          sub("Login", "", "", ex("hr/be-auth")),
          sub("Forgot Password"),
          sub("Role & Permission"),
        ]),
        mod(
          "Management",
          [
            "Tenant",
            "Company",
            "Zone",
            "Premise",
            "Role & Department",
            "Work Hours",
            "Payroll Cycle",
          ].map((n) =>
            sub(
              n,
              n === "Tenant" ? ex("hr/epic-tenant") : "",
              n === "Company" ? ex("hr/fe-company") : "",
              n === "Tenant" || n === "Company"
                ? ex("hr/be-" + n.toLowerCase())
                : "",
            ),
          ),
        ),
        mod("User Account", [sub("User Directory"), sub("User Approval")]),
        mod("Attendance", [sub("")]),
        mod("Payroll", [
          sub("Payoff Employee"),
          sub(
            "Payroll Run",
            ex("hr/epic-payroll-run"),
            "",
            ex("hr/be-payroll-run"),
          ),
          sub("Payroll Records"),
        ]),
        mod("Employee", [sub("Employee Setup"), sub("Allowance Group")]),
        mod("Leave", [
          sub("Leave Forms"),
          sub("Leave Records"),
          sub("Leave Policy"),
        ]),
      ],
      [
        await CR(
          "Staging",
          "staging-hr-payroll",
          "Super Admin",
          "superadmin@test.com",
          "Stg#Adm1n2026",
          "Access to all tenants",
        ),
        await CR(
          "Staging",
          "staging-hr-payroll",
          "HR Admin",
          "hr.alpha@test.com",
          "Hr@lpha!23",
          "Tenant: Alpha",
        ),
        await CR(
          "Staging",
          "staging-hr-payroll",
          "Employee",
          "emp01@test.com",
          "Emp01$pass",
          "For testing Leave & Payroll Records",
        ),
        await CR(
          "Development",
          "dev-hr-payroll",
          "Super Admin",
          "admin@local.test",
          "admin123",
          "Local DB, default seed",
        ),
      ],
    ),
    P(
      CMS,
      "CMS GEP",
      "Developer",
      "Development",
      "2.6.11",
      "",
      "Deploy KV Likas & KV Beaufort zones",
      addDays(8),
      "Waiting for bot credentials from Foxtrot XCell",
      plinks("CMS GEP", false),
    ),
    P(
      JD,
      "Jaga Drone",
      "PIC",
      "Testing/UAT",
      "",
      "",
      "Client demo",
      addDays(5),
      "",
      plinks("Jaga Drone", true, ex("jd/backend-overview"), ex("jd/erd")),
      [],
      [
        await CR(
          "Staging",
          "staging-jaga-drone",
          "Operator",
          "operator@jd.test",
          "Dr0ne!op",
          "Client demo account",
        ),
      ],
    ),
    P(
      VMS,
      "VMS",
      "Developer",
      "Maintenance",
      "",
      "",
      "",
      null,
      "",
      plinks("VMS", true, ex("vms/backend-overview"), ex("vms/erd")),
    ),
  ];

  // Online Claim System tracks two doc types of its own and skips the API spec.
  const ocs = projects.find((p) => p.id === OCS);
  if (ocs) {
    ocs.customDocs = [
      { key: "c_flow", label: "FLOW", long: "Flowchart", color: "#0369a1" },
      { key: "c_uat", label: "UAT", long: "UAT sign-off", color: "#be123c" },
    ];
    ocs.docTypes = ["epic", "erd", "frontend", "backend", "c_flow", "c_uat"];
    const claim = ocs.modules.find((m) => m.name === "Claim");
    if (claim) {
      claim.needs = ["epic", "frontend", "backend", "c_flow", "c_uat"];
      const [submit, approval] = claim.subs;
      submit.docs = {
        c_flow: { url: ex("ocs/flow-submit") },
        c_uat: { status: "draft" },
      };
      // Approval needs the ERD too; it has no screens of its own to sign off.
      approval.needs = ["epic", "erd", "backend", "c_flow"];
      approval.docs = { c_flow: { status: "review" } };
    }
    // the backend doc has a checklist: done when both parts are written
    ocs.docChecks = {
      backend: [
        {
          id: "i_overview",
          label: "BE Overview",
          hint: "Purpose, components and main responsibilities",
        },
        {
          id: "i_flow",
          label: "BE Flow",
          hint: "Process flow, function flow and data flow",
        },
      ],
    };
    for (const m of ocs.modules)
      m.subs.forEach((sub, n) => {
        const ticks =
          n === 0 ? ["i_overview", "i_flow"] : n === 1 ? ["i_overview"] : [];
        if (ticks.length)
          sub.docs = { ...(sub.docs ?? {}), backend: { checks: ticks } };
      });
    const report = ocs.modules.find((m) => m.name === "Reporting");
    if (report) report.needs = ["epic", "frontend", "backend"];
  }

  const tok = (p: string) =>
    `${p}-${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 10)}`;
  const Z = async (
    zone: string,
    host: string,
    server: string,
    telegram: string,
    bot: string,
    withTokens: boolean,
  ): Promise<Zone> => ({
    id: uid(),
    zone,
    url: `https://${host}.example.com`,
    server,
    telegram,
    botName: bot,
    botUsername: bot ? `@${bot.toLowerCase()}_bot` : "",
    secrets: withTokens
      ? {
          access: await enc(tok("acc_live")),
          eaduan: await enc(tok("ead")),
          bot: await enc(
            `${Math.floor(6e9 + Math.random() * 1e9)}:AAH${Math.random().toString(36).slice(2, 14)}DemoToken`,
          ),
        }
      : {},
  });
  const CL = (
    name: string,
    tenant: string,
    cr: string,
    ds: string,
    zones: Zone[],
  ): Client => ({
    id: uid(),
    name,
    projectId: CMS,
    tenant,
    opLink:
      cr === "DONE"
        ? `https://ops.example.com/${tenant.split("/")[1].toLowerCase()}`
        : "",
    companyRegister: cr,
    deployStatus: ds,
    zones,
  });
  const clients = [
    CL("Alpha Guard Security", "33/ALPHA", "DONE", "DEPLOYED", [
      await Z(
        "Sandakan 4",
        "sandakan04",
        "SRV17",
        "admin fadh",
        "ReadSandakan04",
        true,
      ),
      await Z(
        "Kota Kinabalu 4",
        "kk04",
        "SRV20",
        "admin fadh",
        "ReadKotaKinabalu04",
        true,
      ),
      await Z(
        "Keningau 5",
        "keningau05",
        "SRV17",
        "admin fadh",
        "ReadKeningau05",
        true,
      ),
    ]),
    CL("Bravo Force", "35/BF", "DONE", "DEPLOYED", [
      await Z(
        "Petaling Perdana 06",
        "pperdana06",
        "SRV11",
        "GEP HIJAU",
        "ReadPetalingPerdana06",
        true,
      ),
    ]),
    CL("Delta Tactical Security", "34/DTS", "DONE", "DEPLOYED", [
      await Z(
        "Port Dickson 08",
        "pd08",
        "SRV01",
        "GEP MY MY",
        "ReadPortDickson08",
        true,
      ),
    ]),
    CL("Foxtrot XCell", "38/FXC", "PENDING", "PENDING", [
      await Z("KV Likas", "kvlikas", "SRV22", "", "", false),
      await Z("KV Beaufort", "kvbeaufort", "SRV22", "", "", false),
    ]),
  ];
  // a tenant whose zones sit under companies
  clients[0].companies = ["Alpha Guard Sabah", "Alpha Guard KK"];
  clients[0].zones.forEach((z, i) => {
    z.company = i === 1 ? "Alpha Guard KK" : "Alpha Guard Sabah";
  });

  const O = (
    stage: string,
    title: string,
    type: string,
    url: string,
    required: boolean,
    description = "",
    learningId: string | null = null,
  ) => ({
    id: uid(),
    stage,
    title,
    type,
    url,
    required,
    description,
    learningId,
  });
  const onboarding = [
    O(
      "Day 1",
      "Laptop & access setup (Git, VPN, Docmost, Discord)",
      "Docmost",
      ex("onboarding/setup"),
      true,
      "Access to request on day one.",
    ),
    O(
      "Day 1",
      "Team, projects & workflow intro",
      "Docmost",
      ex("onboarding/intro"),
      true,
    ),
    O(
      "Week 1",
      "Git workflow & branch naming",
      "Docmost",
      ex("onboarding/git"),
      true,
      "feature/*, fix/*, PR to develop, squash merge.",
    ),
    O(
      "Week 1",
      "Coding standard backend",
      "Docmost",
      ex("onboarding/coding-standard"),
      true,
    ),
    O(
      "Week 1",
      "REST API Design",
      "Learning Note",
      "",
      true,
      "Request anatomy, path/query/body, status codes.",
      REST,
    ),
    O(
      "Week 1",
      "Set up the LoopBack 4 + MySQL project locally",
      "Repo",
      "https://github.com/example/hr-payroll",
      true,
    ),
    O(
      "Week 2",
      "MySQL basics & reading the project ERD",
      "Docmost",
      ex("onboarding/mysql-erd"),
      true,
    ),
    O(
      "Week 2",
      "Practice task: Books CRUD API",
      "Docmost",
      ex("onboarding/practice-crud"),
      true,
      "Model, repository, controller, validation and unit tests.",
    ),
    O(
      "Weeks 3–4",
      "Code review checklist",
      "Docmost",
      ex("onboarding/code-review"),
      true,
    ),
    O(
      "Weeks 3–4",
      "Deploying to staging",
      "Docmost",
      ex("onboarding/deploy"),
      false,
    ),
    O(
      "Reference",
      "Official LoopBack 4 docs",
      "Other",
      "https://loopback.io/doc/en/lb4/",
      false,
    ),
  ];
  const chk = (n: number) =>
    Object.fromEntries(
      onboarding
        .filter((o) => o.required)
        .slice(0, n)
        .map((o) => [o.id, true]),
    );

  const T = (
    title: string,
    projectId: string | null,
    status: string,
    priority: string,
    due: number | null,
    extra: Partial<Db["tasks"][number]> = {},
  ) =>
    ({
      id: uid(),
      title,
      projectId,
      internId: null,
      status,
      priority,
      dueDate: due === null ? null : addDays(due),
      startedAt:
        status === "In Progress" || status === "On Hold" ? addDays(-3) : null,
      completedAt: status === "Complete" ? addDays(-3) : null,
      links: [],
      notes: "",
      ...extra,
    }) as Db["tasks"][number];

  const subOf = (pid: string, n: string) =>
    projects
      .find((x) => x.id === pid)
      ?.modules.flatMap((m) => m.subs)
      .find((x) => x.name === n)?.id ?? null;
  const at = (d: number, h = 10) =>
    `${addDays(d)}T${String(h).padStart(2, "0")}:15:00.000Z`;
  const done = (
    title: string,
    pid: string,
    intern: string,
    sub: string | null,
    due: number,
    started: number,
    handed: number,
    quality: "Excellent" | "Good" | "Needs work",
    sentBack = 0,
  ) =>
    T(title, pid, "Complete", "Medium", due, {
      internId: intern,
      subId: sub ? subOf(pid, sub) : null,
      startedAt: addDays(started),
      submittedAt: at(handed),
      completedAt: addDays(handed + (handed < 0 ? 1 : 0)),
      quality,
      sentBack,
      createdAt: at(started - 1),
    });

  // OpenProject, as if it had synced this morning (no token in the demo)
  const op = (
    id: number,
    subject: string,
    type: string,
    project: string,
    daysAgo: number,
    desc: string,
    status = "New",
    closed = false,
    filled?: boolean[],
  ) => ({
    id,
    subject,
    type,
    status,
    closed,
    project,
    createdAt: at(-daysAgo),
    updatedAt: at(-daysAgo),
    descLen: desc.length,
    descPreview: desc.slice(0, 40),
    // the team's 6-part template, and which parts have your own words
    ...(filled
      ? {
          template: true,
          sections: TPL.map((h, n) => ({ h, filled: filled[n] })),
        }
      : {}),
    start: null,
    due: addDays(7 - daysAgo),
  });
  const TPL = [
    "1. link docmost",
    "2. description",
    "3. plan",
    "4. acceptance criteria",
    "5. progress",
    "6. outcome",
  ];
  const no6 = [false, false, false, false, false, false];
  const OPC = "GEP Central Monitoring System (CMS)";
  const OPL = "3.2 Loopback: CMS";
  const OPO = "GEP Online Claim System (OCS)";
  const opsync = [
    {
      id: uid(),
      url: "https://projects.innates.my",
      token: "",
      me: "Nurul Maisarah",
      autoTasks: true,
      projectMap: { [OPC]: CMS, [OPL]: CMS, [OPO]: OCS, "HR Payroll": HR },
      lastSync: at(0),
      prevSync: at(-1),
      lastError: null,
      // your described OPs, for the 📋 Draft to follow
      examples: [
        {
          id: 10852,
          subject: "HR/Payroll: API Development : User Management",
          project: "HR Payroll",
          closed: true,
          raw: [
            "### 1\\. Link Docmost",
            "",
            "[https://docs.innates.my/s/software/p/user-account-UhMG1WOxAv](https://docs.innates.my/s/software/p/user-account-UhMG1WOxAv)",
            "",
            "### 2\\. Description",
            "",
            "*   **Purpose:** User management and administration backend service.",
            "*   **Client / Platform:** HR & Payroll System.",
            "*   **Objective:** Develop CRUD APIs to manage system users, profiles, and their account statuses efficiently",
            "",
            "### 3\\. Plan",
            "",
            "*   Design and implement database schema/models for users and profiles.",
            "*   Develop CRUD endpoints (Create, Read, Update, Delete) for user management.",
            "*   Implement status activation/deactivation logic for user accounts.",
            "*   Perform integration testing for user data retrieval and modification flows.",
            "",
            "### 4\\. Acceptance Criteria",
            "",
            "✅ Task done  ",
            "✅ Feedback / response received _(if applicable)_  ",
            "✅ Next step identified",
            "",
            "### 5\\. Progress",
            "",
            '<figure class="table"><table><thead><tr><th>Date</th><th>Status</th><th>PIC</th><th>Remarks</th></tr></thead><tbody><tr><td>30/03/2026</td><td>Task Created</td><td>@Nurul Maisarah</td><td>Task assigned.</td></tr></tbody></table></figure>',
            "",
            "### 6\\. Outcome",
            "",
            "*   **Result:** Successfully implemented User Management APIs. Administrators can now create, view, update, and manage user accounts and profiles securely within the system.",
            "*   **Next step:** Support frontend integration for the user list and management forms.",
          ].join("\n"),
        },
      ],
      items: [
        op(1423, "API Access Request: approve & reject", "Feature", OPC, 0, ""),
        op(
          13668,
          "CMS GEP : API Development : Sync Missed Checkpoint",
          "Task",
          OPL,
          1,
          "",
          "In Progress",
          false,
          no6,
        ),
        op(
          13640,
          "CMS GEP : API Development : Device Management",
          "Task",
          OPL,
          3,
          "https://docs.innates.my/s/cms/device-management · validation · list, add and retire devices",
          "In Progress",
          false,
          [true, true, true, false, true, false],
        ),
        op(
          13621,
          "CMS GEP : API Development : Announcement Management",
          "Task",
          OPL,
          6,
          "https://docs.innates.my/s/cms/announcements · engagement · publish announcements",
          "Completed",
          true,
          [true, true, true, true, true, true],
        ),
        op(
          12406,
          "[Selat Tebrau Security Services] Client Go-Live Data & Access Preparation",
          "Task",
          "HR Payroll",
          20,
          "",
          "Completed",
          true,
          no6,
        ),
        op(
          11065,
          "Drone : API Fix - Resolve timedate format",
          "Task",
          "5.2.1 Drone.BE Iterations/Executions",
          140,
          "Dates came back in server time; return ISO 8601 with +08:00 everywhere.",
          "Completed",
          true,
        ),
        op(
          8552,
          "Kebun Madani: User Management UI and Integration",
          "Task",
          "2.0 [Kapitani]: Kebun Madani",
          4,
          "",
          "New",
          false,
          no6,
        ),
        op(
          1418,
          "Access Request: role checks",
          "Task",
          OPC,
          2,
          "TBD",
          "In progress",
        ),
        op(1402, "Dashboard count not refreshing", "Bug", OPC, 5, ""),
        op(1431, "Report Complaint: export PDF", "Task", OPO, 0, ""),
        op(
          1395,
          "Payment Tenant: online payment API",
          "Feature",
          OPO,
          7,
          "update later",
          "In progress",
        ),
        op(
          1429,
          "Allowance Group: validation rules",
          "Task",
          "HR Payroll",
          1,
          "",
        ),
        op(
          1380,
          "Device Tracking: location history endpoint",
          "Feature",
          OPC,
          9,
          "Return the last 30 days of device locations, paged, newest first.",
          "In progress",
        ),
        op(
          1371,
          "Claim list: filter by status",
          "Task",
          OPO,
          12,
          "Add status filter (Draft, Submitted, Approved) to the claim list API and UI.",
          "Closed",
          true,
        ),
      ],
    },
  ];

  const db: Db = {
    reports: [],
    standups: [],
    opsync,
    projects,
    clients,
    onboarding,
    tasks: [
      // came from OpenProject at the last sync
      T("API Access Request: approve & reject", CMS, "Active", "Medium", 7, {
        opId: 1423,
        links: [
          {
            type: "OpenProject",
            url: "https://projects.innates.my/work_packages/1423",
          },
        ],
      }),
      T(
        "CMS GEP : API Development : Device Management",
        CMS,
        "In Progress",
        "Medium",
        4,
        {
          opId: 13640,
          startedAt: addDays(-2),
          links: [
            {
              type: "OpenProject",
              url: "https://projects.innates.my/work_packages/13640",
            },
          ],
          checklist: [
            {
              id: uid(),
              t: "Register device and list devices",
              done: true,
              doneAt: addDays(-1),
            },
            { id: uid(), t: "Retire device and filter by status", done: false },
          ],
        },
      ),
      T(
        "Device Tracking: location history endpoint",
        CMS,
        "In Progress",
        "Medium",
        -2,
        {
          opId: 1380,
          links: [
            {
              type: "OpenProject",
              url: "https://projects.innates.my/work_packages/1380",
            },
          ],
        },
      ),
      T(
        "Build approval flow endpoint (multi-level)",
        OCS,
        "In Progress",
        "High",
        3,
        {
          notes: "Unit tests remaining",
          links: [
            {
              type: "OpenProject",
              url: "https://openproject.example.com/work_packages/1532",
            },
            { type: "Docmost", url: ex("ocs/approval-flow") },
            { type: "Discord", url: "https://discord.com/channels/0/1/456" },
          ],
        },
      ),
      T("Review teammate's PR", OCS, "Active", "Low", 1, {
        links: [
          {
            type: "GitHub / PR",
            url: "https://github.com/example/online-claim-system/pull/42",
          },
          { type: "Discord", url: "https://discord.com/channels/0/1/123" },
        ],
      }),
      T(
        "Recalculate EPF & SOCSO deductions in Payroll Run",
        HR,
        "On Hold",
        "High",
        4,
        {
          notes: "Waiting for HR to confirm the formula",
          links: [
            {
              type: "OpenProject",
              url: "https://openproject.example.com/work_packages/1610",
            },
          ],
        },
      ),
      T("API CRUD Allowance Group", HR, "In Review", "Medium", 6, {
        internId: I1,
        subId: subOf(HR, "Allowance Group"),
        startedAt: addDays(-5),
        submittedAt: at(0, 5),
        createdAt: at(-7),
        notes:
          "CRUD endpoints for allowance groups with validation. Unit tests for the service.\n\nAiman: all endpoints done, tests pass locally. Swagger updated.",
        checklist: [
          { id: uid(), t: "Model + repository", done: true },
          { id: uid(), t: "Controller with validation", done: true },
          { id: uid(), t: "Unit tests", done: true },
          { id: uid(), t: "Update Swagger", done: true },
        ],
        links: [
          {
            type: "GitHub / PR",
            url: "https://github.com/example/hr-payroll/pull/88",
          },
          { type: "Docmost", url: ex("hr/allowance-group") },
        ],
        comments: [
          {
            id: uid(),
            by: "mentor",
            t: "Follow the Role & Department pattern for validation.",
            at: at(-6),
          },
          { id: uid(), by: I1, t: "Done, ready for review.", at: at(0, 5) },
        ],
      }),
      T("API: Payroll Cycle list with filters", HR, "Active", "Medium", 9, {
        id: PCY,
        internId: I1,
        subId: subOf(HR, "Payroll Cycle"),
        waitingOn: null,
        checklist: [
          { id: uid(), t: "page & limit query params", done: false },
          { id: uid(), t: "Filter by year", done: false },
        ],
      }),
      done("Set up local database", HR, I1, null, -20, -23, -21, "Good"),
      done(
        "Read the ERD and write a summary",
        HR,
        I1,
        null,
        -14,
        -18,
        -15,
        "Good",
      ),
      done("API: Zone list", HR, I1, "Zone", -8, -12, -9, "Excellent"),
      done(
        "API: Work Hours CRUD",
        HR,
        I1,
        "Work Hours",
        -3,
        -7,
        -2,
        "Needs work",
        1,
      ),
      T("Practice: Books CRUD API", null, "Active", "Medium", 9, {
        internId: I2,
      }),
      T("UI: Payroll Cycle list with filters", HR, "Active", "Medium", 14, {
        internId: I2,
        subId: subOf(HR, "Payroll Cycle"),
        waitingOn: PCY,
        notes: "Table with year filter and paging. Uses Aiman's API.",
      }),
      T("Fix flight log upload bug", JD, "Active", "High", -1),
      T(
        "Refactor notification module to use a queue",
        OCS,
        "Backlog",
        "Low",
        null,
        { notes: "When there's time" },
      ),
      T("Dependency security patch", VMS, "Complete", "Medium", -3),
    ],
    events: [
      {
        id: uid(),
        title: "Sprint planning",
        date: addDays(2),
        time: "10:00",
        type: "Meeting",
        projectId: null,
        notes: "",
        audience: "all",
      },
      {
        id: uid(),
        title: "Jaga Drone client demo",
        date: addDays(5),
        time: "14:30",
        type: "Meeting",
        projectId: JD,
        notes: "Prepare test drone data",
      },
      {
        id: uid(),
        title: "1:1 with Aiman",
        date: addDays(3),
        time: "16:00",
        type: "Meeting",
        projectId: null,
        notes: "",
        audience: I1,
      },
      {
        id: uid(),
        title: "Training: Redis basics",
        date: addDays(8),
        time: "14:00",
        type: "Other",
        projectId: null,
        notes: "Room 2",
        audience: "all",
      },
      {
        id: uid(),
        title: "Mentor on leave",
        date: addDays(12),
        time: "",
        type: "Leave",
        projectId: null,
        notes: "",
        audience: "all",
      },
    ],
    learnings: [
      {
        id: REST,
        title: "REST API Design",
        stage: "S2 - API & Data",
        category: "API Design",
        status: "Understood",
        date: today(),
        tags: "API, Backend",
        summary: "Resources, methods and status codes.",
        pinned: true,
        kind: "write",
        links: "https://loopback.io/doc/en/lb4/",
        images: [],
        content:
          "### Summary\n- The URL names the **thing**, the method says **what to do** with it\n- Path params identify one resource; query params filter, sort and search\n- Status: `200` list/get, `201` create, `204` update/delete with no body",
      },
      {
        id: uid(),
        title: "Composite indexes in MySQL",
        stage: "S2 - API & Data",
        category: "Database",
        status: "Understood",
        date: addDays(-6),
        tags: "Database, Performance",
        summary: "Which queries a composite index helps.",
        links:
          "https://dev.mysql.com/doc/refman/8.0/en/multiple-column-indexes.html",
        images: [],
        content:
          "### Summary\nA composite index `(a, b)` helps queries that filter on `a` alone, or on `a` and `b`. It does **not** help queries that filter on `b` alone.\n\n```sql\nCREATE INDEX idx_claim_tenant_created\n  ON claims (tenant_id, created_at);\n```",
      },
      {
        id: uid(),
        title: "JWT access + refresh token flow",
        stage: "S3 - Security",
        category: "Auth & Security",
        status: "Understood",
        date: addDays(-12),
        tags: "Auth, Backend",
        summary: "Access token, refresh token and rotation.",
        pinned: true,
        links: "",
        images: [],
        content:
          "### Key ideas\n- Short-lived access token (15 minutes), sent in the header\n- Long-lived refresh token, stored hashed in the DB so it can be revoked\n- **Rotate** the refresh token every time it is used",
      },
      {
        id: uid(),
        title: "Idempotency for Payroll Run",
        stage: "S4 - Architecture",
        category: "Architecture",
        status: "To learn",
        date: addDays(-1),
        tags: "Architecture, Backend",
        links: "",
        images: [],
        content:
          "Make sure a Payroll Run triggered twice does not pay twice.\n\n### To explore\n- Idempotency key in a header\n- Unique constraint `(company_id, cycle_id)`",
      },
      {
        id: uid(),
        title: "LoopBack 4 Documentation",
        stage: "S2 - API & Data",
        category: "API Design",
        status: "Understood",
        date: addDays(-2),
        tags: "API, Backend",
        summary: "The official guide. Start with Controllers and Repositories.",
        kind: "link",
        url: "https://loopback.io/doc/en/lb4/",
        links: "",
        images: [],
        content: "",
      },
    ],
    interns: [
      {
        id: I1,
        name: "Aiman Hakimi",
        role: "Backend",
        moreProjects: [{ projectId: CMS, role: "Backend (support)" }],
        portal: {
          status: "active",
          email: "aiman@example.com",
          since: addDays(-20),
          revokedAt: null,
          hiddenLinks: [],
          learningFolders: ["S1 - Foundation", "S2 - API & Data"],
          showOnboarding: true,
          perms: {
            status: true,
            submit: true,
            comment: true,
            ownTasks: false,
            seeTeam: true,
          },
        },
        portalNote:
          "Good job on the Zone API. Next we do pagination and filters. Read the Docmost page first, then try it on the Payroll Cycle list.",
        portalNoteAt: addDays(-1) + "T01:00:00.000Z",
        mentorComment:
          "Strong with SQL and quick to pick up LoopBack. Asks good questions. Next focus: writing tests before asking for review.",
        university: "UTM",
        course: "Computer Science (Software Engineering)",
        email: "aiman@example.com",
        startDate: addDays(-24),
        endDate: addDays(96),
        projectId: HR,
        status: "Active",
        notes: "Strong in SQL, needs guidance on testing.",
        checklist: chk(7),
      },
      {
        id: I2,
        name: "Nur Sofea",
        role: "Frontend",
        university: "UiTM",
        course: "Computer Science",
        email: "sofea@example.com",
        startDate: addDays(-3),
        endDate: addDays(150),
        projectId: HR,
        status: "Active",
        notes: "",
        checklist: chk(2),
      },
    ],
    notes: [
      {
        id: uid(),
        title: "Sprint planning: points to raise",
        text: "",
        tag: "Meeting",
        pinned: true,
        projectId: null,
        createdAt: addDays(-1) + "T09:00:00.000Z",
        items: [
          { id: uid(), t: "Ask QA for the UAT date", done: false },
          {
            id: uid(),
            t: "Payroll Run idempotency: who owns it?",
            done: false,
          },
          { id: uid(), t: "Share the new API naming guide", done: true },
        ],
      },
      {
        id: uid(),
        title: "Cache client list per tenant",
        text: "The Client Data page reads every zone on load. A short cache per tenant could cut it a lot.",
        tag: "Idea",
        pinned: true,
        projectId: null,
        createdAt: addDays(-3) + "T08:00:00.000Z",
        items: [],
      },
      {
        id: uid(),
        title: "Renew staging SSL before the 20th",
        text: "",
        tag: "Reminder",
        pinned: false,
        projectId: null,
        createdAt: addDays(-2) + "T10:00:00.000Z",
        items: [],
      },
      {
        id: uid(),
        title: "Aiman: show how to write unit tests for services",
        text: "He is fine with SQL. Pair for 30 minutes on testing next week.",
        tag: "Intern",
        pinned: false,
        projectId: HR,
        createdAt: addDays(-4) + "T03:00:00.000Z",
        items: [],
      },
    ],
    portalProgress: [{ id: I1, onboarding: {}, read: {} }],
    profile: [
      {
        id: "me",
        name: "Nurul Maisarah",
        title: "Software Developer",
        email: "",
        phone: "+60 12-345 6789",
        location: "Johor Bahru, Johor",
        role: "Internship Supervisor (SV)",
        joined: "Feb 2026",
        department: "Product & Development",
        about:
          "Software Developer who focuses on backend development and system implementation. Currently mentoring interns, coordinating project development, and driving documentation standards for internal projects.",
        responsibilities: [
          "Supervise and mentor interns",
          "Assign, review and give feedback on tasks",
          "Coordinate project development and documentation",
          "Ensure quality, alignment and delivery of assigned work",
        ],
        skills: [
          "Backend Development",
          "API Development",
          "LoopBack 4",
          "Database (MySQL)",
          "Project Management",
          "Documentation",
          "System Analysis",
        ],
        tools: ["VS Code", "GitLab", "OpenProject", "Discord", "Postman"],
      },
    ],
    learningFolders: (
      [
        ["S1 - Foundation", "general", "Git, tools and how we work."],
        ["S2 - API & Data", "backend", "REST APIs, LoopBack and databases."],
        ["S3 - Security", "backend", "Authentication and authorization."],
        [
          "S4 - Architecture",
          "general",
          "Design decisions for bigger systems.",
        ],
      ] as const
    ).map(([name, pathway, description]) => ({
      id: uid(),
      name,
      pathway,
      description,
    })),
    links: [
      {
        id: uid(),
        category: "Documentation",
        platform: "Docmost",
        name: "Software Space",
        url: "https://docmost.example.com/s/software-space",
        projectId: null,
        notes: "Central documentation for all projects.",
        visibility: "all",
        forInterns: true,
        pinned: true,
        favorite: true,
      },
      {
        id: uid(),
        category: "Documentation",
        platform: "Docmost",
        name: "SOP Software Requirement",
        url: "https://docmost.example.com/s/sop/software-requirement",
        projectId: null,
        notes: "SOP and workflow for creating software requirement.",
        visibility: "all",
        forInterns: true,
      },
      {
        id: uid(),
        category: "Documentation",
        platform: "Docmost",
        name: "Deployment Checklist",
        url: "https://docmost.example.com/s/me/deploy-checklist",
        projectId: null,
        notes: "My own steps before pushing to staging and live.",
        visibility: "private",
        forInterns: false,
      },
      {
        id: uid(),
        category: "Templates",
        platform: "Docmost",
        name: "Template Backend Documentation",
        url: "https://docmost.example.com/s/templates/backend",
        projectId: null,
        notes: "Standard template for backend module documentation.",
        visibility: "all",
        forInterns: true,
        pinned: true,
        favorite: true,
      },
      {
        id: uid(),
        category: "Design Resources",
        platform: "Figma",
        name: "Design Vault",
        url: "https://www.figma.com/files/team/design-vault",
        projectId: null,
        notes: "Collection of project designs, UI references and assets.",
        visibility: "all",
        forInterns: true,
        pinned: true,
      },
      {
        id: uid(),
        category: "Tools & Workspaces",
        platform: "Discord",
        name: "Team Discord server",
        url: "https://discord.com/channels/0",
        projectId: null,
        notes: "#backend and #frontend",
        visibility: "selected",
        internIds: [I1],
        forInterns: true,
      },
      {
        id: uid(),
        category: "Repo",
        name: "Repo HR Payroll",
        url: "https://github.com/example/hr-payroll",
        projectId: HR,
        notes: "",
      },
    ],
  } as Db;
  // Sample timeline for HR Payroll; tasks are linked by title.
  const M = (
    title: string,
    kind: "Design" | "Development" | "Testing" | "Enhancement" | "Release",
    start: number,
    end: number,
    doneOn: number | null = null,
  ) => ({
    id: uid(),
    title,
    kind,
    start: addDays(start),
    end: addDays(end),
    notes: "",
    doneOn: doneOn === null ? null : addDays(doneOn),
  });
  const hrMs = [
    {
      ...M("Setup & core management APIs", "Development", -24, -8),
      version: "1.1.4",
    },
    { ...M("Release Ver.1.1.4", "Release", -6, -6, -6), version: "1.1.4" },
    {
      ...M("Payroll Cycle & Allowance", "Development", -7, 9),
      version: "1.2.0",
    },
    { ...M("EPF / SOCSO deductions", "Enhancement", -2, 6), version: "1.2.0" },
    { ...M("Internal UAT", "Testing", 10, 14), version: "1.2.0" },
    { ...M("Release Ver.1.2.0", "Release", 16, 16), version: "1.2.0" },
  ];
  const hr = db.projects.find((x) => x.id === HR)!;
  hr.milestones = hrMs;
  const link = (re: RegExp, mid: string) =>
    db.tasks
      .filter((t) => t.projectId === HR && re.test(t.title))
      .forEach((t) => (t.milestoneId = mid));
  link(/local database|ERD|Zone list|Work Hours/, hrMs[0].id);
  link(/Payroll Cycle|Allowance Group/, hrMs[2].id);
  link(/EPF/, hrMs[3].id);

  // demo: ticked items on open tasks were ticked on the last working day
  const lastWork = (() => {
    const d = new Date();
    do d.setDate(d.getDate() - 1);
    while (d.getDay() === 0 || d.getDay() === 6);
    return iso(d);
  })();
  db.tasks.forEach((t) => {
    if (t.status !== "Complete" && t.checklist)
      t.checklist = t.checklist.map((c) =>
        c.done ? { ...c, doneAt: lastWork } : c,
      );
  });
  return { db, vault: meta };
}
