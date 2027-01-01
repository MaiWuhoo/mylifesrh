export const TASK_STATUSES = [
  "Backlog",
  "Active",
  "In Progress",
  "In Review",
  "On Hold",
  "Complete",
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const PRIORITIES = ["High", "Medium", "Low"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const PHASES = [
  "Planning",
  "Development",
  "Testing/UAT",
  "Live",
  "Maintenance",
  "On Hold",
] as const;
export type Phase = (typeof PHASES)[number];

export const ROLES = ["PIC", "Developer"] as const;
export type Role = (typeof ROLES)[number];

export const LINK_CATEGORIES = [
  "Docmost",
  "Discord",
  "Repo",
  "Staging",
  "Production",
  "Other",
] as const;
export const PLINK_GROUPS = [
  "Documentation",
  "Code",
  "Environment",
  "Design",
  "Communication",
  "Other",
];
export const TASK_LINK_TYPES = [
  "OpenProject",
  "Docmost",
  "Discord",
  "GitHub / PR",
  "Figma",
  "Other",
] as const;
export type TaskLinkType = (typeof TASK_LINK_TYPES)[number];

export const LEARNING_CATEGORIES = [
  "Database",
  "API Design",
  "Auth & Security",
  "Architecture",
  "Performance",
  "DevOps",
  "Testing",
  "Other",
] as const;
export const LEARNING_STATUSES = [
  "To learn",
  "Learning",
  "Understood",
] as const;
export type LearningStatus = (typeof LEARNING_STATUSES)[number];

export const EVENT_TYPES = ["Meeting", "Deadline", "Leave", "Other"] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const ONB_STAGES = [
  "Day 1",
  "Week 1",
  "Week 2",
  "Weeks 3–4",
  "Reference",
] as const;
export const ONB_TYPES = [
  "Docmost",
  "Google Doc",
  "Video",
  "Repo",
  "Learning Note",
  "Other",
] as const;
export const ONB_CATEGORIES = [
  "Development Guide",
  "Project Docs",
  "Tools & Setup",
  "Company Policy",
  "Learning",
  "Other",
] as const;
export const ONB_ROLES = ["Backend", "Frontend", "Full-stack"] as const;
export const INTERN_STATUSES = ["Active", "Completed"] as const;
export const ENVS = ["Staging", "Development", "UAT", "Production"] as const;
export const COMPANY_REGISTER = ["DONE", "PENDING", "—"] as const;
export const DEPLOY_STATUSES = ["DEPLOYED", "PENDING", "NOT DEPLOYED"] as const;

/** Dates are stored as "YYYY-MM-DD" strings. */
export type DateStr = string;

/** An AES-GCM encrypted value. Only ciphertext + IV ever reach the database. */
export interface Encrypted {
  ct: string;
  iv: string;
  updatedAt?: DateStr;
}

export interface Base {
  id: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TaskLink {
  type: TaskLinkType;
  url: string;
}

export const QUALITIES = ["Needs work", "Good", "Excellent"] as const;
export type Quality = (typeof QUALITIES)[number];
export interface CheckItem {
  id: string;
  t: string;
  done: boolean;
  /** Day it was ticked (for the daily stand-up). */
  doneAt?: DateStr | null;
}
/** An intern asking for more time on a task. You approve or decline it. */
export interface TaskExtension {
  id: string;
  /** When the intern asked. */
  at: string;
  /** Due date when they asked. */
  from: DateStr | null;
  /** The date they asked for. */
  to: DateStr;
  /** Quick reason picked from the list. */
  kind: string;
  /** What they wrote. */
  reason: string;
  status: "pending" | "approved" | "declined";
  decidedAt?: string;
  /** The date you gave (can differ from `to`). */
  granted?: DateStr | null;
  /** Your note back to the intern. */
  note?: string;
}

export interface TaskComment {
  id: string;
  /** "mentor" = you; otherwise the intern id. */
  by: string;
  t: string;
  at: string;
}

export type TaskEnv = "Staging" | "Live" | "None";
export interface Task extends Base {
  title: string;
  projectId: string | null;
  internId: string | null;
  status: TaskStatus;
  priority: Priority;
  dueDate: DateStr | null;
  startedAt: DateStr | null;
  completedAt: DateStr | null;
  /** Where a finished task is: set from "Mark as done" (mentor only). */
  env?: TaskEnv | null;
  /** Version typed when it was marked done or moved to Live. */
  envVersion?: string;
  /** Short note from "Mark as done", shown in the report. */
  doneNote?: string;
  links: TaskLink[];
  notes: string;
  /** Milestone of the task's project that this task counts towards. */
  milestoneId?: string | null;
  /** Sub-module this task belongs to (Project › Module › Sub). */
  subId?: string | null;
  /** Another task this one is waiting on. */
  waitingOn?: string | null;
  checklist?: CheckItem[];
  /** When the intern sent it for review (status "In Review"). */
  submittedAt?: string | null;
  /** Your rating when you marked it complete. Goes into the HR summary. */
  quality?: Quality | null;
  /** How many times it was sent back. */
  sentBack?: number;
  /** Last day it went back to work after review or done (sent back, reopened). */
  returnedAt?: DateStr | null;
  comments?: TaskComment[];
  /** Written by the intern in the portal. */
  internNotes?: string;
  /** Last time you emailed the intern about this task. */
  emailedAt?: string | null;
  /** Last due/overdue reminder email ("YYYY-MM-DD:due" or "YYYY-MM-DD:over"). */
  remindedOn?: string | null;
  /** Links the intern added (Docmost page, PR…). Your own links stay in `links`. */
  internLinks?: (TaskLink & { name?: string })[];
  /** Your own task, pinned to "My work today" on Home until it's done. */
  /** Extension requests from the intern, newest last. */
  extensions?: TaskExtension[];
  pinned?: boolean;
  /** OpenProject work package number, when the task came from OP sync. */
  opId?: number | null;
  /** The due date OP last gave: a date you changed here yourself is never overwritten. */
  opDue?: string | null;
  /** Each status change with its time (kept from Jan 2027 on), for the OP draft's Progress. */
  statusLog?: { s: TaskStatus; at: string }[];
}

/** A work package you described, kept so a draft can follow it. */
export interface OpExample {
  id: number;
  subject: string;
  project: string;
  closed: boolean;
  /** The description as OP stores it (markdown with some HTML). */
  raw: string;
}

/** One OpenProject work package assigned to you, as last synced. */
export interface OpItem {
  id: number;
  subject: string;
  type: string;
  status: string;
  closed: boolean;
  /** OP project name, e.g. "GEP Online Claim System (OCS)". */
  project: string;
  createdAt: string;
  updatedAt: string;
  /** Length of the description text (0 = empty). */
  descLen: number;
  descPreview: string;
  /** The description's headings and whether each has your own words under it. */
  sections?: { h: string; filled: boolean }[];
  /** The description is (or starts from) the shared template. */
  template?: boolean;
  start?: string | null;
  due?: string | null;
}
/** Your OpenProject connection and the last sync. One doc. */
export interface OpSync extends Base {
  url: string;
  token: string;
  /** OP project name → your project id. */
  projectMap: Record<string, string>;
  /** Make a task for each new work package. */
  autoTasks: boolean;
  items: OpItem[];
  /** Work packages you hid here (you're not really on them). OP is untouched. */
  hidden?: number[];
  /** OP projects you hid whole. */
  hiddenProjects?: string[];
  /** Work packages whose task you deleted: sync won't make it again. */
  noTask?: number[];
  /** Your recent described work packages, as written: the 📋 Draft copies from the closest one. */
  examples?: OpExample[];
  me?: string;
  lastSync?: string | null;
  /** The sync before the last one: "new since last sync" is newer than this. */
  prevSync?: string | null;
  lastError?: string | null;
}

/** Ready-made document types. Their links live on the module itself. */
export type BuiltinDocKey = "epic" | "erd" | "frontend" | "backend" | "api";
/** A ready-made key, or the key of a project's own doc type. */
export type DocKey = string;
/** A document type you added to a project (Flowchart, UAT sign-off…). */
export interface CustomDocType {
  key: string;
  /** Short label on the chips, e.g. "UAT". */
  label: string;
  /** Full name, e.g. "UAT sign-off". */
  long: string;
  /** Hex colour, e.g. "#be123c". */
  color: string;
}
/** Set by hand. With no state, a doc with a link is done and one without is missing. */
export type DocState = "done" | "draft" | "review" | "na";
export interface DocMeta {
  status?: DocState;
  /** Intern id, or "me". */
  owner?: string;
  due?: DateStr | null;
  note?: string;
  /** Link of a custom doc type (ready-made types keep theirs on the module). */
  url?: string;
  /** Checklist items done (ids from the project's docChecks). */
  checks?: string[];
  updatedAt?: string;
}
/** One thing a document must cover, e.g. "BE Flow: process, function and data flow". */
export interface DocCheckItem {
  id: string;
  label: string;
  hint?: string;
}
export type DocMetaMap = Partial<Record<DocKey, DocMeta>>;
export interface SubModule {
  id: string;
  name: string;
  epic: string;
  frontend: string;
  backend: string;
  erd?: string;
  api?: string;
  docs?: DocMetaMap;
  /** Docs this sub-module needs. Unset = same as its module. */
  needs?: DocKey[];
  description?: string;
}
export interface Module {
  id: string;
  name: string;
  subs: SubModule[];
  /** EPIC documentation link (older modules may hold a name here). */
  epic?: string;
  /** FE and BE documentation links for the whole module. */
  frontend?: string;
  backend?: string;
  erd?: string;
  api?: string;
  /** Status, owner and note for each document. */
  docs?: DocMetaMap;
  /** Docs this module needs. Unset = every doc type the project tracks. */
  needs?: DocKey[];
  description?: string;
  start?: DateStr | null;
  due?: DateStr | null;
  /** Who works on it: intern ids, "me" for you. */
  assignees?: string[];
}
export interface ProjectLink {
  id: string;
  group: string;
  name: string;
  url: string;
  notes: string;
  /** Module this document is about. */
  moduleId?: string | null;
  /** Who looks after it: intern id, or "me". */
  owner?: string;
  /** false = hidden from every intern. */
  forInterns?: boolean;
  addedAt?: string;
  updatedAt?: string;
}
export interface Credential {
  id: string;
  env: string;
  url: string;
  role: string;
  username: string;
  notes: string;
  secrets: { password?: Encrypted };
}

export const MILESTONE_KINDS = [
  "Design",
  "Development",
  "Testing",
  "Enhancement",
  "Release",
] as const;
export type MilestoneKind = (typeof MILESTONE_KINDS)[number];
/** A stage of a project. Its status and progress come from the tasks linked to it. */
export interface Milestone {
  id: string;
  title: string;
  kind: MilestoneKind;
  start: DateStr | null;
  end: DateStr | null;
  notes?: string;
  /** Set by hand for a milestone with no tasks (e.g. a release). */
  doneOn?: DateStr | null;
  /** Version this milestone belongs to, e.g. "2.7.6". Empty for none. */
  version?: string;
}

export interface Project extends Base {
  name: string;
  /** Full name, e.g. "Operations Control System". */
  fullName?: string;
  role: Role;
  phase: Phase;
  versionLive: string;
  versionStaging: string;
  nextMilestone: string;
  milestoneDate: DateStr | null;
  blocker: string;
  links: ProjectLink[];
  modules: Module[];
  /** Documents tracked on this project, in column order. Unset = the ready-made ones. */
  docTypes?: DocKey[];
  /** Doc types you added to this project. */
  customDocs?: CustomDocType[];
  /** Checklist for a doc type, e.g. BE: Overview, Flow. Done = every item ticked. */
  docChecks?: Partial<Record<DocKey, DocCheckItem[]>>;
  creds: Credential[];
  /** Project timeline. Older projects have none. */
  milestones?: Milestone[];
  /** Versions whose "update Live version?" prompt you dismissed. */
  liveAskSkipped?: string[];
  /** Team tab: when each intern joined this project and what they look after. */
  team?: TeamMeta[];
  /** Deployment tab: releases you logged. */
  releases?: Release[];
}

export interface TeamMeta {
  internId: string;
  joined: string;
  responsibilities: string[];
}
export interface Release {
  id: string;
  version: string;
  env: "Live" | "Staging";
  date: DateStr;
  notes: string;
  result: "Success" | "Rolled back";
}

export type SecretField = "access" | "eaduan" | "bot";
export interface Zone {
  id: string;
  zone: string;
  url: string;
  server: string;
  telegram: string;
  botName: string;
  botUsername: string;
  /** Reference ID in the client's system, kept to copy and paste. */
  refId?: string;
  /** Company the zone sits under, for clients that group zones by company. */
  company?: string;
  secrets: Partial<Record<SecretField, Encrypted>>;
}
export interface Client extends Base {
  name: string;
  projectId: string | null;
  tenant: string;
  opLink: string;
  companyRegister: string;
  deployStatus: string;
  /** Shown as its own tab on Client Data (for clients with many zones). */
  pinned?: boolean;
  /** Set for a tenant whose zones sit under companies (just names, in order). */
  companies?: string[];
  zones: Zone[];
}

export interface CalEvent extends Base {
  title: string;
  date: DateStr;
  time: string;
  type: EventType;
  projectId: string | null;
  notes: string;
  /** Intern portal: "" = only you, "all" = every intern, or one intern's id (e.g. a 1:1). */
  audience?: string;
}

export interface LearningImage {
  url: string;
  publicId: string;
  width?: number;
  height?: number;
}
export interface Learning extends Base {
  title: string;
  /** Folder the note sits in, e.g. "S1 - Foundation". Empty = no folder. */
  stage?: string;
  category: string;
  status: LearningStatus;
  date: DateStr;
  tags: string;
  content: string;
  links: string;
  images: LearningImage[];
  /** write = text, a4 = PDF or page images, link = an outside page. Older notes have none. */
  kind?: "write" | "a4" | "link";
  /** Link notes: the page it points to. */
  url?: string;
  /** One line shown under the title in lists. */
  summary?: string;
  /** Featured on Overview (and Pinned for interns). */
  pinned?: boolean;
  /** Kept to yourself even if its folder is shared. */
  hidden?: boolean;
  /** A4 notes uploaded as a PDF. */
  pdf?: { url: string; name: string; size: number; publicId?: string } | null;
  /** Saved but not published: only you see it. */
  draft?: boolean;
}

/** A folder for learning notes. Notes point at it by name (`Learning.stage`). */
export interface LearningFolder extends Base {
  name: string;
  /** Learning Library pathway: "frontend", "backend" or "general" (default). */
  pathway?: string;
  /** One line under the folder name. */
  description?: string;
}

export interface OnboardingDoc extends Base {
  stage: string;
  title: string;
  type: string;
  url: string;
  required: boolean;
  description: string;
  learningId: string | null;
  /** Development Guide, Tools & Setup… */
  category?: string;
  /** Which interns get it: empty or ["All"] = everyone; else roles like "Backend". */
  roles?: string[];
  /** Drafts are hidden from interns and their checklists. */
  draft?: boolean;
  /** link = url, upload = file in Cloudinary (url), note = learningId. */
  resource?: "link" | "upload" | "note";
  fileName?: string;
}

export interface PortalPerms {
  /** Move own tasks between To do / In progress. */
  status: boolean;
  /** Send own tasks for review. */
  submit: boolean;
  /** Comment and add links on own tasks. */
  comment: boolean;
  /** Add tasks for themselves. */
  ownTasks: boolean;
  /** See team-mates' tasks on the same project (read only). */
  seeTeam: boolean;
}
/** What an intern can see and do in the OrvexaPath Intern Portal. */
export interface PortalAccess {
  status: "off" | "active" | "revoked";
  /** The Google account they sign in with. */
  email: string;
  since?: string | null;
  revokedAt?: string | null;
  /** Project links NOT shown to the intern (ids). Everything else is shown. */
  hiddenLinks: string[];
  /** Learning folders shared with the intern (names). */
  learningFolders: string[];
  showOnboarding: boolean;
  /** The sections below are shown unless set to false. */
  showProject?: boolean;
  showLinks?: boolean;
  showCalendar?: boolean;
  showLearning?: boolean;
  perms: PortalPerms;
  /** Email you when this intern submits a task for review (default on). */
  emailMe?: boolean;
}

export interface Intern extends Base {
  name: string;
  /** Short name shown on task cards, calendar and chips. Falls back to a guess from `name`. */
  nickname?: string;
  university: string;
  course: string;
  email: string;
  startDate: DateStr;
  endDate: DateStr;
  /** Main project. */
  projectId: string | null;
  /** Other projects this intern also works on, each with its own role. */
  moreProjects?: { projectId: string; role: string }[];
  status: string;
  notes: string;
  checklist: Record<string, boolean>;
  /** Backend / Frontend / Full-stack… shown next to the project. */
  role?: string;
  /** Your comment for the HR summary. */
  mentorComment?: string;
  portal?: PortalAccess;
  /** Short note shown on the intern's portal home. */
  portalNote?: string;
  portalNoteAt?: string | null;
}

export interface LinkItem extends Base {
  category: string;
  name: string;
  url: string;
  projectId: string | null;
  notes: string;
  /** Shown on the Links page of the intern portal (kept in step with `visibility`). */
  forInterns?: boolean;
  /** Docmost, Figma, GitLab… picked from the URL. */
  platform?: string;
  /** private = only you; all = every intern; selected = `internIds` only. */
  visibility?: "private" | "all" | "selected";
  internIds?: string[];
  /** Shown in Pinned Links (yours and the interns'). */
  pinned?: boolean;
  /** Your star. */
  favorite?: boolean;
}

/** A link an intern saved for themselves. Only they see it. */
export interface OwnLink {
  id: string;
  name: string;
  url: string;
  category: string;
  platform: string;
  notes: string;
}

/** What an intern ticked or read in the portal. Document id = intern id. */
export interface PortalProgress extends Base {
  /** Onboarding doc id → done */
  onboarding: Record<string, boolean>;
  /** Learning note id → when it was marked read */
  read: Record<string, string>;
  /** Links the intern starred (link id → true). */
  favLinks?: Record<string, boolean>;
  /** Links the intern saved for themselves. */
  myLinks?: OwnLink[];
  /** Phone and location the intern typed on their profile. */
  profile?: InternContact;
}

export const NOTE_TAGS = ["Meeting", "Idea", "Reminder", "Intern"] as const;
export interface NoteItem {
  id: string;
  t: string;
  done: boolean;
  /** Set once the line was turned into a task. */
  taskId?: string | null;
}
/** A quick note: a line or two, an optional checklist. */
export interface Note extends Base {
  title: string;
  text: string;
  tag: string;
  pinned: boolean;
  items: NoteItem[];
  projectId: string | null;
  /** Set once the whole note was turned into a task. */
  taskId?: string | null;
}

/** Your profile (one record). Interns see your name, title, email and phone. */
export interface MentorProfile extends Base {
  name: string;
  title: string;
  /** Work email shown to interns. Empty = your sign-in email. */
  email: string;
  phone: string;
  location: string;
  role: string;
  joined: string;
  department: string;
  about: string;
  responsibilities: string[];
  skills: string[];
  tools: string[];
}

/** What an intern fills in about themselves in the portal. */
export interface InternContact {
  phone?: string;
  location?: string;
}

export interface VaultMeta {
  salt: string;
  iter: number;
  verifier: Encrypted;
}

/** One table in a weekly report. Cells are plain text; "[like this]" marks a blank to fill. */
export interface ReportSection {
  key: string;
  title: string;
  /** Where the rows came from (shown as a small tag). */
  src: string;
  cols: string[];
  rows: string[][];
}
export interface ReportPart {
  key: string;
  title: string;
  note: string;
  secs: ReportSection[];
}
/** Weekly report for the Monday project leads meeting. */
export interface WeeklyReport extends Base {
  /** ISO week number of the week covered. */
  week: number;
  year: number;
  /** First and last day covered (Mon–Sun before the meeting). */
  from: DateStr;
  to: DateStr;
  /** The Monday meeting. */
  meeting: DateStr;
  /** draft = filled in, not checked · saved = checked · presented = done. */
  status: "draft" | "saved" | "presented";
  preparedBy: string;
  position: string;
  parts: ReportPart[];
  notes: string;
  /** When the rows were last filled in from your tasks. */
  generatedAt: string;
  /** Filled in automatically on Monday (vs. by hand). */
  auto?: boolean;
}

/** A line you typed into a daily stand-up (not from a task). */
export interface StandupLine {
  id: string;
  /** "me" or an intern id. */
  who: string;
  kind: "plan" | "block";
  text: string;
}
/** One row of a stand-up as shown (also kept frozen once presented). */
export interface StandupItem {
  taskId?: string;
  title: string;
  project: string;
  desc: string;
  /** done · early · review · staging · live · returned · ongoing · partial · not · plan */
  state: string;
  stateLabel: string;
  prog: string;
  lines: { mark: "done" | "new" | "todo" | "note"; text: string }[];
  due: string;
  late: boolean;
  off?: boolean;
  /** Sent back or reopened: shown as "↩ Rework" in today's plan. */
  rework?: boolean;
}
export interface StandupPerson {
  who: string;
  name: string;
  role: string;
  yday: StandupItem[];
  plan: StandupItem[];
  blocks: { text: string; action: string; project: string }[];
  done: number;
  total: number;
}
/** Daily software meeting, before 10 AM. Rows come from tasks; only your choices are stored. */
export interface DailyStandup extends Base {
  /** Meeting day. */
  date: DateStr;
  /** First day it looks back on: the last working day, or the last stand-up after leave. */
  prev: DateStr;
  status: "draft" | "presented";
  /** Per task: left out of today's plan, or why it wasn't done. */
  marks: Record<string, { off?: boolean; why?: string }>;
  /** Tasks you added to today's plan by hand. */
  picked: string[];
  lines: StandupLine[];
  notes: string;
  generatedAt: string;
  /** Frozen rows, saved when presented. */
  snap?: StandupPerson[] | null;
  stats?: {
    done: number;
    total: number;
    planned: number;
    blockers: number;
  } | null;
}

export interface Collections {
  tasks: Task;
  projects: Project;
  clients: Client;
  events: CalEvent;
  learnings: Learning;
  learningFolders: LearningFolder;
  onboarding: OnboardingDoc;
  interns: Intern;
  links: LinkItem;
  notes: Note;
  portalProgress: PortalProgress;
  profile: MentorProfile;
  reports: WeeklyReport;
  standups: DailyStandup;
  opsync: OpSync;
}
export type CollectionName = keyof Collections;
export const COLLECTIONS: CollectionName[] = [
  "tasks",
  "projects",
  "clients",
  "events",
  "learnings",
  "learningFolders",
  "onboarding",
  "interns",
  "links",
  "notes",
  "portalProgress",
  "profile",
  "reports",
  "standups",
  "opsync",
];

export type Db = { [K in CollectionName]: Collections[K][] };
