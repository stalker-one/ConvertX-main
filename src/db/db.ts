// In-memory store replacing bun:sqlite for Node.js runtime compatibility.
// Data is ephemeral and resets when the container restarts.

interface UserRow {
  id: number;
  email: string;
  password: string;
  email_verified: number;
}

export type VerificationPurpose = "signup" | "login" | "email_change";

export interface EmailVerificationRow {
  id: number;
  user_id: number;
  email: string;
  purpose: VerificationPurpose;
  code_hash: string;
  attempts: number;
  expires_at: string;
  consumed: number;
  created_at: string;
}

interface JobRow {
  id: number;
  user_id: number;
  date_created: string;
  status: string;
  num_files: number;
}

interface FileNameRow {
  id: number;
  job_id: number;
  file_name: string;
  output_file_name: string;
  status: string;
}

type AnyRow = Record<string, unknown>;

const users: UserRow[] = [];
const jobs: JobRow[] = [];
const fileNames: FileNameRow[] = [];
const emailVerifications: EmailVerificationRow[] = [];

let nextUserId = 1;
let nextJobId = 1;
let nextFileNameId = 1;
let nextVerificationId = 1;

function normalizeParams(args: unknown[]): unknown[] {
  return args;
}

function executeQuery(sql: string, rawArgs: unknown[]) {
  const args = normalizeParams(rawArgs);
  const normalized = sql.replace(/\s+/g, " ").trim();

  // USERS
  if (/^SELECT \* FROM users$/i.test(normalized)) {
    return users.map((u) => ({ ...u }));
  }
  if (/^SELECT \* FROM users WHERE id = \?$/i.test(normalized)) {
    const id = Number(args[0]);
    return users.filter((u) => u.id === id).map((u) => ({ ...u }));
  }
  if (/^SELECT \* FROM users WHERE email = \?$/i.test(normalized)) {
    const email = String(args[0] ?? "");
    return users.filter((u) => u.email === email).map((u) => ({ ...u }));
  }
  if (/^SELECT id FROM users WHERE email = \?$/i.test(normalized)) {
    const email = String(args[0] ?? "");
    return users.filter((u) => u.email === email).map((u) => ({ id: u.id }));
  }
  if (/^INSERT INTO users \(email, password\) VALUES \(\?, \?\)(?: RETURNING id)?$/i.test(normalized)) {
    const row: UserRow = {
      id: nextUserId++,
      email: String(args[0] ?? ""),
      password: String(args[1] ?? ""),
      email_verified: 0,
    };
    users.push(row);
    return [{ id: row.id }];
  }
  const updateUsersMatch = normalized.match(/^UPDATE users SET (.+) WHERE id\s*=\s*\?$/i);
  if (updateUsersMatch && updateUsersMatch[1]) {
    const setClause = updateUsersMatch[1];
    const fields = setClause.split(",").map((part) => part.trim().split("=")[0]?.trim() ?? "");
    const targetId = Number(args[fields.length]);
    const user = users.find((u) => u.id === targetId);
    if (user) {
      fields.forEach((field, idx) => {
        if (field === "email") user.email = String(args[idx] ?? "");
        if (field === "password") user.password = String(args[idx] ?? "");
        if (field === "email_verified") user.email_verified = Number(args[idx] ?? 0) ? 1 : 0;
      });
    }
    return [];
  }

  // JOBS
  if (/^INSERT INTO jobs \(user_id, date_created\) VALUES \(\?, \?\)$/i.test(normalized)) {
    const row: JobRow = {
      id: nextJobId++,
      user_id: Number(args[0]),
      date_created: String(args[1] ?? new Date().toISOString()),
      status: "not started",
      num_files: 0,
    };
    jobs.push(row);
    return [{ id: row.id }];
  }
  if (/^INSERT INTO jobs \(user_id, date_created, num_files, status\) VALUES \(\?, \?, \?, \?\)(?: RETURNING id)?$/i.test(normalized)) {
    const row: JobRow = {
      id: nextJobId++,
      user_id: Number(args[0]),
      date_created: String(args[1] ?? new Date().toISOString()),
      num_files: Number(args[2] ?? 0),
      status: String(args[3] ?? "not started"),
    };
    jobs.push(row);
    return [{ id: row.id }];
  }
  if (/^SELECT id FROM jobs WHERE user_id = \? ORDER BY id DESC$/i.test(normalized)) {
    const userId = Number(args[0]);
    return jobs
      .filter((j) => j.user_id === userId)
      .sort((a, b) => b.id - a.id)
      .map((j) => ({ id: j.id }));
  }
  if (/^SELECT \* FROM jobs$/i.test(normalized)) {
    return jobs.map((j) => ({ ...j }));
  }
  if (/^SELECT \* FROM jobs WHERE user_id = \?$/i.test(normalized)) {
    const userId = Number(args[0]);
    return jobs.filter((j) => j.user_id === userId).map((j) => ({ ...j }));
  }
  if (/^SELECT \* FROM jobs WHERE id = \? AND user_id = \?$/i.test(normalized)) {
    const id = Number(args[0]);
    const userId = Number(args[1]);
    return jobs.filter((j) => j.id === id && j.user_id === userId).map((j) => ({ ...j }));
  }
  if (/^SELECT \* FROM jobs WHERE user_id = \? AND id = \?$/i.test(normalized)) {
    const userId = Number(args[0]);
    const id = Number(args[1]);
    return jobs.filter((j) => j.user_id === userId && j.id === id).map((j) => ({ ...j }));
  }
  if (/^SELECT \* FROM jobs WHERE date_created < \?$/i.test(normalized)) {
    const cutoff = String(args[0] ?? "");
    return jobs.filter((j) => j.date_created < cutoff).map((j) => ({ ...j }));
  }
  if (/^UPDATE jobs SET num_files = \?1, status = 'pending' WHERE id = \?2$/i.test(normalized)) {
    const numFiles = Number(args[0]);
    const id = Number(args[1]);
    const job = jobs.find((j) => j.id === id);
    if (job) {
      job.num_files = numFiles;
      job.status = "pending";
    }
    return [];
  }
  if (/^UPDATE jobs SET status = 'completed' WHERE id = \?1$/i.test(normalized)) {
    const id = Number(args[0]);
    const job = jobs.find((j) => j.id === id);
    if (job) {
      job.status = "completed";
    }
    return [];
  }
  if (/^DELETE FROM jobs WHERE id = \?$/i.test(normalized)) {
    const id = Number(args[0]);
    const idx = jobs.findIndex((j) => j.id === id);
    if (idx !== -1) jobs.splice(idx, 1);
    for (let i = fileNames.length - 1; i >= 0; i--) {
      if (fileNames[i]?.job_id === id) fileNames.splice(i, 1);
    }
    return [];
  }

  // FILE_NAMES
  if (/^SELECT \* FROM file_names$/i.test(normalized)) {
    return fileNames.map((f) => ({ ...f }));
  }
  if (/^SELECT \* FROM file_names WHERE job_id = \?$/i.test(normalized)) {
    const jobId = Number(args[0]);
    return fileNames.filter((f) => f.job_id === jobId).map((f) => ({ ...f }));
  }
  if (/^INSERT INTO file_names \(job_id, file_name, output_file_name, status\) VALUES \(\?1?, \?2?, \?3?, \?4?\)$/i.test(normalized)) {
    const row: FileNameRow = {
      id: nextFileNameId++,
      job_id: Number(args[0]),
      file_name: String(args[1] ?? ""),
      output_file_name: String(args[2] ?? ""),
      status: String(args[3] ?? "not started"),
    };
    fileNames.push(row);
    return [{ id: row.id }];
  }

  console.warn(`[in-memory db] Unhandled SQL query: ${normalized}`);
  return [];
}

interface Statement<T = AnyRow> {
  as<U>(cls: new () => U): Statement<U>;
  get(...args: unknown[]): T | null;
  all(...args: unknown[]): T[];
  run(...args: unknown[]): { changes: number };
}

function makeStatement<T = AnyRow>(sql: string, cls?: new () => T): Statement<T> {
  const wrap = (row: AnyRow): T => {
    if (cls) {
      const instance = new cls();
      return Object.assign(instance as object, row) as T;
    }
    return row as T;
  };

  return {
    as<U>(nextCls: new () => U) {
      return makeStatement<U>(sql, nextCls);
    },
    get(...args: unknown[]) {
      const rows = executeQuery(sql, args);
      return rows[0] ? wrap(rows[0]) : null;
    },
    all(...args: unknown[]) {
      return executeQuery(sql, args).map(wrap);
    },
    run(...args: unknown[]) {
      executeQuery(sql, args);
      return { changes: 1 };
    },
  };
}

export interface InMemoryDatabase {
  query(sql: string): Statement;
  exec(sql: string): void;
  close(): void;
}

export function initializeDatabase(_db: InMemoryDatabase): void {
  // No-op for in-memory store
}

const db: InMemoryDatabase = {
  query(sql: string) {
    return makeStatement(sql);
  },
  exec(_sql: string) {
    // No-op
  },
  close() {
    // No-op
  },
};

export function setUserEmailVerified(userId: number, verified: boolean): void {
  const user = users.find((u) => u.id === userId);
  if (user) {
    user.email_verified = verified ? 1 : 0;
  }
}

export function invalidatePendingVerifications(
  userId: number,
  email: string,
  purpose: VerificationPurpose,
): void {
  const normEmail = email.trim().toLowerCase();
  for (const row of emailVerifications) {
    if (row.user_id === userId && row.email === normEmail && row.purpose === purpose && row.consumed === 0) {
      row.consumed = 1;
    }
  }
}

export function createVerificationRecord(input: {
  userId: number;
  email: string;
  purpose: VerificationPurpose;
  codeHash: string;
  expiresAt: string;
}): EmailVerificationRow {
  const normEmail = input.email.trim().toLowerCase();
  invalidatePendingVerifications(input.userId, normEmail, input.purpose);
  const row: EmailVerificationRow = {
    id: nextVerificationId++,
    user_id: input.userId,
    email: normEmail,
    purpose: input.purpose,
    code_hash: input.codeHash,
    attempts: 0,
    expires_at: input.expiresAt,
    consumed: 0,
    created_at: new Date().toISOString(),
  };
  emailVerifications.push(row);
  // Keep bounded memory footprint
  if (emailVerifications.length > 5000) {
    emailVerifications.splice(0, emailVerifications.length - 5000);
  }
  return { ...row };
}

export function getLatestVerification(
  userId: number,
  email: string,
  purpose: VerificationPurpose,
): EmailVerificationRow | null {
  const normEmail = email.trim().toLowerCase();
  for (let i = emailVerifications.length - 1; i >= 0; i--) {
    const row = emailVerifications[i];
    if (row && row.user_id === userId && row.email === normEmail && row.purpose === purpose) {
      return { ...row };
    }
  }
  return null;
}

export function incrementVerificationAttempts(id: number, maxAttempts: number): number {
  const row = emailVerifications.find((r) => r.id === id);
  if (!row) return maxAttempts;
  row.attempts += 1;
  if (row.attempts >= maxAttempts) {
    row.consumed = 1;
  }
  return row.attempts;
}

export function consumeVerificationRecord(id: number): void {
  const row = emailVerifications.find((r) => r.id === id);
  if (row) {
    row.consumed = 1;
  }
}

console.warn("[ConvertX] Using in-memory database (bun:sqlite replaced for Node.js runtime).");

export default db;
