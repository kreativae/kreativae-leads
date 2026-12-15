ALTER TABLE "quotes" ADD COLUMN "code" text;--> statement-breakpoint
CREATE UNIQUE INDEX "quotes_code_key" ON "quotes" USING btree ("code");