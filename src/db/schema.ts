import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

/**
 * Money is integer paise. Dates are IST "YYYY-MM-DD" text; timestamps are ISO-8601 UTC text.
 * Every user-owned table carries user_id (see 03-architecture.md, Data model).
 */

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  createdAt: text("created_at").notNull(),
  /** The owner invites people and removes access. The first user is the owner. */
  isOwner: integer("is_owner", { mode: "boolean" }).notNull().default(false),
  /** Set when the owner removes someone's access; their data stays and access can be restored. */
  disabledAt: text("disabled_at"),
});

/** An email the owner has allowed to sign in. The account is created the first time they ask for a code. */
export const invites = sqliteTable("invites", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  /** What the owner said to call them; becomes their name until they change it. */
  name: text("name"),
  invitedBy: text("invited_by").notNull().references(() => users.id),
  createdAt: text("created_at").notNull(),
  acceptedAt: text("accepted_at"),
});

export const accounts = sqliteTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    kind: text("kind", { enum: ["bank", "card"] }).notNull(),
    name: text("name").notNull(),
    last4: text("last4"),
    color: text("color"),
    // bank
    openingBalancePaise: integer("opening_balance_paise").notNull().default(0),
    countsTowardSafeToSpend: integer("counts_toward_safe_to_spend", { mode: "boolean" }).notNull().default(true),
    /** Part of the emergency fund (a bank account only). Still spendable money: this only says what the fund is made of. */
    isEmergency: integer("is_emergency", { mode: "boolean" }).notNull().default(false),
    // card
    creditLimitPaise: integer("credit_limit_paise"),
    statementDay: integer("statement_day"),
    dueDay: integer("due_day"),
    openingOutstandingPaise: integer("opening_outstanding_paise").notNull().default(0),
    archivedAt: text("archived_at"),
    /** Demo/seed accounts, removed together by "clear demo data". */
    isDemo: integer("is_demo", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    uniqueIndex("accounts_user_name_uq").on(t.userId, t.name),
    check("accounts_card_fields", sql`${t.kind} = 'bank' OR (${t.creditLimitPaise} IS NOT NULL AND ${t.creditLimitPaise} > 0 AND ${t.statementDay} IS NOT NULL AND ${t.statementDay} BETWEEN 1 AND 31 AND ${t.dueDay} IS NOT NULL AND ${t.dueDay} BETWEEN 1 AND 31)`),
  ],
);

export const categories = sqliteTable(
  "categories",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    name: text("name").notNull(),
    kind: text("kind", { enum: ["expense", "income"] }).notNull(),
    isSystem: integer("is_system", { mode: "boolean" }).notNull().default(false),
    /** Spending that cannot stop (rent, bills, groceries): what the runway is measured against. Expense categories only. */
    isEssential: integer("is_essential", { mode: "boolean" }).notNull().default(false),
    archivedAt: text("archived_at"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("categories_user_kind_name_uq").on(t.userId, t.kind, t.name)],
);

export const transactions = sqliteTable(
  "transactions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    type: text("type", { enum: ["expense", "income", "transfer", "bill_payment", "investment", "investment_sale", "loan_payment", "debt_out", "debt_in", "partner_in", "partner_out"] }).notNull(),
    amountPaise: integer("amount_paise").notNull(),
    txnDate: text("txn_date").notNull(),
    accountId: text("account_id").notNull().references(() => accounts.id),
    toAccountId: text("to_account_id").references(() => accounts.id),
    categoryId: text("category_id").references(() => categories.id),
    merchant: text("merchant"),
    note: text("note"),
    status: text("status", { enum: ["draft", "confirmed"] }).notNull().default("confirmed"),
    source: text("source", { enum: ["web", "telegram", "seed", "ai", "emi", "recurring", "loan", "check"] }).notNull().default("web"),
    /** Set on the entries a recurring rule adds by itself, with the date it was due. No foreign key: rules and their entries are handled together in code. */
    recurringRuleId: text("recurring_rule_id"),
    recurringOn: text("recurring_on"),
    /** Set on the instalments an EMI plan adds by itself. No foreign key: plans and their entries are removed together in code. */
    emiPlanId: text("emi_plan_id"),
    emiInstalment: integer("emi_instalment"),
    /** The holding an investment (a purchase) or an investment_sale (proceeds) belongs to. No foreign key: holdings and their entries are handled together in code. */
    holdingId: text("holding_id"),
    /** Set on the entries a loan instalment makes (interest and principal), with the due date. Managed under Loans. */
    loanId: text("loan_id"),
    loanOn: text("loan_on"),
    /** The quantity bought or sold (in 1/10,000 of a unit) on an entry linked to a holding counted by quantity. */
    unitsE4: integer("units_e4"),
    /** On a refund or money paid back: the day of the spending it pays back, so the money-health numbers count it in that month. Null means the day it arrived. */
    countsForDate: text("counts_for_date"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
  },
  (t) => [
    index("txn_user_date_idx").on(t.userId, t.txnDate, t.id),
    index("txn_user_account_date_idx").on(t.userId, t.accountId, t.txnDate),
    index("txn_user_to_account_idx").on(t.userId, t.toAccountId),
    index("txn_user_category_date_idx").on(t.userId, t.categoryId, t.txnDate),
    index("txn_holding_idx").on(t.holdingId),
    // One interest entry and one principal entry per due date; a removed one is never created again.
    uniqueIndex("txn_loan_instalment_uq").on(t.loanId, t.loanOn, t.type),
    // An instalment can be created only once, and a deleted one is never created again.
    uniqueIndex("txn_emi_instalment_uq").on(t.emiPlanId, t.emiInstalment),
    // An occurrence of a recurring rule is created once, and a deleted one is never created again.
    uniqueIndex("txn_recurring_occurrence_uq").on(t.recurringRuleId, t.recurringOn),
    check("txn_amount_positive", sql`${t.amountPaise} > 0`),
    check(
      "txn_transfer_shape",
      sql`(${t.type} IN ('transfer', 'bill_payment') AND ${t.toAccountId} IS NOT NULL AND ${t.toAccountId} <> ${t.accountId} AND ${t.categoryId} IS NULL) OR (${t.type} NOT IN ('transfer', 'bill_payment') AND ${t.toAccountId} IS NULL)`,
    ),
  ],
);

export const merchantAliases = sqliteTable(
  "merchant_aliases",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    alias: text("alias").notNull(),
    merchant: text("merchant").notNull(),
    defaultCategoryId: text("default_category_id").references(() => categories.id),
  },
  (t) => [uniqueIndex("merchant_aliases_user_alias_uq").on(t.userId, t.alias)],
);

/** Only the HMAC of the session token is stored, never the token itself. */
export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    tokenHash: text("token_hash").notNull(),
    expiresAt: text("expires_at").notNull(),
    createdAt: text("created_at").notNull(),
    lastSeenAt: text("last_seen_at").notNull(),
  },
  (t) => [uniqueIndex("sessions_token_hash_uq").on(t.tokenHash), index("sessions_user_idx").on(t.userId)],
);

/** One-time login codes; only a keyed hash of the code is stored. */
export const loginCodes = sqliteTable(
  "login_codes",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    codeHash: text("code_hash").notNull(),
    channel: text("channel", { enum: ["telegram", "email"] }).notNull(),
    expiresAt: text("expires_at").notNull(),
    attempts: integer("attempts").notNull().default(0),
    usedAt: text("used_at"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("login_codes_user_idx").on(t.userId, t.createdAt)],
);

/** Fixed-window counters. The key is a hash, so arbitrary emails or IPs are never stored in clear. */
export const rateLimits = sqliteTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  windowStart: integer("window_start").notNull(),
});

export const telegramLinks = sqliteTable(
  "telegram_links",
  {
    userId: text("user_id").primaryKey().references(() => users.id),
    chatId: text("chat_id").notNull(),
    linkedAt: text("linked_at").notNull(),
  },
  (t) => [uniqueIndex("telegram_links_chat_uq").on(t.chatId)],
);

export const telegramLinkCodes = sqliteTable(
  "telegram_link_codes",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    codeHash: text("code_hash").notNull(),
    expiresAt: text("expires_at").notNull(),
    usedAt: text("used_at"),
  },
  (t) => [uniqueIndex("telegram_link_codes_hash_uq").on(t.codeHash)],
);

/**
 * A half-finished entry from the bot (waiting for you to choose an account, or to confirm). Buttons carry only
 * this short id, because Telegram limits callback data to 64 bytes.
 */
export const botPending = sqliteTable(
  "bot_pending",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    chatId: text("chat_id").notNull(),
    payload: text("payload").notNull(),
    expiresAt: text("expires_at").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("bot_pending_expiry_idx").on(t.expiresAt)],
);

/** Telegram retries updates it thinks failed; remembering each update id makes handling idempotent. */
export const telegramUpdates = sqliteTable("telegram_updates", {
  updateId: integer("update_id").primaryKey(),
  receivedAt: text("received_at").notNull(),
});

/**
 * One recurring monthly limit per expense category. "Monthly" means the user's own month (their start day),
 * so a budget always reads against the cycle they are living in.
 */
export const budgets = sqliteTable(
  "budgets",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    categoryId: text("category_id").notNull().references(() => categories.id),
    limitPaise: integer("limit_paise").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [uniqueIndex("budgets_user_category_uq").on(t.userId, t.categoryId), check("budgets_limit_positive", sql`${t.limitPaise} > 0`)],
);

/** A person money is lent to or borrowed from. A trusted person is never followed up with about what they owe. */
export const contacts = sqliteTable(
  "contacts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    name: text("name").notNull(),
    /** The name in lower case and single-spaced, so "Rahul" and "rahul " are the same person. */
    nameKey: text("name_key").notNull(),
    trusted: integer("trusted", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("contacts_user_name_uq").on(t.userId, t.nameKey)],
);

/**
 * Money lent to someone (they owe you) or borrowed from someone (you owe them). When a bank account is chosen the
 * money moves through it as a debt_out or debt_in entry, never as spending or income; "cash or not tracked" records
 * only the debt. What is still owed is the amount less the payments.
 */
export const debts = sqliteTable(
  "debts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    contactId: text("contact_id").notNull().references(() => contacts.id),
    direction: text("direction", { enum: ["lent", "borrowed"] }).notNull(),
    amountPaise: integer("amount_paise").notNull(),
    date: text("date").notNull(),
    dueDate: text("due_date"),
    note: text("note"),
    /** The bank account the money moved through, and the entry it made; null for cash or untracked. */
    accountId: text("account_id").references(() => accounts.id),
    txnId: text("txn_id"),
    status: text("status", { enum: ["open", "settled"] }).notNull().default("open"),
    settledAt: text("settled_at"),
    /** Written off without being paid back. */
    forgiven: integer("forgiven", { mode: "boolean" }).notNull().default(false),
    /** The last day Alfred asked about it; the next ask is counted from here. */
    lastFollowupOn: text("last_followup_on"),
    followUpStopped: integer("follow_up_stopped", { mode: "boolean" }).notNull().default(false),
    /** Borrowed only: 0 nothing sent, 1 the day-before reminder sent, 2 the due-day one sent. */
    remindStage: integer("remind_stage").notNull().default(0),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("debts_user_status_idx").on(t.userId, t.status), check("debts_amount_positive", sql`${t.amountPaise} > 0`)],
);

/** A repayment against a debt, optionally through a bank account (and then with its own debt_in or debt_out entry). */
export const debtPayments = sqliteTable(
  "debt_payments",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    debtId: text("debt_id").notNull().references(() => debts.id),
    amountPaise: integer("amount_paise").notNull(),
    date: text("date").notNull(),
    accountId: text("account_id").references(() => accounts.id),
    txnId: text("txn_id"),
    note: text("note"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("debt_payments_debt_idx").on(t.debtId), check("debt_payments_amount_positive", sql`${t.amountPaise} > 0`)],
);

/**
 * Something that repeats: rent, a subscription, salary, a SIP. On each due date an entry is added by itself, either
 * confirmed ("auto") or as a draft for the person to confirm or correct ("draft", for amounts that vary).
 */
export const recurringRules = sqliteTable(
  "recurring_rules",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    title: text("title").notNull(),
    type: text("type", { enum: ["expense", "income", "investment", "contribution"] }).notNull(),
    /** For a contribution, the own and employer shares together. */
    amountPaise: integer("amount_paise").notNull(),
    /** No account for a contribution: it adds to an investment valued by typing, with no bank entry. */
    accountId: text("account_id").references(() => accounts.id),
    categoryId: text("category_id").references(() => categories.id),
    frequency: text("frequency", { enum: ["weekly", "monthly", "yearly"] }).notNull(),
    /** Weekly: 1 (Monday) to 7 (Sunday). Monthly and yearly: the day of the month, a day the month lacks becoming its last. */
    day: integer("day").notNull(),
    /** Yearly only: 1 to 12. */
    month: integer("month"),
    startDate: text("start_date").notNull(),
    endDate: text("end_date"),
    mode: text("mode", { enum: ["auto", "draft"] }).notNull().default("auto"),
    /** Days ahead (1 to 7) to be told about the next one; null for no reminder. */
    remindDaysBefore: integer("remind_days_before"),
    /** The due date Alfred last reminded about, so he reminds once per occurrence. */
    lastRemindedFor: text("last_reminded_for"),
    /** Due dates that were skipped on purpose (a skipped one, or the days a pause covered), as a JSON list. */
    skipsJson: text("skips_json"),
    pausedAt: text("paused_at"),
    /** An investment rule (a SIP) can add to a holding: the entries it makes carry the link. */
    holdingId: text("holding_id"),
    /** A contribution rule's parts: the person's share, the employer's, and a pension share that goes to another investment. */
    ownPaise: integer("own_paise").notNull().default(0),
    employerPaise: integer("employer_paise").notNull().default(0),
    pensionPaise: integer("pension_paise").notNull().default(0),
    pensionHoldingId: text("pension_holding_id"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    index("recurring_rules_user_idx").on(t.userId),
    check("recurring_amount_positive", sql`${t.amountPaise} > 0`),
    check("recurring_day_range", sql`${t.day} BETWEEN 1 AND 31`),
  ],
);

/**
 * A purchase converted to equal monthly instalments on a credit card (a phone on a 6-month EMI). The whole amount
 * stays owed on the card, but each statement asks only for that month's instalment, so the instalments are added as
 * ordinary expenses on the card, one a month, on the card's statement day.
 */
export const emiPlans = sqliteTable(
  "emi_plans",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    cardAccountId: text("card_account_id").notNull().references(() => accounts.id),
    title: text("title").notNull(),
    categoryId: text("category_id").references(() => categories.id),
    /** What the instalments add up to, interest included. */
    totalPaise: integer("total_paise").notNull(),
    months: integer("months").notNull(),
    instalmentPaise: integer("instalment_paise").notNull(),
    /** The month of the first instalment's statement, "YYYY-MM". */
    startMonth: text("start_month").notNull(),
    /** The exact amount of each instalment as a JSON list, when the bank's schedule is uneven (a smaller first one, a rounded last one). Null means an even split. */
    amountsJson: text("amounts_json"),
    createdAt: text("created_at").notNull(),
    /** Set when the plan was closed early; instalments already added stay. */
    cancelledAt: text("cancelled_at"),
  },
  (t) => [
    index("emi_plans_user_idx").on(t.userId),
    check("emi_total_positive", sql`${t.totalPaise} > 0`),
    check("emi_instalment_positive", sql`${t.instalmentPaise} > 0`),
    check("emi_months_range", sql`${t.months} BETWEEN 1 AND 60`),
  ],
);

/**
 * Money blocked in a bank account while it waits on something, such as an IPO application paid by UPI mandate.
 * It is not a transaction: the balance does not change until the money is really debited (allotted), but what
 * can be spent is lower while the block lasts. Released holds and allotted ones stay as history.
 */
export const holds = sqliteTable(
  "holds",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    accountId: text("account_id").notNull().references(() => accounts.id),
    title: text("title").notNull(),
    amountPaise: integer("amount_paise").notNull(),
    appliedDate: text("applied_date").notNull(),
    /** When the outcome is due (the allotment date); Alfred asks then. */
    expectedDate: text("expected_date"),
    status: text("status", { enum: ["active", "allotted", "released"] }).notNull().default("active"),
    resolvedAt: text("resolved_at"),
    /** The investment entry created when the application was allotted. */
    resolvedTxnId: text("resolved_txn_id"),
    /** The day Alfred asked about the outcome, so he asks once. */
    remindedOn: text("reminded_on"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("holds_user_status_idx").on(t.userId, t.status), check("holds_amount_positive", sql`${t.amountPaise} > 0`)],
);

/** One row per card payment announced, so Alfred mentions each due date once however often the job runs. */
export const nudgeLog = sqliteTable(
  "nudge_log",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    cardAccountId: text("card_account_id").notNull().references(() => accounts.id),
    dueDate: text("due_date").notNull(),
    sentAt: text("sent_at").notNull(),
  },
  (t) => [uniqueIndex("nudge_log_card_due_uq").on(t.userId, t.cardAccountId, t.dueDate)],
);

/** A warning that a bank cannot cover a debit, sent once per thing due and date. */
export const mandateAlerts = sqliteTable(
  "mandate_alerts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    /** What was due: "recurring:<id>", "loan:<id>". */
    key: text("key").notNull(),
    dueDate: text("due_date").notNull(),
    sentAt: text("sent_at").notNull(),
  },
  (t) => [uniqueIndex("mandate_alerts_uq").on(t.userId, t.key, t.dueDate)],
);

/**
 * A card statement that has been checked against what Alfred expected: asked about once per card and statement, and
 * what was found (it matched, a gap was booked, or the person left it).
 */
export const statementChecks = sqliteTable(
  "statement_checks",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    cardAccountId: text("card_account_id").notNull().references(() => accounts.id),
    statementDate: text("statement_date").notNull(),
    /** What Alfred made the statement total, when it was asked about. */
    expectedPaise: integer("expected_paise").notNull(),
    /** What the statement said; null until the person says. */
    billedPaise: integer("billed_paise"),
    status: text("status", { enum: ["asked", "matched", "booked", "left"] }).notNull().default("asked"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("statement_checks_uq").on(t.userId, t.cardAccountId, t.statementDate)],
);

/** Lets a retried POST /api/transactions (flaky mobile network) return the original instead of duplicating. */
export const idempotencyKeys = sqliteTable(
  "idempotency_keys",
  {
    userId: text("user_id").notNull().references(() => users.id),
    key: text("key").notNull(),
    transactionId: text("transaction_id").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("idempotency_user_key_uq").on(t.userId, t.key)],
);

export const appSettings = sqliteTable("app_settings", {
  userId: text("user_id").primaryKey().references(() => users.id),
  nudgeLeadDays: integer("nudge_lead_days").notNull().default(3),
  nudgeTimeIst: text("nudge_time_ist").notNull().default("10:00"),
  sessionDays: integer("session_days").notNull().default(30),
  /** How Alfred addresses the user; when null a name is derived from the email. */
  displayName: text("display_name"),
  /** Day the user's month starts on (their payday, say). 1 means calendar months. */
  periodStartDay: integer("period_start_day").notNull().default(1),
  /** When the first-run setup guide was finished or skipped; null means it should still be offered. */
  onboardedAt: text("onboarded_at"),
  /** The evening "nothing logged today" check-in, and the Sunday balance check. */
  logNudge: integer("log_nudge", { mode: "boolean" }).notNull().default(true),
  balanceCheck: integer("balance_check", { mode: "boolean" }).notNull().default(true),
  /** The evening check-in is paused through this day (inclusive); null when it is not paused. */
  logNudgeUntil: text("log_nudge_until"),
  /** The morning briefing sent to Telegram, only on days when something needs attention. Off until switched on. */
  morningPush: integer("morning_push", { mode: "boolean" }).notNull().default(false),
  /** On the first morning of each month, a review of the month just ended on Telegram. On unless switched off. */
  monthlyReview: integer("monthly_review", { mode: "boolean" }).notNull().default(true),
  /** Fetch the prices of linked investments every week. */
  priceRefresh: integer("price_refresh", { mode: "boolean" }).notNull().default(true),
  /** When prices were last fetched, for "prices as of". */
  pricesCheckedAt: text("prices_checked_at"),
  /** What the last price refresh did, as JSON, so the list of what changed can be read after the weekly run. */
  pricesLastResult: text("prices_last_result"),
  /** The emergency fund: how many months of essential spending it should cover, an optional typed target, and the months to close a gap over. */
  emergencyMonths: integer("emergency_months").notNull().default(6),
  emergencyTargetPaise: integer("emergency_target_paise"),
  emergencyHorizonMonths: integer("emergency_horizon_months").notNull().default(12),
  /** Measure the living layer on essentials only, or on everything spent now. */
  emergencyBasis: text("emergency_basis", { enum: ["essentials", "lifestyle"] }).notNull().default("lifestyle"),
  /** An amount kept on top of the living layer for medical costs. */
  medicalTargetPaise: integer("medical_target_paise"),
  /** A bank loan at or above this yearly rate (basis points) counts as costly debt in the next-step ladder. */
  costlyDebtBp: integer("costly_debt_bp").notNull().default(1200),
  /** Steps of the ladder the person has chosen to skip, comma separated. */
  ladderSkipped: text("ladder_skipped").notNull().default(""),
});

/** A salary credit that has been planned for, so each is planned once. */
export const salaryLog = sqliteTable(
  "salary_log",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    txnId: text("txn_id").notNull(),
    sentAt: text("sent_at").notNull(),
  },
  (t) => [uniqueIndex("salary_log_uq").on(t.userId, t.txnId)],
);

/**
 * What the logging habit tools have done on a day: the evening check-in or weekly balance check was sent (so a retried run
 * never doubles it), or the person said "nothing today" (which counts as having logged).
 */
export const checkinLog = sqliteTable(
  "checkin_log",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    kind: text("kind", { enum: ["evening", "balance", "none_today", "morning", "review", "review_pending", "prices"] }).notNull(),
    day: text("day").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("checkin_log_uq").on(t.userId, t.kind, t.day)],
);

/**
 * A savings goal. Money put toward it is only set aside: it stays in the bank, but is taken off safe-to-spend
 * while the goal is active. What has been saved is the sum of its contributions.
 */
export const goals = sqliteTable(
  "goals",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    name: text("name").notNull(),
    targetPaise: integer("target_paise").notNull(),
    targetDate: text("target_date"),
    status: text("status", { enum: ["active", "achieved", "archived"] }).notNull().default("active"),
    achievedAt: text("achieved_at"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("goals_user_status_idx").on(t.userId, t.status), check("goals_target_positive", sql`${t.targetPaise} > 0`)],
);

/** Money put toward a goal (positive) or taken back out of it (negative). */
export const goalContributions = sqliteTable(
  "goal_contributions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    goalId: text("goal_id").notNull().references(() => goals.id),
    amountPaise: integer("amount_paise").notNull(),
    date: text("date").notNull(),
    note: text("note"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("goal_contributions_goal_idx").on(t.goalId), check("goal_contributions_nonzero", sql`${t.amountPaise} <> 0`)],
);

/**
 * Something owned that is worth money: shares, an IPO allotment, gold, crypto. Its value is typed by hand
 * (holding_values); what was put in comes from the investment entries linked to it, plus what was invested
 * before Alfred tracked it.
 */
export const holdings = sqliteTable(
  "holdings",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    name: text("name").notNull(),
    /** The `key` of one of the person's holding_kinds (the built-in ones keep the keys stock, fund, gold, crypto, other). */
    kind: text("kind").notNull(),
    /** Invested before it was tracked here, with no bank entry. */
    openingInvestedPaise: integer("opening_invested_paise").notNull().default(0),
    /** value: the worth is typed. units: the worth is the quantity held times a typed rate. */
    tracking: text("tracking", { enum: ["value", "units"] }).notNull().default("value"),
    /** Held before tracking, in 1/10,000 of a unit (only when tracked by quantity). */
    openingUnitsE4: integer("opening_units_e4").notNull().default(0),
    status: text("status", { enum: ["active", "closed"] }).notNull().default("active"),
    closedAt: text("closed_at"),
    /** Part of the emergency fund (a liquid fund, say). */
    isEmergency: integer("is_emergency", { mode: "boolean" }).notNull().default(false),
    /** Counted in the corpus the FIRE plan measures progress against. */
    countsForFire: integer("counts_for_fire", { mode: "boolean" }).notNull().default(true),
    /** The broker or demat account it is held in. No foreign key: accounts and their holdings are handled together in code. Null until chosen. */
    investmentAccountId: text("investment_account_id"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("holdings_user_status_idx").on(t.userId, t.status), check("holdings_opening_nonnegative", sql`${t.openingInvestedPaise} >= 0`)],
);

/**
 * A kind of investment the person can choose: Gold, Silver, Mutual fund. A kind with a unit (g, units, shares, coins) lets a
 * holding be counted by quantity times a rate quoted for `ratePer` units; a kind without one is valued by typing.
 * `holdings.kind` stores the `key`: the built-in kinds keep their old names, custom kinds get a generated id.
 */
export const holdingKinds = sqliteTable(
  "holding_kinds",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    key: text("key").notNull(),
    name: text("name").notNull(),
    unit: text("unit"),
    ratePer: integer("rate_per").notNull().default(1),
    /** Stock (what an IPO allotment creates) and Other (the fallback) cannot be deleted, merged away or archived. */
    isSystem: integer("is_system", { mode: "boolean" }).notNull().default(false),
    /** Whether a holding of this kind is held through a broker account: required (stocks, funds, crypto), optional (a gold ETF), or not used (gold coins, silver). */
    brokerUse: text("broker_use", { enum: ["required", "optional", "never"] }).notNull().default("never"),
    /** A price feed for holdings of this kind outside a broker (gold or silver from the IBJA benchmark), or null for typed rates. */
    feed: text("feed", { enum: ["gold", "silver"] }),
    color: text("color"),
    archivedAt: text("archived_at"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("holding_kinds_user_key_uq").on(t.userId, t.key), check("holding_kinds_rate_per", sql`${t.ratePer} IN (1, 10, 100, 1000)`)],
);

/** A purchase made before tracking, with no bank entry: its quantity, what it cost and the day. Only for holdings counted by quantity. */
export const holdingLots = sqliteTable(
  "holding_lots",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    holdingId: text("holding_id").notNull().references(() => holdings.id),
    date: text("date").notNull(),
    unitsE4: integer("units_e4").notNull(),
    costPaise: integer("cost_paise").notNull(),
    note: text("note"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("holding_lots_holding_idx").on(t.holdingId), check("holding_lots_positive", sql`${t.unitsE4} > 0 AND ${t.costPaise} >= 0`)],
);

/** What a holding was worth on a day, as typed. One per holding per day: a second value that day replaces the first. */
export const holdingValues = sqliteTable(
  "holding_values",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    holdingId: text("holding_id").notNull().references(() => holdings.id),
    date: text("date").notNull(),
    valuePaise: integer("value_paise").notNull(),
    /** The rate typed (for the holding's rate quantity), when it is counted by quantity. */
    ratePaise: integer("rate_paise"),
    /** Where it came from: typed by the person, or fetched automatically (a price feed). A fetch never replaces a typed value for the same day. */
    source: text("source", { enum: ["typed", "auto"] }).notNull().default("typed"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("holding_values_day_uq").on(t.holdingId, t.date), check("holding_values_nonnegative", sql`${t.valuePaise} >= 0`)],
);

/**
 * Money put into an investment valued by typing with no bank entry, such as a month's EPF contribution taken from salary: the
 * person's own share and the employer's. A pension share goes to another investment as a linked entry (same `linkId`).
 */
export const holdingContributions = sqliteTable(
  "holding_contributions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    holdingId: text("holding_id").notNull().references(() => holdings.id),
    date: text("date").notNull(),
    ownPaise: integer("own_paise").notNull().default(0),
    employerPaise: integer("employer_paise").notNull().default(0),
    /** Shared by an entry and the pension entry it created on another investment. */
    linkId: text("link_id"),
    /** "primary" for the entry the person made, "pension" for the one it created. */
    linkRole: text("link_role", { enum: ["primary", "pension"] }),
    note: text("note"),
    /** The recurring rule and due day that made this entry, so a due day gets one entry. Only on the primary entry of a pair. */
    recurringRuleId: text("recurring_rule_id"),
    recurringOn: text("recurring_on"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("holding_contributions_recurring_uq").on(t.recurringRuleId, t.recurringOn), index("holding_contributions_holding_idx").on(t.holdingId), index("holding_contributions_link_idx").on(t.linkId), check("holding_contributions_amounts", sql`${t.ownPaise} >= 0 AND ${t.employerPaise} >= 0 AND ${t.ownPaise} + ${t.employerPaise} > 0`)],
);

/**
 * Another person's money in a shared investment, or a payout back to them. "in" is what they put in (it gives them a share of the
 * holding in proportion to the money put in); "out" is what was paid back. The bank entry (a partner_in or partner_out) is linked
 * by `txnId`; an earlier stake with no bank entry has none.
 */
export const holdingPartnerEntries = sqliteTable(
  "holding_partner_entries",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    holdingId: text("holding_id").notNull().references(() => holdings.id),
    contactId: text("contact_id").notNull().references(() => contacts.id),
    kind: text("kind", { enum: ["in", "out"] }).notNull(),
    date: text("date").notNull(),
    amountPaise: integer("amount_paise").notNull(),
    txnId: text("txn_id"),
    note: text("note"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("holding_partner_holding_idx").on(t.holdingId), index("holding_partner_contact_idx").on(t.contactId), check("holding_partner_amount_positive", sql`${t.amountPaise} > 0`)],
);

/**
 * Money to move out first each period, before anything is called spendable: a transfer to a savings account, money to invest.
 * It repeats every period; `doneFor` is the period start it was last moved for, so it counts as still to move until then.
 */
export const periodReserves = sqliteTable(
  "period_reserves",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    name: text("name").notNull(),
    amountPaise: integer("amount_paise").notNull(),
    doneFor: text("done_for"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("period_reserves_user_idx").on(t.userId), check("period_reserves_amount_positive", sql`${t.amountPaise} > 0`)],
);

/**
 * A bank loan. What is still owed is `principalPaise` (outstanding when tracking began) less the principal repaid since,
 * which comes from the loan_payment entries; interest is each month's outstanding at the rate. Instalments are added on
 * the due date from the paying bank.
 */
export const loans = sqliteTable(
  "loans",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    name: text("name").notNull(),
    lender: text("lender"),
    kind: text("kind", { enum: ["home", "car", "personal", "education", "other"] }).notNull(),
    /** The bank account the instalments are paid from. */
    accountId: text("account_id").notNull().references(() => accounts.id),
    dueDay: integer("due_day").notNull(),
    /** Outstanding when Alfred began tracking it. */
    principalPaise: integer("principal_paise").notNull(),
    anchorDate: text("anchor_date").notNull(),
    /** Yearly rate in basis points: 16.5% is 1650. */
    ratePctBp: integer("rate_pct_bp").notNull(),
    emiPaise: integer("emi_paise").notNull(),
    /** The first instalment Alfred adds. */
    firstDueDate: text("first_due_date").notNull(),
    status: text("status", { enum: ["active", "closed"] }).notNull().default("active"),
    closedAt: text("closed_at"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    index("loans_user_status_idx").on(t.userId, t.status),
    check("loans_principal_positive", sql`${t.principalPaise} > 0`),
    check("loans_emi_positive", sql`${t.emiPaise} > 0`),
    check("loans_due_day", sql`${t.dueDay} BETWEEN 1 AND 31`),
  ],
);

/** One person's financial-independence plan: the assumptions the projection runs on. A null amount means "use my recent average". */
export const firePlan = sqliteTable("fire_plan", {
  userId: text("user_id").primaryKey().references(() => users.id),
  ageNow: integer("age_now"),
  targetAge: integer("target_age"),
  /** What a month costs once work stops, in today's money. */
  monthlySpendPaise: integer("monthly_spend_paise"),
  /** The share of the corpus taken out each year, in basis points: 3.5% is 350. */
  withdrawalRateBp: integer("withdrawal_rate_bp").notNull().default(350),
  inflationBp: integer("inflation_bp").notNull().default(600),
  /** The yearly return assumed before tax, in basis points. */
  returnBp: integer("return_bp").notNull().default(1000),
  monthlySavingPaise: integer("monthly_saving_paise"),
  /** How much the monthly saving rises each year, in basis points. */
  stepupBp: integer("stepup_bp").notNull().default(0),
  updatedAt: text("updated_at").notNull(),
});

/** A health or life cover the person holds, or one through work. Only personal policies carry a premium Alfred plans for. */
export const insurancePolicies = sqliteTable(
  "insurance_policies",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    kind: text("kind", { enum: ["health", "term", "other"] }).notNull(),
    source: text("source", { enum: ["personal", "employer"] }).notNull().default("personal"),
    insurer: text("insurer").notNull(),
    coverPaise: integer("cover_paise").notNull().default(0),
    /** What is paid each period; 0 when someone else pays (cover through work). */
    premiumPaise: integer("premium_paise").notNull().default(0),
    frequency: text("frequency", { enum: ["yearly", "half_yearly", "quarterly", "monthly"] }).notNull().default("yearly"),
    /** A premium or renewal date; later ones follow from it by the frequency. */
    renewalDate: text("renewal_date").notNull(),
    note: text("note"),
    status: text("status", { enum: ["active", "lapsed"] }).notNull().default("active"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("insurance_user_idx").on(t.userId, t.status)],
);

/** The two answers the protection check rests on. */
export const protectionProfile = sqliteTable("protection_profile", {
  userId: text("user_id").primaryKey().references(() => users.id),
  /** Does anyone depend on your income, or would your loans fall on family. */
  dependants: text("dependants", { enum: ["yes", "no", "partly", "unknown"] }).notNull().default("unknown"),
  employerHealth: text("employer_health", { enum: ["yes", "no", "unknown"] }).notNull().default("unknown"),
  updatedAt: text("updated_at").notNull(),
});

/** A renewal reminder that has been sent, so each premium date is reminded once. */
export const insuranceReminders = sqliteTable(
  "insurance_reminders",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    policyId: text("policy_id").notNull(),
    dueDate: text("due_date").notNull(),
    sentAt: text("sent_at").notNull(),
  },
  (t) => [uniqueIndex("insurance_reminders_uq").on(t.userId, t.policyId, t.dueDate)],
);

/** A broker or demat account that holds investments (ICICI Direct, Groww): a place to group holdings, with a note on what it is for. */
export const investmentAccounts = sqliteTable(
  "investment_accounts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    name: text("name").notNull(),
    /** What it is for, in a few words: "Long term, family". */
    purpose: text("purpose"),
    color: text("color"),
    archivedAt: text("archived_at"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("investment_accounts_user_name_uq").on(t.userId, t.name)],
);

/**
 * What the sample ("demo") data made in tables that have no demo marker of their own: one row per thing, so clearing the sample
 * removes exactly these and never anything the person added. Accounts are marked on the account itself (`is_demo`).
 */
export const demoItems = sqliteTable(
  "demo_items",
  {
    userId: text("user_id").notNull().references(() => users.id),
    /** The table the row is in: goals, holdings, contacts and so on. */
    kind: text("kind").notNull(),
    refId: text("ref_id").notNull(),
  },
  (t) => [uniqueIndex("demo_items_uq").on(t.userId, t.kind, t.refId)],
);

/**
 * What a holding is, so its price can be fetched: an NSE or BSE symbol for Yahoo (`TATAPOWER.NS`), or a mutual fund's AMFI scheme
 * code. One per holding; the person confirms it, Alfred only suggests.
 */
export const priceLinks = sqliteTable("price_links", {
  holdingId: text("holding_id").primaryKey().references(() => holdings.id),
  userId: text("user_id").notNull().references(() => users.id),
  feed: text("feed", { enum: ["yahoo", "amfi"] }).notNull(),
  code: text("code").notNull(),
  /** The name the feed gave it, shown so the person can tell it is the right one. */
  label: text("label"),
  createdAt: text("created_at").notNull(),
});
