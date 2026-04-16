import { pgTable, serial, timestamp, varchar, text, integer, jsonb, index } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// 访谈记录表
export const interviewRecords = pgTable(
  "interview_records",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    employee_name: varchar("employee_name", { length: 128 }).notNull(),
    department: varchar("department", { length: 128 }).notNull(),
    position: varchar("position", { length: 128 }).notNull(),
    interview_date: varchar("interview_date", { length: 32 }).notNull(),
    interviewer: varchar("interviewer", { length: 128 }),
    status: varchar("status", { length: 32 }).notNull().default("in_progress"),
    answers: jsonb("answers"),
    summary_md: text("summary_md"),
    score_table_md: text("score_table_md"),
    audio_zip_path: varchar("audio_zip_path", { length: 512 }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("interview_records_employee_name_idx").on(table.employee_name),
    index("interview_records_department_idx").on(table.department),
    index("interview_records_interview_date_idx").on(table.interview_date),
    index("interview_records_created_at_idx").on(table.created_at),
  ]
);

// 访谈问题表
export const interviewQuestions = pgTable(
  "interview_questions",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    category: varchar("category", { length: 128 }).notNull(),
    category_order: integer("category_order").notNull(),
    question_order: integer("question_order").notNull(),
    title: varchar("title", { length: 256 }).notNull(),
    concept: text("concept"),
    example: text("example"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("interview_questions_category_idx").on(table.category),
    index("interview_questions_order_idx").on(table.category_order, table.question_order),
  ]
);

// 录音文件表
export const interviewAudios = pgTable(
  "interview_audios",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    record_id: varchar("record_id", { length: 36 }).notNull().references(() => interviewRecords.id, { onDelete: "cascade" }),
    question_id: varchar("question_id", { length: 36 }).notNull().references(() => interviewQuestions.id, { onDelete: "cascade" }),
    file_name: varchar("file_name", { length: 256 }).notNull(),
    storage_path: varchar("storage_path", { length: 512 }).notNull(),
    duration: integer("duration"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("interview_audios_record_id_idx").on(table.record_id),
    index("interview_audios_question_id_idx").on(table.question_id),
  ]
);

export const healthCheck = pgTable("health_check", {
	id: serial().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
});
