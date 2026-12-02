import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  date,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const adminUsers = pgTable("admin_users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  phone: text("phone"),
  role: text("role").notNull().default("owner"), // owner | moderator
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const donors = pgTable(
  "donors",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    age: integer("age"),
    phone: text("phone").notNull().unique(),
    phoneVerified: boolean("phone_verified").notNull().default(false),
    bloodGroup: text("blood_group").notNull(),
    division: text("division").notNull(),
    district: text("district").notNull(),
    upazila: text("upazila").notNull(),
    lastDonationDate: date("last_donation_date"),
    isSmoker: boolean("is_smoker").notNull().default(false),
    address: text("address"),
    hasChronicDisease: boolean("has_chronic_disease").notNull().default(false),
    hasInfectiousDisease: boolean("has_infectious_disease").notNull().default(false),
    available: boolean("available").notNull().default(true),
    quietFrom: integer("quiet_from").notNull().default(22), // Notification Fairness: quiet hours (Dhaka time, 0-23)
    quietTo: integer("quiet_to").notNull().default(7),
    status: text("status").notNull().default("pending"), // pending | approved | rejected
    consentAt: timestamp("consent_at"),
    addedBy: text("added_by").notNull().default("public"),
    deletedAt: timestamp("deleted_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    index("donors_blood_group_idx").on(t.bloodGroup),
    index("donors_district_idx").on(t.district),
    index("donors_upazila_idx").on(t.upazila),
    index("donors_status_idx").on(t.status),
  ]
);

export const otpCodes = pgTable(
  "otp_codes",
  {
    id: serial("id").primaryKey(),
    phone: text("phone").notNull(),
    purpose: text("purpose").notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("otp_phone_purpose_idx").on(t.phone, t.purpose)]
);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: timestamp("reset_at").notNull(),
});

export const bloodRequests = pgTable(
  "blood_requests",
  {
    id: serial("id").primaryKey(),
    patientName: text("patient_name").notNull(),
    bloodGroup: text("blood_group").notNull(),
    units: integer("units").notNull().default(1),
    division: text("division").notNull(),
    district: text("district").notNull(),
    upazila: text("upazila").notNull(),
    hospital: text("hospital").notNull(),
    neededDate: date("needed_date").notNull(),
    contactPhone: text("contact_phone").notNull(),
    note: text("note"),
    status: text("status").notNull().default("open"), // open | closed
    trackingCode: text("tracking_code"),
    // submitted | verification_pending | verified | donors_notified | donor_responded | donation_completed | rejected
    progress: text("progress").notNull().default("submitted"),
    progressUpdatedAt: timestamp("progress_updated_at").defaultNow().notNull(),
    notifiedCount: integer("notified_count").notNull().default(0),
    // Trust score (0-100) + flags (JSON array) + admin review state
    otpVerified: boolean("otp_verified").notNull().default(false),
    trustScore: integer("trust_score"),
    trustFlags: text("trust_flags"),
    reviewStatus: text("review_status").notNull().default("ok"), // ok | review | cleared
    // Outcome intelligence
    outcome: text("outcome"), // fulfilled | partial | unfulfilled
    outcomeReason: text("outcome_reason"),
    fulfilledUnits: integer("fulfilled_units").notNull().default(0),
    closedAt: timestamp("closed_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("requests_district_idx").on(t.district), index("requests_status_idx").on(t.status)]
);

export const activityLog = pgTable("activity_log", {
  id: serial("id").primaryKey(),
  actor: text("actor").notNull(),
  action: text("action").notNull(),
  target: text("target"),
  detail: text("detail"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const requestEvents = pgTable(
  "request_events",
  {
    id: serial("id").primaryKey(),
    requestId: integer("request_id").notNull(),
    status: text("status").notNull(),
    note: text("note"),
    actor: text("actor").notNull().default("system"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("request_events_request_idx").on(t.requestId)]
);

export const requestResponses = pgTable(
  "request_responses",
  {
    id: serial("id").primaryKey(),
    requestId: integer("request_id").notNull(),
    donorId: integer("donor_id").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("request_responses_uniq").on(t.requestId, t.donorId)]
);

export const news = pgTable(
  "news",
  {
    id: serial("id").primaryKey(),
    title: text("title").notNull(),
    summary: text("summary"),
    body: text("body").notNull(),
    imageData: text("image_data"), // সংকুচিত ছবি (data URL); /api/news/[id]/image থেকে সার্ভ হয়
    published: boolean("published").notNull().default(false),
    pinned: boolean("pinned").notNull().default(false),
    authorEmail: text("author_email"),
    publishedAt: timestamp("published_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("news_published_idx").on(t.published, t.publishedAt)]
);

export const hospitals = pgTable(
  "hospitals",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    dghsId: text("dghs_id").notNull(), // DGHS Facility ID / Code
    licenseNo: text("license_no").notNull(), // License Registration Number
    address: text("address").notNull(),
    division: text("division").notNull(),
    district: text("district").notNull(),
    upazila: text("upazila").notNull(),
    phone: text("phone").notNull(), // Contact Number (OTP login)
    phoneVerified: boolean("phone_verified").notNull().default(false),
    status: text("status").notNull().default("pending"), // Verification Status: pending | approved | rejected | suspended
    reviewNote: text("review_note"),
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at"),
    consentAt: timestamp("consent_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("hospitals_phone_idx").on(t.phone),
    uniqueIndex("hospitals_dghs_idx").on(t.dghsId),
    uniqueIndex("hospitals_license_idx").on(t.licenseNo),
    index("hospitals_status_idx").on(t.status),
  ]
);

// ───── Smart matching: offers (notification + commitment + reservation) ─────
export const smartOffers = pgTable(
  "smart_offers",
  {
    id: serial("id").primaryKey(),
    requestId: integer("request_id").notNull(),
    donorId: integer("donor_id").notNull(),
    // notified | committed | confirmed | completed | declined | expired
    status: text("status").notNull().default("notified"),
    score: integer("score").notNull().default(0),
    reasons: text("reasons"), // JSON array (Explainable AI)
    contactAllowed: boolean("contact_allowed").notNull().default(false), // request-specific contact permission
    commitUntil: timestamp("commit_until"),
    notifiedAt: timestamp("notified_at").defaultNow().notNull(),
    respondedAt: timestamp("responded_at"),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("smart_offers_uniq").on(t.requestId, t.donorId), index("smart_offers_donor_idx").on(t.donorId, t.status)]
);

export const smartMessages = pgTable(
  "smart_messages",
  {
    id: serial("id").primaryKey(),
    offerId: integer("offer_id").notNull(),
    sender: text("sender").notNull(), // donor | requester
    body: text("body").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("smart_messages_offer_idx").on(t.offerId)]
);

export const transportTasks = pgTable(
  "transport_tasks",
  {
    id: serial("id").primaryKey(),
    requestId: integer("request_id").notNull(),
    offerId: integer("offer_id"),
    fromText: text("from_text").notNull(),
    toText: text("to_text").notNull(),
    district: text("district").notNull(),
    status: text("status").notNull().default("open"), // open | claimed | picked_up | delivered | cancelled
    volunteerId: integer("volunteer_id"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("transport_status_idx").on(t.status, t.district)]
);

// ───── Ambulance directory (admin-managed, public search) ─────
export const ambulances = pgTable(
  "ambulances",
  {
    id: serial("id").primaryKey(),
    providerName: text("provider_name").notNull(),
    driverName: text("driver_name"),
    phone: text("phone").notNull(),
    phone2: text("phone2"),
    type: text("type").notNull().default("normal"), // normal | ac | icu | freezer | air
    division: text("division").notNull(),
    district: text("district").notNull(),
    upazila: text("upazila").notNull(),
    address: text("address"),
    note: text("note"),
    available24h: boolean("available_24h").notNull().default(true),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("ambulances_loc_idx").on(t.district, t.upazila)]
);
