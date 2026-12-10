-- WhatsApp sai da Cloud API da Meta e passa pela Evolution API: cada conta
-- vira uma instancia da Evolution. As colunas da Meta saem; as contas
-- existentes ficam (com instance_name nulo) pra nao perder o vinculo das
-- conversas — basta editar a conta e informar a instancia.
ALTER TABLE "wa_accounts" ADD COLUMN IF NOT EXISTS "instance_name" text;--> statement-breakpoint
ALTER TABLE "wa_accounts" ADD COLUMN IF NOT EXISTS "instance_token" text;--> statement-breakpoint
ALTER TABLE "wa_accounts" ADD COLUMN IF NOT EXISTS "connection_state" text;--> statement-breakpoint
DROP INDEX IF EXISTS "wa_accounts_phone_number_id_key";--> statement-breakpoint
ALTER TABLE "wa_accounts" DROP COLUMN IF EXISTS "phone_number_id";--> statement-breakpoint
ALTER TABLE "wa_accounts" DROP COLUMN IF EXISTS "waba_id";--> statement-breakpoint
ALTER TABLE "wa_accounts" DROP COLUMN IF EXISTS "access_token";--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "wa_accounts_instance_name_key" ON "wa_accounts" USING btree ("instance_name");--> statement-breakpoint
DELETE FROM "settings" WHERE "key" IN ('wa_app_secret', 'wa_phone_number_id', 'wa_waba_id', 'wa_access_token', 'automation_wa_template_br_name', 'automation_wa_template_br_lang', 'automation_wa_template_pt_name', 'automation_wa_template_pt_lang');
