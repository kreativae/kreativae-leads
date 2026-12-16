CREATE TABLE "quote_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"description" text NOT NULL,
	"details" text,
	"unit_price_cents" integer DEFAULT 0 NOT NULL,
	"billing" text DEFAULT 'one_time' NOT NULL,
	"included" boolean DEFAULT false NOT NULL,
	"uses" integer DEFAULT 0 NOT NULL,
	"last_used_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "quote_products_key_key" ON "quote_products" USING btree ("key");--> statement-breakpoint
-- Kreativ.ae - Digital Agency — Produtos iniciais: itens do modelo de orçamento da empresa.
INSERT INTO "quote_products" ("key", "description", "details", "included") VALUES
	('site institucional + ecommerce', 'SITE INSTITUCIONAL + ECOMMERCE', 'Divulgue os seus principais serviços e produtos online', false),
	('plataforma de blog', 'PLATAFORMA DE BLOG', 'Comunique-se com seu público utilizando um blog responsivo', true),
	('video tutorial', 'VIDEO TUTORIAL', 'Vídeo com passo a passo de como fazer ajustes no seu próprio site', true),
	('plugins e ferramentas pro', 'PLUGINS E FERRAMENTAS PRO', 'Todas as ferramentas e plugins utilizados no projeto serão PRO', true),
	('front-end / back-end', 'FRONT-END / BACK-END', 'Entregamos a codificação e gestão completa do site', true),
	('proteção ssl', 'PROTEÇÃO SSL', 'Protocolo de segurança para o site, plataforma e emails enviados', true),
	('manutenção recorrente', 'MANUTENÇÃO RECORRENTE', 'Mantemos o seu site atualizado e com backups mensais', true)
ON CONFLICT ("key") DO NOTHING;
