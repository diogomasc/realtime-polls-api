CREATE TABLE "options" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"poll_id" uuid NOT NULL,
	"text" varchar NOT NULL,
	"votes" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "nonnegative_votes" CHECK ("options"."votes" >= 0),
	CONSTRAINT "nonempty_text" CHECK (length(trim("options"."text")) > 0)
);
--> statement-breakpoint
CREATE TABLE "polls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"question" varchar NOT NULL,
	"start_date" timestamp with time zone NOT NULL,
	"end_date" timestamp with time zone NOT NULL,
	CONSTRAINT "valid_period" CHECK ("polls"."start_date" < "polls"."end_date"),
	CONSTRAINT "nonempty_question" CHECK (length(trim("polls"."question")) > 0)
);
--> statement-breakpoint
ALTER TABLE "options" ADD CONSTRAINT "options_poll_id_polls_id_fk" FOREIGN KEY ("poll_id") REFERENCES "polls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "options_poll_idx" ON "options" USING btree ("poll_id");