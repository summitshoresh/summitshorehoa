import { z } from "zod";
import { daysBetween, isDay } from "@/lib/calendar";

export const PASSWORD_MIN = 12;

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.").max(254));
const fullName = z.string().trim().min(1, "Enter a full name.").max(120, "Use 120 characters or fewer.");
// bcrypt ignores anything past 72 bytes.
const newPassword = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
  .refine((value) => new TextEncoder().encode(value).length <= 72, "Use a shorter password (72 bytes at most).");
const optionalId = z.union([z.literal("").transform(() => null), z.uuid("Choose a unit from the list.")]);
const unit = z.string().trim().max(40, "Use 40 characters or fewer.");

const matching = <T extends { password: string; confirm: string }>(schema: z.ZodType<T>) =>
  schema.refine((value) => value.password === value.confirm, { path: ["confirm"], message: "The passwords do not match." });

export const loginSchema = z.object({ email, password: z.string().min(1, "Enter your password.").max(200) });
export const emailSchema = z.object({ email });
export const newPasswordSchema = matching(z.object({ password: newPassword, confirm: z.string() }));
export const acceptInvitationSchema = matching(
  z.object({ password: newPassword, confirm: z.string(), agree: z.literal("on", "Agree to the user agreement and privacy policy to continue.") }),
);
export const changePasswordSchema = matching(
  z.object({ current: z.string().min(1, "Enter your current password.").max(200), password: newPassword, confirm: z.string() }),
);
export const profileSchema = z.object({ full_name: fullName });

export const invitationSchema = z.object({
  full_name: fullName,
  email,
  role: z.enum(["homeowner", "board_member"]),
  property_id: optionalId,
  new_unit: unit,
});
export const memberSchema = z.object({
  id: z.uuid(),
  full_name: fullName,
  role: z.enum(["homeowner", "board_member", "super_admin"]),
  property_id: optionalId,
  new_unit: unit,
});
export const announcementCategory = z.enum(["general", "emergency", "maintenance", "board_communication", "meeting_notice"]);
const newOrId = z.union([z.literal("").transform(() => null), z.uuid()]);
const title = z.string().trim().min(1, "Enter a title.").max(200, "Use 200 characters or fewer.");
export const announcementSchema = z.object({
  id: newOrId,
  title,
  content: z.string().trim().min(1, "Write the message.").max(50_000, "This message is too long."),
  category: announcementCategory,
  audience: z.enum(["all_homeowners", "selected_homeowners"]),
  recipient_ids: z.array(z.uuid()).max(500),
}).refine((value) => value.audience === "all_homeowners" || value.recipient_ids.length > 0, { path: ["recipient_ids"], message: "Choose at least one person." });

const day = z.string().refine(isDay, "Choose a date.");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a time.");
const checkbox = z.literal("on").optional().transform(Boolean);
export const eventSchema = z.object({
  id: newOrId,
  title,
  description: z.string().trim().max(5000, "Use 5,000 characters or fewer."),
  location: z.string().trim().max(200, "Use 200 characters or fewer."),
  category: z.enum(["meeting", "social", "maintenance", "deadline", "other"]),
  start_date: day,
  end_date: day,
  // Not sent for all-day events.
  start_time: time.default("00:00"),
  end_time: time.default("23:59"),
  all_day: checkbox,
  notify: checkbox,
}).refine((value) => value.end_date + (value.all_day ? "" : value.end_time) >= value.start_date + (value.all_day ? "" : value.start_time), { path: ["end_date"], message: "The end must be after the start." })
  .refine((value) => daysBetween(value.start_date, value.end_date) < 59, { path: ["end_date"], message: "An event can last up to 59 days." });

export const idSchema = z.object({ id: z.uuid() });
export const memberStatusSchema = z.object({ id: z.uuid(), status: z.enum(["active", "deactivated"]) });

const PAGE_LIMIT = 10_000;
/** Search parameters come from the address bar, so bad values fall back instead of failing. */
export const memberFiltersSchema = z.object({
  q: z.string().trim().max(100).catch(""),
  role: z.enum(["all", "homeowner", "board_member", "super_admin"]).catch("homeowner"),
  status: z.enum(["all", "active", "deactivated"]).catch("all"),
  page: z.coerce.number().int().min(1).max(PAGE_LIMIT).catch(1),
});
export type MemberFilters = z.infer<typeof memberFiltersSchema>;
