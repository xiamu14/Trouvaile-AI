CREATE TABLE "group_tag" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "group_tag" ADD CONSTRAINT "group_tag_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "group_tag_user_id_idx" ON "group_tag" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "group_tag_user_name_idx" ON "group_tag" USING btree ("user_id","name");