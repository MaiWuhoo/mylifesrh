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
}
export interface TaskComment {
  id: string;
  /** "mentor" = you; otherwise the intern id. */
  by: string;
  t: string;
  at: string;
}

export interface Task extends Base {
  title: string;
  projectId: string | null;
  internId: string | null;
  status: TaskStatus;
  priority: Priority;
  dueDate: DateStr | null;
  startedAt: DateStr | null;
  completedAt: DateStr | null;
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
  comments?: TaskComment[];
  /** Written by the intern in the portal. */
  internNotes?: string;
  /** Last time you emailed the intern about this task. */
  emailedAt?: string | null;
  /** Links the intern added (Docmost page, PR…). Your own links stay in `links`. */
  internLinks?: (TaskLink & { name?: string })[];
}

export interface SubModule {
  id: string;
  name: string;
  epic: string;
  frontend: string;
  backend: string;
}
export interface Module {
  id: string;
  name: string;
  subs: SubModule[];
}
export interface ProjectLink {
  id: string;
  group: string;
  name: string;
  url: string;
  notes: string;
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
  role: Role;
  phase: Phase;
  versionLive: string;
  versionStaging: string;
  nextMilestone: string;
  milestoneDate: DateStr | null;
  blocker: string;
  links: ProjectLink[];
  modules: Module[];
  creds: Credential[];
  /** Project timeline. Older projects have none. */
  milestones?: Milestone[];
  /** Versions whose "update Live version?" prompt you dismissed. */
  liveAskSkipped?: string[];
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
}

/** A folder for learning notes. Notes point at it by name (`Learning.stage`). */
export interface LearningFolder extends Base {
  name: string;
}

export interface OnboardingDoc extends Base {
  stage: string;
  title: string;
  type: string;
  url: string;
  required: boolean;
  description: string;
  learningId: string | null;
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
  /** Shown on the Links page of the intern portal. */
  forInterns?: boolean;
}

/** What an intern ticked or read in the portal. Document id = intern id. */
export interface PortalProgress extends Base {
  /** Onboarding doc id → done */
  onboarding: Record<string, boolean>;
  /** Learning note id → when it was marked read */
  read: Record<string, string>;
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

export interface VaultMeta {
  salt: string;
  iter: number;
  verifier: Encrypted;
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
];

export type Db = { [K in CollectionName]: Collections[K][] };
