ALTER TABLE "quote_items" ADD COLUMN "included" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN "vat_rate" integer DEFAULT 0 NOT NULL;