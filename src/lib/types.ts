export const TASK_STATUSES = ["Backlog", "Active", "In Progress", "On Hold", "Complete"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const PRIORITIES = ["High", "Medium", "Low"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const PHASES = ["Planning", "Development", "Testing/UAT", "Live", "Maintenance", "On Hold"] as const;
export type Phase = (typeof PHASES)[number];

export const ROLES = ["PIC", "Developer"] as const;
export type Role = (typeof ROLES)[number];

export const LINK_CATEGORIES = ["Docmost", "Discord", "Repo", "Staging", "Production", "Other"] as const;
export const PLINK_GROUPS = ["Documentation", "Code", "Environment", "Design", "Communication", "Other"];
export const TASK_LINK_TYPES = ["OpenProject", "Docmost", "Discord", "GitHub / PR", "Figma", "Other"] as const;
export type TaskLinkType = (typeof TASK_LINK_TYPES)[number];

export const LEARNING_CATEGORIES = ["Database", "API Design", "Auth & Security", "Architecture", "Performance", "DevOps", "Testing", "Other"] as const;
export const LEARNING_STATUSES = ["To learn", "Learning", "Understood"] as const;
export type LearningStatus = (typeof LEARNING_STATUSES)[number];

export const EVENT_TYPES = ["Meeting", "Deadline", "Leave", "Other"] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const ONB_STAGES = ["Day 1", "Week 1", "Week 2", "Weeks 3–4", "Reference"] as const;
export const ONB_TYPES = ["Docmost", "Google Doc", "Video", "Repo", "Learning Note", "Other"] as const;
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

export interface Intern extends Base {
  name: string;
  university: string;
  course: string;
  email: string;
  startDate: DateStr;
  endDate: DateStr;
  projectId: string | null;
  status: string;
  notes: string;
  checklist: Record<string, boolean>;
}

export interface LinkItem extends Base {
  category: string;
  name: string;
  url: string;
  projectId: string | null;
  notes: string;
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
}
export type CollectionName = keyof Collections;
export const COLLECTIONS: CollectionName[] = ["tasks", "projects", "clients", "events", "learnings", "learningFolders", "onboarding", "interns", "links"];

export type Db = { [K in CollectionName]: Collections[K][] };
