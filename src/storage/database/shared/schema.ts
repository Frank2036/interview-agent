import { pgTable, serial, timestamp, index, foreignKey, pgPolicy, varchar, integer, jsonb, text, boolean } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"



export const healthCheck = pgTable("health_check", {
	id: serial().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
});

export const interviewAudios = pgTable("interview_audios", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	recordId: varchar("record_id", { length: 36 }).notNull(),
	questionId: varchar("question_id", { length: 36 }).notNull(),
	fileName: varchar("file_name", { length: 256 }).notNull(),
	storagePath: varchar("storage_path", { length: 512 }).notNull(),
	duration: integer(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("interview_audios_question_id_idx").using("btree", table.questionId.asc().nullsLast().op("text_ops")),
	index("interview_audios_record_id_idx").using("btree", table.recordId.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.recordId],
			foreignColumns: [interviewRecords.id],
			name: "interview_audios_record_id_interview_records_id_fk"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.questionId],
			foreignColumns: [interviewQuestions.id],
			name: "interview_audios_question_id_interview_questions_id_fk"
		}).onDelete("cascade"),
	pgPolicy("interview_audios_允许公开删除", { as: "permissive", for: "delete", to: ["public"], using: sql`true` }),
	pgPolicy("interview_audios_允许公开更新", { as: "permissive", for: "update", to: ["public"] }),
	pgPolicy("interview_audios_允许公开写入", { as: "permissive", for: "insert", to: ["public"] }),
	pgPolicy("interview_audios_允许公开读取", { as: "permissive", for: "select", to: ["public"] }),
]);

export const interviewRecords = pgTable("interview_records", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	employeeName: varchar("employee_name", { length: 128 }).notNull(),
	department: varchar({ length: 128 }).notNull(),
	position: varchar({ length: 128 }).notNull(),
	interviewDate: varchar("interview_date", { length: 32 }).notNull(),
	interviewer: varchar({ length: 128 }),
	status: varchar({ length: 32 }).default('in_progress').notNull(),
	answers: jsonb(),
	summaryMd: text("summary_md"),
	scoreTableMd: text("score_table_md"),
	audioZipPath: varchar("audio_zip_path", { length: 512 }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }),
	joinDate: varchar("join_date", { length: 32 }),
}, (table) => [
	index("interview_records_created_at_idx").using("btree", table.createdAt.asc().nullsLast().op("timestamptz_ops")),
	index("interview_records_department_idx").using("btree", table.department.asc().nullsLast().op("text_ops")),
	index("interview_records_employee_name_idx").using("btree", table.employeeName.asc().nullsLast().op("text_ops")),
	index("interview_records_interview_date_idx").using("btree", table.interviewDate.asc().nullsLast().op("text_ops")),
	pgPolicy("interview_records_允许公开删除", { as: "permissive", for: "delete", to: ["public"], using: sql`true` }),
	pgPolicy("interview_records_允许公开更新", { as: "permissive", for: "update", to: ["public"] }),
	pgPolicy("interview_records_允许公开写入", { as: "permissive", for: "insert", to: ["public"] }),
	pgPolicy("interview_records_允许公开读取", { as: "permissive", for: "select", to: ["public"] }),
]);

export const interviewQuestions = pgTable("interview_questions", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	category: varchar({ length: 128 }).notNull(),
	categoryOrder: integer("category_order").notNull(),
	questionOrder: integer("question_order").notNull(),
	title: varchar({ length: 256 }).notNull(),
	concept: text(),
	example: text(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }),
	section: varchar({ length: 128 }),
	hasRating: boolean("has_rating").default(false),
	hasPriority: boolean("has_priority").default(false),
	priority: varchar({ length: 10 }),
	question: text(),
}, (table) => [
	index("interview_questions_category_idx").using("btree", table.category.asc().nullsLast().op("text_ops")),
	index("interview_questions_order_idx").using("btree", table.categoryOrder.asc().nullsLast().op("int4_ops"), table.questionOrder.asc().nullsLast().op("int4_ops")),
	pgPolicy("interview_questions_允许公开删除", { as: "permissive", for: "delete", to: ["public"], using: sql`true` }),
	pgPolicy("interview_questions_允许公开更新", { as: "permissive", for: "update", to: ["public"] }),
	pgPolicy("interview_questions_允许公开写入", { as: "permissive", for: "insert", to: ["public"] }),
	pgPolicy("interview_questions_允许公开读取", { as: "permissive", for: "select", to: ["public"] }),
]);
