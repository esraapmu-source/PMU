import { sql } from "drizzle-orm";
import {
	boolean,
	check,
	date,
	foreignKey,
	index,
	integer,
	jsonb,
	numeric,
	pgEnum,
	pgTable,
	smallint,
	text,
	time,
	timestamp,
	uniqueIndex,
	uuid,
} from "drizzle-orm/pg-core";

const timestamps = {
	createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
		.notNull()
		.defaultNow(),
};

export const appointmentStatusEnum = pgEnum("appointment_status", [
	"pending_approval",
	"confirmed",
	"completed",
	"cancelled",
	"no_show",
	"rescheduled",
]);

export const paymentMethodEnum = pgEnum("payment_method", [
	"cash",
	"instapay",
	"vodafone_cash",
	"bank_transfer",
	"card",
	"other",
]);

export const paymentStatusEnum = pgEnum("payment_status", [
	"pending",
	"succeeded",
	"refunded",
	"failed",
	"imported",
]);

export const paymentSourceEnum = pgEnum("payment_source", [
	"staff",
	"import",
	"system",
]);

export const followUpStatusEnum = pgEnum("follow_up_status", [
	"scheduled",
	"done",
	"cancelled",
]);

export const waitlistStatusEnum = pgEnum("waitlist_status", [
	"waiting",
	"offered",
	"booked",
	"cancelled",
]);

export const notificationStatusEnum = pgEnum("notification_status", [
	"queued",
	"sent",
	"failed",
	"skipped",
]);

export const reviewModerationEnum = pgEnum("review_moderation", [
	"pending",
	"approved",
	"rejected",
]);

export const importBatchStatusEnum = pgEnum("import_batch_status", [
	"preview",
	"applied",
	"rolled_back",
	"failed",
]);

export const contentStatusEnum = pgEnum("content_status", [
	"draft",
	"preview",
	"published",
]);

export const storageKindEnum = pgEnum("storage_kind", ["public", "private"]);

export const roles = pgTable(
	"roles",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		slug: text("slug").notNull(),
		name: text("name").notNull(),
		...timestamps,
	},
	(t) => [
		uniqueIndex("roles_slug_uidx").on(t.slug),
		check("roles_slug_known", sql`${t.slug} in ('owner', 'staff')`),
	],
);

export const users = pgTable(
	"users",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		clerkUserId: text("clerk_user_id").notNull(),
		roleId: uuid("role_id").notNull(),
		email: text("email").notNull(),
		isSystemOwner: boolean("is_system_owner").notNull().default(false),
		isActive: boolean("is_active").notNull().default(true),
		...timestamps,
	},
	(t) => [
		uniqueIndex("users_clerk_user_id_uidx").on(t.clerkUserId),
		uniqueIndex("users_single_system_owner_uidx")
			.on(t.isSystemOwner)
			.where(sql`${t.isSystemOwner} = true`),
		index("users_role_id_idx").on(t.roleId),
		foreignKey({
			columns: [t.roleId],
			foreignColumns: [roles.id],
			name: "users_role_id_fk",
		}).onDelete("restrict"),
	],
);

export const customers = pgTable(
	"customers",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		displayName: text("display_name").notNull(),
		phone: text("phone"),
		email: text("email"),
		locale: text("locale").notNull().default("ar"),
		notes: text("notes"),
		acquisitionSource: text("acquisition_source"),
		archivedAt: timestamp("archived_at", { withTimezone: true, mode: "date" }),
		...timestamps,
	},
	(t) => [
		uniqueIndex("customers_phone_uidx")
			.on(t.phone)
			.where(sql`${t.phone} is not null`),
		index("customers_email_idx").on(t.email),
		check("customers_locale_known", sql`${t.locale} in ('ar', 'en')`),
		check("customers_name_present", sql`char_length(${t.displayName}) > 0`),
	],
);

export const serviceCategories = pgTable(
	"service_categories",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		slug: text("slug").notNull(),
		nameAr: text("name_ar").notNull(),
		nameEn: text("name_en").notNull(),
		sortOrder: integer("sort_order").notNull().default(0),
		isActive: boolean("is_active").notNull().default(true),
		...timestamps,
	},
	(t) => [uniqueIndex("service_categories_slug_uidx").on(t.slug)],
);

export const services = pgTable(
	"services",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		categoryId: uuid("category_id").notNull(),
		slug: text("slug").notNull(),
		nameAr: text("name_ar").notNull(),
		nameEn: text("name_en").notNull(),
		color: text("color"),
		currentPricePiasters: integer("current_price_piasters").notNull(),
		includedSessionCount: integer("included_session_count").notNull().default(1),
		bookingEnabled: boolean("booking_enabled").notNull().default(false),
		isActive: boolean("is_active").notNull().default(true),
		isListed: boolean("is_listed").notNull().default(true),
		descriptionAr: text("description_ar").notNull().default(""),
		descriptionEn: text("description_en").notNull().default(""),
		imageKey: text("image_key"),
		durationMinutes: integer("duration_minutes"),
		bufferBeforeMinutes: integer("buffer_before_minutes").notNull().default(0),
		bufferAfterMinutes: integer("buffer_after_minutes").notNull().default(0),
		retouchAfterDays: integer("retouch_after_days"),
		sortOrder: integer("sort_order").notNull().default(0),
		...timestamps,
	},
	(t) => [
		uniqueIndex("services_slug_uidx").on(t.slug),
		index("services_category_id_idx").on(t.categoryId),
		foreignKey({
			columns: [t.categoryId],
			foreignColumns: [serviceCategories.id],
			name: "services_category_id_fk",
		}).onDelete("restrict"),
		check("services_price_nonneg", sql`${t.currentPricePiasters} >= 0`),
		check("services_included_sessions_positive", sql`${t.includedSessionCount} >= 1`),
		check(
			"services_duration_positive",
			sql`${t.durationMinutes} is null or ${t.durationMinutes} >= 1`,
		),
		check("services_buffers_nonneg", sql`${t.bufferBeforeMinutes} >= 0 and ${t.bufferAfterMinutes} >= 0`),
	],
);

export const availabilityRules = pgTable(
	"availability_rules",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		weekday: smallint("weekday").notNull(),
		startLocal: time("start_local").notNull(),
		endLocal: time("end_local").notNull(),
		timezone: text("timezone").notNull().default("Africa/Cairo"),
		isActive: boolean("is_active").notNull().default(true),
		...timestamps,
	},
	(t) => [
		uniqueIndex("availability_rules_weekday_start_uidx").on(t.weekday, t.startLocal),
		check("availability_rules_weekday_range", sql`${t.weekday} between 0 and 6`),
		check("availability_rules_time_order", sql`${t.endLocal} > ${t.startLocal}`),
	],
);

export const blockedDates = pgTable(
	"blocked_dates",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		startsOn: date("starts_on").notNull(),
		endsOn: date("ends_on").notNull(),
		reason: text("reason"),
		...timestamps,
	},
	(t) => [
		index("blocked_dates_range_idx").on(t.startsOn, t.endsOn),
		check("blocked_dates_order", sql`${t.endsOn} >= ${t.startsOn}`),
	],
);

export const appointments = pgTable(
	"appointments",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		customerId: uuid("customer_id").notNull(),
		serviceId: uuid("service_id").notNull(),
		createdByUserId: uuid("created_by_user_id"),
		startsAt: timestamp("starts_at", { withTimezone: true, mode: "date" }).notNull(),
		endsAt: timestamp("ends_at", { withTimezone: true, mode: "date" }).notNull(),
		status: appointmentStatusEnum("status").notNull().default("pending_approval"),
		unitPricePiasters: integer("unit_price_piasters").notNull(),
		notes: text("notes"),
		publicRef: text("public_ref").notNull(),
		slotKey: text("slot_key").notNull(),
		source: text("source").notNull().default("guest"),
		idempotencyKey: text("idempotency_key"),
		...timestamps,
	},
	(t) => [
		uniqueIndex("appointments_public_ref_uidx").on(t.publicRef),
		uniqueIndex("appointments_idempotency_uidx")
			.on(t.idempotencyKey)
			.where(sql`${t.idempotencyKey} is not null`),
		uniqueIndex("appointments_slot_key_active_uidx")
			.on(t.slotKey)
			.where(sql`${t.status} in ('pending_approval', 'confirmed')`),
		index("appointments_customer_id_idx").on(t.customerId),
		index("appointments_service_id_idx").on(t.serviceId),
		index("appointments_starts_at_idx").on(t.startsAt),
		index("appointments_status_idx").on(t.status),
		foreignKey({
			columns: [t.customerId],
			foreignColumns: [customers.id],
			name: "appointments_customer_id_fk",
		}).onDelete("restrict"),
		foreignKey({
			columns: [t.serviceId],
			foreignColumns: [services.id],
			name: "appointments_service_id_fk",
		}).onDelete("restrict"),
		foreignKey({
			columns: [t.createdByUserId],
			foreignColumns: [users.id],
			name: "appointments_created_by_user_id_fk",
		}).onDelete("set null"),
		check("appointments_time_order", sql`${t.endsAt} > ${t.startsAt}`),
		check("appointments_price_nonneg", sql`${t.unitPricePiasters} >= 0`),
		check(
			"appointments_source_known",
			sql`${t.source} in ('guest', 'admin', 'waitlist', 'import')`,
		),
	],
);

export const bookingAccessTokens = pgTable(
	"booking_access_tokens",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		appointmentId: uuid("appointment_id").notNull(),
		tokenHash: text("token_hash").notNull(),
		expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
		revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
		...timestamps,
	},
	(t) => [
		uniqueIndex("booking_access_tokens_hash_uidx").on(t.tokenHash),
		index("booking_access_tokens_appointment_id_idx").on(t.appointmentId),
		foreignKey({
			columns: [t.appointmentId],
			foreignColumns: [appointments.id],
			name: "booking_access_tokens_appointment_id_fk",
		}).onDelete("cascade"),
		check("booking_access_tokens_hash_len", sql`char_length(${t.tokenHash}) = 64`),
	],
);

export const treatmentPlans = pgTable(
	"treatment_plans",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		customerId: uuid("customer_id").notNull(),
		serviceId: uuid("service_id").notNull(),
		includedSessionCount: integer("included_session_count").notNull(),
		status: text("status").notNull().default("active"),
		...timestamps,
	},
	(t) => [
		index("treatment_plans_customer_id_idx").on(t.customerId),
		foreignKey({
			columns: [t.customerId],
			foreignColumns: [customers.id],
			name: "treatment_plans_customer_id_fk",
		}).onDelete("restrict"),
		foreignKey({
			columns: [t.serviceId],
			foreignColumns: [services.id],
			name: "treatment_plans_service_id_fk",
		}).onDelete("restrict"),
		check(
			"treatment_plans_included_sessions_positive",
			sql`${t.includedSessionCount} >= 1`,
		),
		check(
			"treatment_plans_status_known",
			sql`${t.status} in ('active', 'completed', 'cancelled')`,
		),
	],
);

export const treatmentSessions = pgTable(
	"treatment_sessions",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		treatmentPlanId: uuid("treatment_plan_id").notNull(),
		appointmentId: uuid("appointment_id"),
		sessionIndex: integer("session_index").notNull(),
		completedAt: timestamp("completed_at", { withTimezone: true, mode: "date" }),
		notes: text("notes"),
		pigmentBrand: text("pigment_brand"),
		pigmentColor: text("pigment_color"),
		batchNumber: text("batch_number"),
		productsUsed: text("products_used"),
		practitionerName: text("practitioner_name"),
		retouchOfSessionId: uuid("retouch_of_session_id"),
		...timestamps,
	},
	(t) => [
		uniqueIndex("treatment_sessions_plan_index_uidx").on(
			t.treatmentPlanId,
			t.sessionIndex,
		),
		foreignKey({
			columns: [t.treatmentPlanId],
			foreignColumns: [treatmentPlans.id],
			name: "treatment_sessions_plan_id_fk",
		}).onDelete("cascade"),
		foreignKey({
			columns: [t.appointmentId],
			foreignColumns: [appointments.id],
			name: "treatment_sessions_appointment_id_fk",
		}).onDelete("set null"),
		check("treatment_sessions_index_positive", sql`${t.sessionIndex} >= 1`),
		foreignKey({
			columns: [t.retouchOfSessionId],
			foreignColumns: [t.id],
			name: "treatment_sessions_retouch_fk",
		}).onDelete("set null"),
	],
);

export const sessionEntitlements = pgTable(
	"session_entitlements",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		treatmentPlanId: uuid("treatment_plan_id").notNull(),
		sessionIndex: integer("session_index").notNull(),
		consumedAt: timestamp("consumed_at", { withTimezone: true, mode: "date" }),
		consumedBySessionId: uuid("consumed_by_session_id"),
		...timestamps,
	},
	(t) => [
		uniqueIndex("session_entitlements_plan_index_uidx").on(
			t.treatmentPlanId,
			t.sessionIndex,
		),
		foreignKey({
			columns: [t.treatmentPlanId],
			foreignColumns: [treatmentPlans.id],
			name: "session_entitlements_plan_id_fk",
		}).onDelete("cascade"),
		foreignKey({
			columns: [t.consumedBySessionId],
			foreignColumns: [treatmentSessions.id],
			name: "session_entitlements_session_id_fk",
		}).onDelete("set null"),
		check("session_entitlements_index_positive", sql`${t.sessionIndex} >= 1`),
	],
);

export const consentForms = pgTable(
	"consent_forms",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		customerId: uuid("customer_id").notNull(),
		purpose: text("purpose").notNull(),
		signedAt: timestamp("signed_at", { withTimezone: true, mode: "date" }),
		payload: jsonb("payload").notNull().default(sql`'{}'::jsonb`),
		...timestamps,
	},
	(t) => [
		index("consent_forms_customer_id_idx").on(t.customerId),
		foreignKey({
			columns: [t.customerId],
			foreignColumns: [customers.id],
			name: "consent_forms_customer_id_fk",
		}).onDelete("restrict"),
		check(
			"consent_forms_purpose_known",
			sql`${t.purpose} in ('treatment', 'marketing_photo')`,
		),
	],
);

export const customerMedia = pgTable(
	"customer_media",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		customerId: uuid("customer_id").notNull(),
		treatmentSessionId: uuid("treatment_session_id"),
		consentFormId: uuid("consent_form_id"),
		r2Key: text("r2_key").notNull(),
		visibility: text("visibility").notNull().default("private"),
		kind: text("kind").notNull().default("photo"),
		...timestamps,
	},
	(t) => [
		index("customer_media_customer_id_idx").on(t.customerId),
		foreignKey({
			columns: [t.customerId],
			foreignColumns: [customers.id],
			name: "customer_media_customer_id_fk",
		}).onDelete("restrict"),
		foreignKey({
			columns: [t.treatmentSessionId],
			foreignColumns: [treatmentSessions.id],
			name: "customer_media_session_id_fk",
		}).onDelete("set null"),
		foreignKey({
			columns: [t.consentFormId],
			foreignColumns: [consentForms.id],
			name: "customer_media_consent_form_id_fk",
		}).onDelete("set null"),
		check(
			"customer_media_visibility_known",
			sql`${t.visibility} in ('private', 'marketing')`,
		),
	],
);

export const payments = pgTable(
	"payments",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		customerId: uuid("customer_id").notNull(),
		appointmentId: uuid("appointment_id"),
		amountPiasters: integer("amount_piasters").notNull(),
		method: paymentMethodEnum("method").notNull(),
		status: paymentStatusEnum("status").notNull().default("pending"),
		source: paymentSourceEnum("source").notNull().default("staff"),
		recognizedOn: date("recognized_on"),
		collectedOn: date("collected_on"),
		notes: text("notes"),
		...timestamps,
	},
	(t) => [
		index("payments_customer_id_idx").on(t.customerId),
		index("payments_appointment_id_idx").on(t.appointmentId),
		foreignKey({
			columns: [t.customerId],
			foreignColumns: [customers.id],
			name: "payments_customer_id_fk",
		}).onDelete("restrict"),
		foreignKey({
			columns: [t.appointmentId],
			foreignColumns: [appointments.id],
			name: "payments_appointment_id_fk",
		}).onDelete("set null"),
		check("payments_amount_nonzero", sql`${t.amountPiasters} <> 0`),
	],
);

export const financialAdjustments = pgTable(
	"financial_adjustments",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		customerId: uuid("customer_id").notNull(),
		paymentId: uuid("payment_id"),
		amountPiasters: integer("amount_piasters").notNull(),
		kind: text("kind").notNull(),
		reason: text("reason").notNull(),
		...timestamps,
	},
	(t) => [
		index("financial_adjustments_customer_id_idx").on(t.customerId),
		foreignKey({
			columns: [t.customerId],
			foreignColumns: [customers.id],
			name: "financial_adjustments_customer_id_fk",
		}).onDelete("restrict"),
		foreignKey({
			columns: [t.paymentId],
			foreignColumns: [payments.id],
			name: "financial_adjustments_payment_id_fk",
		}).onDelete("set null"),
		check("financial_adjustments_amount_nonzero", sql`${t.amountPiasters} <> 0`),
		check(
			"financial_adjustments_kind_known",
			sql`${t.kind} in ('discount', 'refund', 'writeoff', 'correction')`,
		),
	],
);

export const expenses = pgTable(
	"expenses",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		amountPiasters: integer("amount_piasters").notNull(),
		category: text("category").notNull(),
		incurredOn: date("incurred_on").notNull(),
		notes: text("notes"),
		createdByUserId: uuid("created_by_user_id"),
		...timestamps,
	},
	(t) => [
		index("expenses_incurred_on_idx").on(t.incurredOn),
		foreignKey({
			columns: [t.createdByUserId],
			foreignColumns: [users.id],
			name: "expenses_created_by_user_id_fk",
		}).onDelete("set null"),
		check("expenses_amount_positive", sql`${t.amountPiasters} > 0`),
	],
);

export const followUps = pgTable(
	"follow_ups",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		customerId: uuid("customer_id").notNull(),
		appointmentId: uuid("appointment_id"),
		dueAt: timestamp("due_at", { withTimezone: true, mode: "date" }).notNull(),
		channel: text("channel").notNull().default("whatsapp"),
		status: followUpStatusEnum("status").notNull().default("scheduled"),
		messageKey: text("message_key"),
		...timestamps,
	},
	(t) => [
		index("follow_ups_due_at_idx").on(t.dueAt, t.status),
		foreignKey({
			columns: [t.customerId],
			foreignColumns: [customers.id],
			name: "follow_ups_customer_id_fk",
		}).onDelete("restrict"),
		foreignKey({
			columns: [t.appointmentId],
			foreignColumns: [appointments.id],
			name: "follow_ups_appointment_id_fk",
		}).onDelete("set null"),
		check("follow_ups_channel_known", sql`${t.channel} in ('whatsapp', 'email', 'in_app')`),
	],
);

export const waitlist = pgTable(
	"waitlist",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		customerId: uuid("customer_id").notNull(),
		serviceId: uuid("service_id").notNull(),
		preferredWindow: text("preferred_window"),
		status: waitlistStatusEnum("status").notNull().default("waiting"),
		...timestamps,
	},
	(t) => [
		uniqueIndex("waitlist_active_uidx")
			.on(t.customerId, t.serviceId, t.preferredWindow)
			.where(sql`${t.status} = 'waiting'`),
		foreignKey({
			columns: [t.customerId],
			foreignColumns: [customers.id],
			name: "waitlist_customer_id_fk",
		}).onDelete("restrict"),
		foreignKey({
			columns: [t.serviceId],
			foreignColumns: [services.id],
			name: "waitlist_service_id_fk",
		}).onDelete("restrict"),
	],
);

export const notifications = pgTable(
	"notifications",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		channel: text("channel").notNull(),
		kind: text("kind").notNull().default("booking"),
		status: notificationStatusEnum("status").notNull().default("queued"),
		payload: jsonb("payload").notNull().default(sql`'{}'::jsonb`),
		idempotencyKey: text("idempotency_key").notNull(),
		attempts: integer("attempts").notNull().default(0),
		lastError: text("last_error"),
		scheduledAt: timestamp("scheduled_at", { withTimezone: true, mode: "date" }),
		sentAt: timestamp("sent_at", { withTimezone: true, mode: "date" }),
		...timestamps,
	},
	(t) => [
		index("notifications_status_idx").on(t.status),
		uniqueIndex("notifications_idempotency_uidx").on(t.idempotencyKey),
		check(
			"notifications_channel_known",
			sql`${t.channel} in ('email', 'whatsapp', 'in_app')`,
		),
		check("notifications_attempts_nonneg", sql`${t.attempts} >= 0`),
	],
);

export const reviews = pgTable(
	"reviews",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		customerId: uuid("customer_id").notNull(),
		appointmentId: uuid("appointment_id"),
		rating: smallint("rating").notNull(),
		body: text("body"),
		moderationStatus: reviewModerationEnum("moderation_status")
			.notNull()
			.default("pending"),
		...timestamps,
	},
	(t) => [
		uniqueIndex("reviews_appointment_id_uidx")
			.on(t.appointmentId)
			.where(sql`${t.appointmentId} is not null`),
		foreignKey({
			columns: [t.customerId],
			foreignColumns: [customers.id],
			name: "reviews_customer_id_fk",
		}).onDelete("restrict"),
		foreignKey({
			columns: [t.appointmentId],
			foreignColumns: [appointments.id],
			name: "reviews_appointment_id_fk",
		}).onDelete("set null"),
		check("reviews_rating_range", sql`${t.rating} between 1 and 5`),
	],
);

export const gallery = pgTable(
	"gallery",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		customerMediaId: uuid("customer_media_id").notNull(),
		isPublished: boolean("is_published").notNull().default(false),
		sortOrder: integer("sort_order").notNull().default(0),
		publishedAt: timestamp("published_at", { withTimezone: true, mode: "date" }),
		...timestamps,
	},
	(t) => [
		uniqueIndex("gallery_customer_media_id_uidx").on(t.customerMediaId),
		foreignKey({
			columns: [t.customerMediaId],
			foreignColumns: [customerMedia.id],
			name: "gallery_customer_media_id_fk",
		}).onDelete("restrict"),
	],
);

export const promotions = pgTable(
	"promotions",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		code: text("code").notNull(),
		serviceId: uuid("service_id"),
		percentOff: integer("percent_off"),
		amountOffPiasters: integer("amount_off_piasters"),
		validFrom: timestamp("valid_from", { withTimezone: true, mode: "date" }),
		validTo: timestamp("valid_to", { withTimezone: true, mode: "date" }),
		isActive: boolean("is_active").notNull().default(true),
		...timestamps,
	},
	(t) => [
		uniqueIndex("promotions_code_uidx").on(t.code),
		foreignKey({
			columns: [t.serviceId],
			foreignColumns: [services.id],
			name: "promotions_service_id_fk",
		}).onDelete("set null"),
		check(
			"promotions_discount_present",
			sql`${t.percentOff} is not null or ${t.amountOffPiasters} is not null`,
		),
		check(
			"promotions_percent_range",
			sql`${t.percentOff} is null or (${t.percentOff} between 1 and 100)`,
		),
		check(
			"promotions_amount_nonneg",
			sql`${t.amountOffPiasters} is null or ${t.amountOffPiasters} >= 0`,
		),
	],
);

export const inventoryItems = pgTable(
	"inventory_items",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		sku: text("sku").notNull(),
		name: text("name").notNull(),
		quantityOnHand: numeric("quantity_on_hand", { precision: 12, scale: 3 }).notNull().default("0"),
		unit: text("unit").notNull().default("pcs"),
		purchaseUnit: text("purchase_unit").notNull().default("pcs"),
		contentPerPurchase: numeric("content_per_purchase", { precision: 12, scale: 3 }).notNull().default("1"),
		reorderLevel: numeric("reorder_level", { precision: 12, scale: 3 }).notNull().default("0"),
		unitCostPiasters: integer("unit_cost_piasters"),
		notes: text("notes"),
		...timestamps,
	},
	(t) => [
		uniqueIndex("inventory_items_sku_uidx").on(t.sku),
		check("inventory_items_qty_nonneg", sql`${t.quantityOnHand} >= 0`),
	],
);

export const inventoryMovements = pgTable(
	"inventory_movements",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		itemId: uuid("item_id").notNull(),
		quantityDelta: numeric("quantity_delta", { precision: 12, scale: 3 }).notNull(),
		reason: text("reason").notNull(),
		costPiasters: integer("cost_piasters"),
		appointmentId: uuid("appointment_id"),
		lotId: uuid("lot_id"),
		expenseId: uuid("expense_id"),
		invoiceKey: text("invoice_key"),
		invoiceContentType: text("invoice_content_type"),
		reversedAt: timestamp("reversed_at", { withTimezone: true, mode: "date" }),
		createdByUserId: uuid("created_by_user_id"),
		...timestamps,
	},
	(t) => [
		index("inventory_movements_item_id_idx").on(t.itemId),
		foreignKey({
			columns: [t.itemId],
			foreignColumns: [inventoryItems.id],
			name: "inventory_movements_item_id_fk",
		}).onDelete("cascade"),
		foreignKey({
			columns: [t.createdByUserId],
			foreignColumns: [users.id],
			name: "inventory_movements_created_by_user_id_fk",
		}).onDelete("set null"),
		check("inventory_movements_delta_nonzero", sql`${t.quantityDelta} <> 0`),
	],
);

export const inventoryLots = pgTable(
	"inventory_lots",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		itemId: uuid("item_id").notNull(),
		quantityRemaining: numeric("quantity_remaining", { precision: 12, scale: 3 }).notNull(),
		unitCostPiasters: integer("unit_cost_piasters").notNull(),
		receivedAt: timestamp("received_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
	},
	(t) => [
		index("inventory_lots_item_id_idx").on(t.itemId, t.receivedAt),
		foreignKey({
			columns: [t.itemId],
			foreignColumns: [inventoryItems.id],
			name: "inventory_lots_item_id_fk",
		}).onDelete("cascade"),
		check("inventory_lots_qty_nonneg", sql`${t.quantityRemaining} >= 0`),
		check("inventory_lots_cost_nonneg", sql`${t.unitCostPiasters} >= 0`),
	],
);

export const inventoryPriceHistory = pgTable(
	"inventory_price_history",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		itemId: uuid("item_id").notNull(),
		unitCostPiasters: integer("unit_cost_piasters").notNull(),
		effectiveAt: timestamp("effective_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
	},
	(t) => [
		index("inventory_price_history_item_id_idx").on(t.itemId, t.effectiveAt),
		foreignKey({
			columns: [t.itemId],
			foreignColumns: [inventoryItems.id],
			name: "inventory_price_history_item_id_fk",
		}).onDelete("cascade"),
	],
);

export const websiteContent = pgTable(
	"website_content",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		slug: text("slug").notNull(),
		locale: text("locale").notNull(),
		title: text("title").notNull(),
		body: text("body").notNull().default(""),
		excerpt: text("excerpt").notNull().default(""),
		status: contentStatusEnum("status").notNull().default("draft"),
		isPublished: boolean("is_published").notNull().default(false),
		ogImageKey: text("og_image_key"),
		publishedAt: timestamp("published_at", { withTimezone: true, mode: "date" }),
		...timestamps,
	},
	(t) => [
		uniqueIndex("website_content_slug_locale_uidx").on(t.slug, t.locale),
		index("website_content_status_idx").on(t.status, t.isPublished),
		check("website_content_locale_known", sql`${t.locale} in ('ar', 'en')`),
	],
);

export const cmsObjects = pgTable(
	"cms_objects",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		storage: storageKindEnum("storage").notNull(),
		objectKey: text("object_key").notNull(),
		thumbKey: text("thumb_key"),
		contentType: text("content_type").notNull(),
		byteSize: integer("byte_size").notNull(),
		width: integer("width"),
		height: integer("height"),
		purpose: text("purpose").notNull().default("other"),
		exifStripped: boolean("exif_stripped").notNull().default(true),
		createdByUserId: uuid("created_by_user_id"),
		...timestamps,
	},
	(t) => [
		uniqueIndex("cms_objects_object_key_uidx").on(t.objectKey),
		index("cms_objects_storage_idx").on(t.storage),
		foreignKey({
			columns: [t.createdByUserId],
			foreignColumns: [users.id],
			name: "cms_objects_created_by_user_id_fk",
		}).onDelete("set null"),
		check("cms_objects_byte_size_positive", sql`${t.byteSize} > 0`),
		check(
			"cms_objects_purpose_known",
			sql`${t.purpose} in ('logo', 'banner', 'service', 'page', 'other')`,
		),
	],
);

export const settings = pgTable(
	"settings",
	{
		key: text("key").primaryKey(),
		value: jsonb("value").notNull(),
		...timestamps,
	},
	(t) => [check("settings_key_present", sql`char_length(${t.key}) > 0`)],
);

export const importBatches = pgTable(
	"import_batches",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		filename: text("filename").notNull(),
		status: importBatchStatusEnum("status").notNull().default("preview"),
		rowCount: integer("row_count").notNull().default(0),
		createdByUserId: uuid("created_by_user_id"),
		...timestamps,
	},
	(t) => [
		foreignKey({
			columns: [t.createdByUserId],
			foreignColumns: [users.id],
			name: "import_batches_created_by_user_id_fk",
		}).onDelete("set null"),
		check("import_batches_row_count_nonneg", sql`${t.rowCount} >= 0`),
	],
);

export const importRows = pgTable(
	"import_rows",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		batchId: uuid("batch_id").notNull(),
		rowNumber: integer("row_number").notNull(),
		payload: jsonb("payload").notNull(),
		fingerprint: text("fingerprint").notNull(),
		status: text("status").notNull().default("preview"),
		error: text("error"),
		...timestamps,
	},
	(t) => [
		uniqueIndex("import_rows_batch_row_uidx").on(t.batchId, t.rowNumber),
		uniqueIndex("import_rows_fingerprint_uidx").on(t.fingerprint),
		index("import_rows_batch_id_idx").on(t.batchId),
		foreignKey({
			columns: [t.batchId],
			foreignColumns: [importBatches.id],
			name: "import_rows_batch_id_fk",
		}).onDelete("cascade"),
	],
);

export const auditLogs = pgTable(
	"audit_logs",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		actorUserId: uuid("actor_user_id"),
		action: text("action").notNull(),
		entityType: text("entity_type").notNull(),
		entityId: uuid("entity_id"),
		beforeHash: text("before_hash"),
		afterHash: text("after_hash"),
		ip: text("ip"),
		userAgent: text("user_agent"),
		requestId: text("request_id"),
		createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
			.notNull()
			.defaultNow(),
	},
	(t) => [
		index("audit_logs_created_at_idx").on(t.createdAt),
		index("audit_logs_entity_idx").on(t.entityType, t.entityId),
		foreignKey({
			columns: [t.actorUserId],
			foreignColumns: [users.id],
			name: "audit_logs_actor_user_id_fk",
		}).onDelete("set null"),
	],
);

export const idempotencyKeys = pgTable(
	"idempotency_keys",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		key: text("key").notNull(),
		method: text("method").notNull(),
		path: text("path").notNull(),
		requestHash: text("request_hash").notNull(),
		responseStatus: integer("response_status"),
		responseBody: jsonb("response_body"),
		createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
			.notNull()
			.defaultNow(),
	},
	(t) => [
		uniqueIndex("idempotency_keys_key_uidx").on(t.key),
		index("idempotency_keys_created_at_idx").on(t.createdAt),
	],
);

export const schema = {
	roles,
	users,
	customers,
	serviceCategories,
	services,
	availabilityRules,
	blockedDates,
	appointments,
	bookingAccessTokens,
	treatmentPlans,
	treatmentSessions,
	sessionEntitlements,
	consentForms,
	customerMedia,
	payments,
	financialAdjustments,
	expenses,
	followUps,
	waitlist,
	notifications,
	reviews,
	gallery,
	promotions,
	inventoryItems,
	inventoryMovements,
	inventoryLots,
	inventoryPriceHistory,
	websiteContent,
	cmsObjects,
	settings,
	importBatches,
	importRows,
	auditLogs,
	idempotencyKeys,
};
