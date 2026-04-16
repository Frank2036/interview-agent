import { relations } from "drizzle-orm/relations";
import { interviewRecords, interviewAudios, interviewQuestions } from "./schema";

export const interviewAudiosRelations = relations(interviewAudios, ({one}) => ({
	interviewRecord: one(interviewRecords, {
		fields: [interviewAudios.recordId],
		references: [interviewRecords.id]
	}),
	interviewQuestion: one(interviewQuestions, {
		fields: [interviewAudios.questionId],
		references: [interviewQuestions.id]
	}),
}));

export const interviewRecordsRelations = relations(interviewRecords, ({many}) => ({
	interviewAudios: many(interviewAudios),
}));

export const interviewQuestionsRelations = relations(interviewQuestions, ({many}) => ({
	interviewAudios: many(interviewAudios),
}));