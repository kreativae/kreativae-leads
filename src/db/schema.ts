import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const searches = pgTable("searches", {
  id: uuid("id").primaryKey().defaultRandom(),
  segment: text("segment").notNull(),
  city: text("city").notNull(),
  state: text("state"),
  country: text("country").notNull().default("BR"),
  source: text("source").notNull().default("osm"), // osm | places
  mode: text("mode").notNull().default("city"), // city | radius
  lat: doublePrecision("lat"),
  lon: doublePrecision("lon"),
  radiusKm: doublePrecision("radius_km"),
  status: text("status").notNull().default("running"), // running | done | failed
  // Rodada da consulta: 0 usa o rotulo do segmento, 1+ usam formulacoes
  // alternativas para passar do teto de 60 do Google Places.
  round: integer("round").notNull().default(0),
  resultsCount: integer("results_count").notNull().default(0),
  newCount: integer("new_count").notNull().default(0),
  withPhoneCount: integer("with_phone_count").notNull().default(0),
  withWhatsappCount: integer("with_whatsapp_count").notNull().default(0),
  noWebsiteCount: integer("no_website_count").notNull().default(0),
  durationMs: integer("duration_ms"),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const leads = pgTable(
  "leads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    searchId: uuid("search_id").references(() => searches.id, {
      onDelete: "set null",
    }),
    osmId: text("osm_id").notNull(),
    companyName: text("company_name").notNull(),
    ownerName: text("owner_name"),
    segment: text("segment").notNull(),
    city: text("city"),
    state: text("state"),
    country: text("country").notNull().default("BR"),
    address: text("address"),
    neighborhood: text("neighborhood"),
    postcode: text("postcode"),
    lat: doublePrecision("lat"),
    lon: doublePrecision("lon"),
    phone: text("phone"),
    phoneAlt: text("phone_alt"),
    whatsapp: text("whatsapp"), // digits only, country code included
    // declared = empresa declarou (tag contact:whatsapp ou link wa.me);
    // inferred = deduzido do formato de celular.
    whatsappSource: text("whatsapp_source"),
    email: text("email"),
    website: text("website"),
    instagram: text("instagram"),
    facebook: text("facebook"),
    linkedin: text("linkedin"),
    openingHours: text("opening_hours"),
    rating: doublePrecision("rating"),
    reviewsCount: integer("reviews_count"),
    priceLevel: text("price_level"),
    googleMapsUri: text("google_maps_uri"),
    categoryRaw: text("category_raw"),
    extra: jsonb("extra"),
    contactScore: integer("contact_score").notNull().default(0),
    enrichedAt: timestamp("enriched_at", { withTimezone: true }),
    igUsername: text("ig_username"),
    igFollowers: integer("ig_followers"),
    igMediaCount: integer("ig_media_count"),
    igBiography: text("ig_biography"),
    igCheckedAt: timestamp("ig_checked_at", { withTimezone: true }),
    websiteScore: integer("website_score"),
    websiteGrade: text("website_grade"), // modern | outdated | critical
    websiteChecks: jsonb("website_checks"),
    analyzedAt: timestamp("analyzed_at", { withTimezone: true }),
    opportunity: text("opportunity").notNull().default("unreviewed"), // no_website | outdated | modern | unreviewed
    status: text("status").notNull().default("new"), // new | contacted | negotiating | won | lost
    notes: text("notes"),
    // Automacao (Abordagem pronta disparada por WhatsApp ou e-mail): estes
    // 3 campos so registram o resultado mais recente pra exibir no proprio
    // lead; o historico completo fica no system_logs.
    automationStatus: text("automation_status"), // pending | done | failed
    automationChannel: text("automation_channel"), // whatsapp | email
    automationAt: timestamp("automation_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("leads_osm_id_key").on(t.osmId)],
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value"),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Um numero de WhatsApp da empresa = uma instancia na Evolution API. A URL do
 * servidor e a API key global ficam em "settings" (evolution_url /
 * evolution_api_key); aqui so o que e de cada numero.
 */
export const waAccounts = pgTable(
  "wa_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    label: text("label").notNull(), // "Brasil", "Portugal" — soh para a UI
    // Nome da instancia na Evolution. Nulo so em conta antiga (da epoca da
    // Meta) que ainda nao foi reconfigurada.
    instanceName: text("instance_name"),
    // apikey propria da instancia (o "hash" que a Evolution devolve ao
    // criar). Opcional: sem ela usa a API key global.
    instanceToken: text("instance_token"),
    displayPhone: text("display_phone"), // "+55 11 3042-0065" — cosmetico
    // Ultimo estado avisado pelo webhook (open | connecting | close).
    connectionState: text("connection_state"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("wa_accounts_instance_name_key").on(t.instanceName)],
);

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contactPhone: text("contact_phone").notNull(), // digits with country code
    contactName: text("contact_name"),
    leadId: uuid("lead_id").references(() => leads.id, {
      onDelete: "set null",
    }),
    // Qual dos NOSSOS numeros recebeu esta conversa. Sem isso nao daria para
    // saber por qual numero responder, nem separar duas conversas que por
    // coincidencia usem o mesmo contactPhone em contas diferentes.
    waAccountId: uuid("wa_account_id").references(() => waAccounts.id, {
      onDelete: "set null",
    }),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }),
    lastMessagePreview: text("last_message_preview"),
    lastInboundAt: timestamp("last_inbound_at", { withTimezone: true }),
    unreadCount: integer("unread_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("conversations_contact_phone_account_key").on(
      t.contactPhone,
      t.waAccountId,
    ),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    direction: text("direction").notNull(), // in | out
    body: text("body").notNull(),
    waMessageId: text("wa_message_id"),
    status: text("status").notNull().default("sent"), // sent | delivered | read | received
    // "text" (padrao) ou o tipo de midia (image | document | audio | video |
    // sticker). Midia sempre tem mediaUrl preenchida (copia nossa, hospedada
    // no Blob) — body guarda a legenda quando existe, ou "" quando nao.
    type: text("type").notNull().default("text"),
    mediaUrl: text("media_url"),
    mimeType: text("mime_type"),
    fileName: text("file_name"),
    // Quando o WhatsApp avisou que chegou no aparelho do cliente / que ele
    // leu (status "delivered" / "read" do webhook) — os dois tiques.
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("messages_wa_message_id_key").on(t.waMessageId)],
);

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: text("role").notNull().default("member"), // owner | member
    totpSecret: text("totp_secret"),
    totpEnabled: text("totp_enabled").notNull().default("no"),
    mustChangePassword: text("must_change_password").notNull().default("no"),
    failedAttempts: integer("failed_attempts").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("users_email_key").on(t.email)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tokenHash: text("token_hash").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    userAgent: text("user_agent"),
    ip: text("ip"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [uniqueIndex("sessions_token_hash_key").on(t.tokenHash)],
);

export const totpChallenges = pgTable("totp_challenges", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  // Guarda o challenge da cerimonia WebAuthn quando o segundo fator dessa
  // tentativa de login e feito por Face ID/Windows Hello em vez de TOTP —
  // e o mesmo desafio "2FA pendente", so com outro jeito de completar.
  webauthnChallenge: text("webauthn_challenge"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Uma chave de acesso (passkey) por dispositivo — Face ID, Windows Hello,
 * Touch ID etc. via WebAuthn. A chave privada nunca sai do dispositivo do
 * usuario; aqui so fica a chave publica e o contador anti-replay.
 */
export const webauthnCredentials = pgTable(
  "webauthn_credentials",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    credentialId: text("credential_id").notNull(),
    publicKey: text("public_key").notNull(),
    counter: integer("counter").notNull().default(0),
    deviceType: text("device_type"), // singleDevice | multiDevice
    backedUp: text("backed_up").notNull().default("no"),
    transports: text("transports"),
    label: text("label").notNull().default("Chave de acesso"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("webauthn_credentials_credential_id_key").on(t.credentialId)],
);

export const recoveryCodes = pgTable("recovery_codes", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  codeHash: text("code_hash").notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id"),
  event: text("event").notNull(),
  ip: text("ip"),
  detail: text("detail"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Historico de execucoes das rotinas de fundo (busca de seguidores no IG,
 * webhook do WhatsApp, fila de enriquecimento, envio de mensagem) — sucesso
 * e falha, pra existir um lugar dentro do proprio app pra ver "o que rodou
 * e o que falhou" sem precisar abrir o dashboard da Vercel.
 */
export const systemLogs = pgTable("system_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  source: text("source").notNull(),
  status: text("status").notNull(), // "ok" | "error"
  message: text("message").notNull(),
  detail: text("detail"),
  leadId: uuid("lead_id"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Historico de buscas unitarias do Buscador — antes ficava so no
 * localStorage do navegador (por aparelho), o que impedia duas pessoas (ou
 * a mesma pessoa em dois computadores) de verem as buscas uma da outra.
 * "chave" e o mesmo identificador de deduplicacao que ja existia no
 * front (modo|query|cidade|pais): reabrir a mesma busca atualiza a linha
 * em vez de duplicar.
 */
export const buscadorHistorico = pgTable("buscador_historico", {
  chave: text("chave").primaryKey(),
  modo: text("modo").notNull(), // "nome" | "instagram"
  query: text("query").notNull(),
  city: text("city").notNull().default(""),
  country: text("country").notNull().default("BR"),
  candidatos: jsonb("candidatos").notNull(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Fila da aba IA (prints de anúncio em análise) — mesma razão da tabela
 * acima: morava no localStorage e cada aparelho tinha a sua fila isolada.
 * "id" é gerado no navegador (crypto.randomUUID) na hora do upload, antes
 * de existir qualquer resposta do servidor — por isso não é defaultRandom.
 */
export const iaFila = pgTable("ia_fila", {
  id: uuid("id").primaryKey(),
  imageUrl: text("image_url").notNull().default(""),
  status: text("status").notNull(), // enviando | analisando | pronto | erro
  candidato: jsonb("candidato"),
  edicao: jsonb("edicao"),
  erro: text("erro"),
  leadAdicionadoId: uuid("lead_adicionado_id"),
  criadoEm: timestamp("criado_em", { withTimezone: true })
    .notNull()
    .defaultNow(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type Search = typeof searches.$inferSelect;
export type Lead = typeof leads.$inferSelect;
export type Conversation = typeof conversations.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type BuscadorHistorico = typeof buscadorHistorico.$inferSelect;
export type IaFilaRow = typeof iaFila.$inferSelect;

/**
 * Cliente da carteira (quem já fechou ou está fechando). Separado de "leads"
 * de propósito: lead é prospecção (milhares, vindos do radar); cliente tem
 * dados de cobrança, contatos e, depois, orçamentos e agenda. Quando vem de
 * um lead, leadId guarda a origem — um lead vira no máximo um cliente.
 */
export const clients = pgTable(
  "clients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    leadId: uuid("lead_id").references(() => leads.id, { onDelete: "set null" }),
    // Nome como a gente chama o cliente no dia a dia (nome fantasia).
    name: text("name").notNull(),
    // Razão social / nome completo para contrato e cobrança.
    legalName: text("legal_name"),
    docType: text("doc_type"), // cnpj | cpf | nif | other
    document: text("document"), // só dígitos (ou como digitado, se "other")
    email: text("email"),
    billingEmail: text("billing_email"),
    phone: text("phone"),
    whatsapp: text("whatsapp"), // dígitos com DDI
    website: text("website"),
    instagram: text("instagram"),
    address: text("address"),
    neighborhood: text("neighborhood"),
    city: text("city"),
    state: text("state"),
    postcode: text("postcode"),
    country: text("country").notNull().default("BR"),
    segment: text("segment"),
    status: text("status").notNull().default("active"), // active | inactive
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("clients_lead_id_key").on(t.leadId)],
);

/** Pessoas de contato de um cliente (sócio, financeiro, marketing…). */
export const clientContacts = pgTable("client_contacts", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientId: uuid("client_id")
    .notNull()
    .references(() => clients.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  role: text("role"),
  email: text("email"),
  phone: text("phone"),
  whatsapp: text("whatsapp"),
  isPrimary: integer("is_primary").notNull().default(0), // 1 = contato principal
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Orçamento para um cliente. Valores em centavos (inteiros) pra não ter
 * erro de arredondamento. O link público (/p/<publicToken>) é como o cliente
 * vê, baixa em PDF e aprova/recusa — sem login.
 */
export const quotes = pgTable(
  "quotes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Sequencial humano (ORC-0001); único, calculado no insert.
    number: integer("number").notNull(),
    // Kreativ.ae - Digital Agency — Número como sai no documento quando não é o
    // sequencial: aleatório (0XXX) ou digitado por você. Nulo = ORC-0001.
    code: text("code"),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    status: text("status").notNull().default("draft"), // draft | sent | approved | rejected
    currency: text("currency").notNull().default("BRL"), // BRL | EUR
    validUntil: date("valid_until"),
    discountType: text("discount_type").notNull().default("none"), // none | percent | amount
    // percent: pontos-base (10,5% = 1050); amount: centavos.
    discountValue: integer("discount_value").notNull().default(0),
    // Kreativ.ae - Digital Agency — IVA em pontos-base (23% = 2300); 0 = sem IVA.
    vatRate: integer("vat_rate").notNull().default(0),
    // Kreativ.ae - Digital Agency — Quem recebe o orçamento (Destinatário). Vazio = contato do cliente.
    contactName: text("contact_name"),
    contactPhone: text("contact_phone"),
    intro: text("intro"),
    paymentTerms: text("payment_terms"),
    deliveryTerms: text("delivery_terms"),
    notes: text("notes"),
    // Totais gravados a cada salvamento, pra lista não precisar dos itens.
    totalOneTimeCents: integer("total_one_time_cents").notNull().default(0),
    totalMonthlyCents: integer("total_monthly_cents").notNull().default(0),
    totalYearlyCents: integer("total_yearly_cents").notNull().default(0),
    publicToken: text("public_token").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    viewedAt: timestamp("viewed_at", { withTimezone: true }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decisionName: text("decision_name"),
    decisionNote: text("decision_note"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("quotes_number_key").on(t.number),
    uniqueIndex("quotes_public_token_key").on(t.publicToken),
    uniqueIndex("quotes_code_key").on(t.code),
  ],
);

export const quoteItems = pgTable("quote_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  quoteId: uuid("quote_id")
    .notNull()
    .references(() => quotes.id, { onDelete: "cascade" }),
  position: integer("position").notNull().default(0),
  description: text("description").notNull(),
  details: text("details"),
  quantity: doublePrecision("quantity").notNull().default(1),
  unitPriceCents: integer("unit_price_cents").notNull().default(0),
  // Site é pagamento único; hospedagem/manutenção costumam ser recorrentes.
  billing: text("billing").notNull().default("one_time"), // one_time | monthly | yearly
  // Kreativ.ae - Digital Agency — Entra sem custo: sai "INCLUSO" no documento.
  included: boolean("included").notNull().default(false),
});

/**
 * Kreativ.ae - Digital Agency — Produtos prontos para os orçamentos. Cada item
 * salvo num orçamento entra (ou atualiza) aqui, pela descrição, para ser
 * reaproveitado nos próximos.
 */
export const quoteProducts = pgTable(
  "quote_products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Descrição em minúsculas, sem espaços duplos: uma linha por produto.
    key: text("key").notNull(),
    description: text("description").notNull(),
    details: text("details"),
    unitPriceCents: integer("unit_price_cents").notNull().default(0),
    billing: text("billing").notNull().default("one_time"),
    included: boolean("included").notNull().default(false),
    uses: integer("uses").notNull().default(0),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("quote_products_key_key").on(t.key)],
);

/**
 * Agenda interna: reuniões, ligações, visitas, entregas. Pode estar ligada a
 * um cliente, a um lead (prospecção) e/ou a um orçamento. Horários em
 * timestamptz; o fuso de exibição pro contato sai do país do cliente/lead.
 */
export const appointments = pgTable(
  "appointments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    kind: text("kind").notNull().default("meeting"), // meeting | call | visit | delivery | task
    status: text("status").notNull().default("scheduled"), // scheduled | done | cancelled
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    location: text("location"),
    meetingUrl: text("meeting_url"),
    notes: text("notes"),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
    leadId: uuid("lead_id").references(() => leads.id, { onDelete: "set null" }),
    quoteId: uuid("quote_id").references(() => quotes.id, { onDelete: "set null" }),
    // Quando o contato foi avisado/lembrado pelo WhatsApp.
    remindedAt: timestamp("reminded_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("appointments_starts_at_idx").on(t.startsAt)],
);

/**
 * Modelos de contrato (texto com {{campos}}; ver src/lib/contract-template.ts
 * para a marcação). O padrão nasce do texto em código na primeira vez.
 */
export const contractTemplates = pgTable("contract_templates", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Contrato de um cliente. Guarda a própria cópia do texto do modelo (mudar
 * o modelo depois não mexe em contratos já criados) e os valores dos campos.
 * No aceite pelo link fica gravado o texto exato que foi aceito + hash.
 */
// Kreativ.ae - Digital Agency — Faturas: emitidas a partir de um orçamento.
// O documento fica congelado em "snapshot" (itens, cliente, emissor) na
// emissão, para mudanças posteriores no orçamento ou no cliente não alterarem
// uma fatura já emitida.
export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    number: integer("number").notNull(),
    // Número como sai no documento, com o prefixo da época (ex.: KR89).
    code: text("code").notNull(),
    quoteId: uuid("quote_id").references(() => quotes.id, { onDelete: "set null" }),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    status: text("status").notNull().default("issued"), // issued | paid | cancelled
    currency: text("currency").notNull().default("BRL"),
    totalCents: integer("total_cents").notNull().default(0),
    issuedOn: date("issued_on").notNull(),
    dueOn: date("due_on"),
    snapshot: jsonb("snapshot").notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    // Kreativ.ae - Digital Agency — Arquivada: sai da lista principal, sem apagar.
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("invoices_number_key").on(t.number)],
);

export const contracts = pgTable(
  "contracts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    number: integer("number").notNull(), // CTR-0001
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    quoteId: uuid("quote_id").references(() => quotes.id, { onDelete: "set null" }),
    templateId: uuid("template_id").references(() => contractTemplates.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    status: text("status").notNull().default("draft"), // draft | sent | accepted | signed | cancelled
    currency: text("currency").notNull().default("BRL"),
    body: text("body").notNull(),
    variables: jsonb("variables").$type<Record<string, string>>().notNull().default({}),
    publicToken: text("public_token").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    viewedAt: timestamp("viewed_at", { withTimezone: true }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    acceptedName: text("accepted_name"),
    acceptedDocument: text("accepted_document"), // CPF de quem aceitou
    acceptedIp: text("accepted_ip"),
    acceptedUserAgent: text("accepted_user_agent"),
    acceptedText: text("accepted_text"), // texto preenchido no momento do aceite
    acceptedHash: text("accepted_hash"), // sha256 do texto puro aceito
    signedAt: timestamp("signed_at", { withTimezone: true }),
    signedFileUrl: text("signed_file_url"), // PDF assinado no gov.br
    signedNote: text("signed_note"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("contracts_number_key").on(t.number),
    uniqueIndex("contracts_public_token_key").on(t.publicToken),
    index("contracts_client_id_idx").on(t.clientId),
  ],
);
