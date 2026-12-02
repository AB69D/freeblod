/** Server start-e ekbar: notun table/column nijei toiri kore (db:push na chalaleo cholbe). */
export async function migrate() {
  try {
    const { db } = await import("@/db");
    const { sql } = await import("drizzle-orm");
    await db.execute(sql`CREATE TABLE IF NOT EXISTS app_settings (
      key text PRIMARY KEY,
      value text NOT NULL,
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await db.execute(sql`ALTER TABLE donors ADD COLUMN IF NOT EXISTS address text`);
    await db.execute(sql`ALTER TABLE donors ADD COLUMN IF NOT EXISTS has_chronic_disease boolean NOT NULL DEFAULT false`);
    await db.execute(sql`ALTER TABLE donors ADD COLUMN IF NOT EXISTS has_infectious_disease boolean NOT NULL DEFAULT false`);
    // --- Request progress tracking + donor responses ---
    await db.execute(sql`ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS tracking_code text`);
    await db.execute(sql`ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS progress text NOT NULL DEFAULT 'submitted'`);
    await db.execute(sql`ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS progress_updated_at timestamp NOT NULL DEFAULT now()`);
    await db.execute(sql`ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS notified_count integer NOT NULL DEFAULT 0`);
    await db.execute(sql`UPDATE blood_requests SET tracking_code = 'FBB-' || upper(substr(md5(random()::text || id::text), 1, 6)) WHERE tracking_code IS NULL`);
    await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS requests_tracking_code_idx ON blood_requests (tracking_code)`);
    await db.execute(sql`CREATE TABLE IF NOT EXISTS request_events (
      id serial PRIMARY KEY,
      request_id integer NOT NULL,
      status text NOT NULL,
      note text,
      actor text NOT NULL DEFAULT 'system',
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS request_events_request_idx ON request_events (request_id)`);
    await db.execute(sql`CREATE TABLE IF NOT EXISTS request_responses (
      id serial PRIMARY KEY,
      request_id integer NOT NULL,
      donor_id integer NOT NULL,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS request_responses_uniq ON request_responses (request_id, donor_id)`);
    // --- News portal ---
    await db.execute(sql`CREATE TABLE IF NOT EXISTS news (
      id serial PRIMARY KEY,
      title text NOT NULL,
      summary text,
      body text NOT NULL,
      image_data text,
      published boolean NOT NULL DEFAULT false,
      pinned boolean NOT NULL DEFAULT false,
      author_email text,
      published_at timestamp,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS news_published_idx ON news (published, published_at)`);
    // --- Hospital verification ---
    await db.execute(sql`CREATE TABLE IF NOT EXISTS hospitals (
      id serial PRIMARY KEY,
      name text NOT NULL,
      dghs_id text NOT NULL,
      license_no text NOT NULL,
      address text NOT NULL,
      division text NOT NULL,
      district text NOT NULL,
      upazila text NOT NULL,
      phone text NOT NULL,
      phone_verified boolean NOT NULL DEFAULT false,
      status text NOT NULL DEFAULT 'pending',
      review_note text,
      reviewed_by text,
      reviewed_at timestamp,
      consent_at timestamp,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS hospitals_phone_idx ON hospitals (phone)`);
    await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS hospitals_dghs_idx ON hospitals (dghs_id)`);
    await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS hospitals_license_idx ON hospitals (license_no)`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS hospitals_status_idx ON hospitals (status)`);
    // --- Smart AI features: quiet hours, trust score, outcomes, offers, messages, transport ---
    await db.execute(sql`ALTER TABLE donors ADD COLUMN IF NOT EXISTS quiet_from integer NOT NULL DEFAULT 22`);
    await db.execute(sql`ALTER TABLE donors ADD COLUMN IF NOT EXISTS quiet_to integer NOT NULL DEFAULT 7`);
    await db.execute(sql`ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS otp_verified boolean NOT NULL DEFAULT false`);
    await db.execute(sql`ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS trust_score integer`);
    await db.execute(sql`ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS trust_flags text`);
    await db.execute(sql`ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS review_status text NOT NULL DEFAULT 'ok'`);
    await db.execute(sql`ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS outcome text`);
    await db.execute(sql`ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS outcome_reason text`);
    await db.execute(sql`ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS fulfilled_units integer NOT NULL DEFAULT 0`);
    await db.execute(sql`ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS closed_at timestamp`);
    await db.execute(sql`UPDATE blood_requests SET closed_at = progress_updated_at WHERE closed_at IS NULL AND status = 'closed'`);
    await db.execute(sql`CREATE TABLE IF NOT EXISTS smart_offers (
      id serial PRIMARY KEY,
      request_id integer NOT NULL,
      donor_id integer NOT NULL,
      status text NOT NULL DEFAULT 'notified',
      score integer NOT NULL DEFAULT 0,
      reasons text,
      contact_allowed boolean NOT NULL DEFAULT false,
      commit_until timestamp,
      notified_at timestamp NOT NULL DEFAULT now(),
      responded_at timestamp,
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS smart_offers_uniq ON smart_offers (request_id, donor_id)`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS smart_offers_donor_idx ON smart_offers (donor_id, status)`);
    await db.execute(sql`CREATE TABLE IF NOT EXISTS smart_messages (
      id serial PRIMARY KEY,
      offer_id integer NOT NULL,
      sender text NOT NULL,
      body text NOT NULL,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS smart_messages_offer_idx ON smart_messages (offer_id)`);
    await db.execute(sql`CREATE TABLE IF NOT EXISTS transport_tasks (
      id serial PRIMARY KEY,
      request_id integer NOT NULL,
      offer_id integer,
      from_text text NOT NULL,
      to_text text NOT NULL,
      district text NOT NULL,
      status text NOT NULL DEFAULT 'open',
      volunteer_id integer,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS transport_status_idx ON transport_tasks (status, district)`);
    await db.execute(sql`CREATE TABLE IF NOT EXISTS ambulances (
      id serial PRIMARY KEY,
      provider_name text NOT NULL,
      driver_name text,
      phone text NOT NULL,
      phone2 text,
      type text NOT NULL DEFAULT 'normal',
      division text NOT NULL,
      district text NOT NULL,
      upazila text NOT NULL,
      address text,
      note text,
      available_24h boolean NOT NULL DEFAULT true,
      active boolean NOT NULL DEFAULT true,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS ambulances_loc_idx ON ambulances (district, upazila)`);
  } catch (e) {
    console.error("Auto-migrate failed (run `npm run db:push`):", e);
  }
}

