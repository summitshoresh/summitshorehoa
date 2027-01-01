# Summit Shores HOA portal

A private, invitation-only portal for homeowners and board members, built with Next.js, TypeScript, Supabase and Tailwind CSS.

**This is a closed system.** It has no email composer, no way to enter an arbitrary recipient and no inbound email. Keep it that way.

## Setup

Requires Node.js 22.12 or later.

1. `npm install`
2. Create an empty Supabase project.
3. Copy `.env.example` to `.env.local` and fill it in. Never commit it or share its contents.
4. Apply the database migrations and Auth settings:
   ```
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push --dry-run
   npx supabase db push
   npx supabase config push
   ```
   Review what each command proposes before confirming. `supabase/config.jsonc` turns public sign-ups off, and requires passwords of at least 8 characters.
5. `npm run create-admin` creates the first super admin. It works only once.
6. `npm run dev`, then open http://localhost:3000.

The portal is live at `https://portal.summitshoreshoa.org`, hosted on Vercel.

1. Set `SITE_URL=https://portal.summitshoreshoa.org` in the Vercel environment variables, then redeploy. Use the same value in `.env.local` if you invite real people from your computer; use `http://localhost:3000` to test emailed links locally.
2. Set `auth.site_url` in `supabase/config.jsonc` to the same address and run `npx supabase config push`.

Supabase pauses free projects after a week with little activity, which takes the portal offline. `vercel.json` calls `/api/keep-alive` four times a day to prevent that. Supabase does not guarantee it: only a paid plan is never paused. A paused project is resumed from the Supabase dashboard.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run check` | Types, lint, tests and production build, all at once |
| `npm test` | Tests only. No Supabase project is needed |
| `npm run create-admin` | Create the first super admin |

## Security model

- **Row Level Security is the boundary.** Every table denies access unless a policy allows it. Pages and actions also check the user's role, and `proxy.ts` only handles redirects.
- **Roles are read from the database on each request**, so role changes and deactivation apply immediately.
- **Users can change only their own name directly.** Everything else goes through database functions that check for a super admin and write to the audit log.
- **The browser gets no keys and cannot read the session cookie.** It contacts Supabase only to upload or download a file, using short-lived links issued by the server.
- **The secret key** is used only in `lib/supabase/admin.ts` (accepting invitations, blocking sign-in, file links, system email, the keep-alive check) and `scripts/create-admin.ts`.
- **Invitation links** work once, expire after 7 days and are stored only as a hash.

| | Homeowner | Board member | Super admin |
|---|---|---|---|
| Requests and messages | Own | Assigned to them, plus own | All |
| Member records | Own | Own, plus homeowners with a request assigned to them | All |
| Private messages | Own | Own | Own, plus individual messages that were reported |
| Announcements | Published and addressed to them | The same, plus their own drafts | All |
| Documents | Shared with all members | Also board documents | All |
| Invitations, audit log, email log | No | No | Yes |

## Known limits

- **Emailed links use `SITE_URL`**, so they open only on the development computer when it is set to `http://localhost:3000`.
- **Attachments are not scanned for viruses.** Types are restricted and contents are checked against the file name, but a harmful PDF or Office file is still possible.
- **New private messages do not trigger an email.** Members see them when they open the portal.
- **Email ownership is unproven.** Invitation links are also shown to the admin, who can pass them on by hand, so `profiles.email_verified_at` stays empty. Phase 4 must verify an address before sending notifications to it.
- **Members' email addresses cannot be changed** in the portal yet.
- If the server stops midway through accepting an invitation, an unused login can remain. Delete it under Authentication in Supabase, then create a new link.

## Private messages

Any active member can write to any other, one recipient at a time, so nobody can broadcast to the community. The directory shows names, roles and photos only.

- **Privacy:** only the two participants can read a conversation. An administrator can read a single message once a participant reports it.
- **Protection:** homeowners can block each other (staff cannot be blocked). Limits are 20 new conversations a day per homeowner, 100 messages an hour and 50 files a day.
- **Files:** images, PDF, Word, Excel and text, up to 5 per message and 10 MB each, in a private bucket. Access is checked on every download, and links last one minute.
- **Photos:** optimized in the browser before upload by `lib/images/optimize.ts`: JPEG at most 2560 px and 90% quality, PNG without loss. Use the same helper for any new image upload.
- **Viewing files:** clicking a file opens a viewer. Pictures can be zoomed there, PDFs open in a new tab, and nothing downloads until Download is chosen.
- **Outside addresses:** typing an email address in the To field explains that the portal only reaches its own members.
- **Folders:** Inbox, Flagged, Sent, Drafts, Archive and Trash belong to each person. Deleting moves only your own copy to Trash; nothing is erased, and a new message brings the conversation back.

## Profile photos

Members can add, crop, replace and delete their own photo on **My profile**. The browser crops it to a square of at most 512 px and drops location data before uploading. Photos are stored in the private `profile-photos` bucket, only signed-in members can load them, and replacing or deleting one erases the old file.

## Announcements, calendar and notifications

- **Announcements:** board members write drafts and submit them. Only a super admin can publish, to everyone or to selected members. A published announcement must be withdrawn before it can be changed.
- **Calendar:** everyone can view it; only a super admin can schedule, move or cancel events. Adding an event notifies all active members, unless it is already over. When editing, the admin chooses whether to notify.
- **Bell:** the counter shows notifications that arrived since the member last opened it. Unread items stay marked until they are opened. Private messages are counted on the Inbox instead.
- Counters refresh every 30 seconds. Notifications appear in the portal only; they are not emailed.
- Event times are local to the association and have no time zone. `HOA_TIME_ZONE` decides what "today" is and how all other times are shown.

## Joining

1. An administrator chooses **Invite a member**. The person is emailed a private link.
2. The link opens a page showing their email address, where they create a password and accept the user agreement and privacy policy.
3. They are signed in straight away. The accepted version and date are stored on their profile.

The two documents are in `components/legal/documents.tsx` and are public at `/user-agreement` and `/privacy-policy`. They describe how the portal works; have the association review them before inviting homeowners. After changing the wording, update `TERMS_VERSION` in `lib/legal.ts`. Existing members are not asked to accept again.

The email's picture is `lib/resend/invitation-banner.svg`, stored as a PNG in `invitation-banner.ts`.

## Managing members

Each row under **Homeowners** has two icon buttons. The key emails the person a password reset link; it counts towards the same daily limit as the ones they request themselves. The bin permanently deletes the account and its login. An account with messages, requests or other records cannot be deleted, because those records belong to other people too; deactivate it instead. Deletions are recorded in the audit log.

## Installing as an app

The portal can be added to a phone, tablet or computer (`app/manifest.ts`, `public/icons`). Below 1280 px wide, a bottom bar replaces the sidebar. Installing needs HTTPS, so it works once the portal is deployed, or on localhost.

`public/sw.js` only shows an offline page. It must not store portal pages, messages or files, because they would remain on the device after signing out.

## Email

The portal sends invitations and password reset links from `EMAIL_FROM` through Resend. Recipients are always read from stored records, each link is emailed at most once, an address gets at most five of each kind a day, and every attempt is recorded in `email_delivery_logs`. The sender's domain must be verified in Resend. Leave `RESEND_API_KEY` empty to turn email off; the admin can still copy the link.

A reset link opens the portal's own `/reset-password` page with the member's address filled in. The address is looked up from the delivery log by the link's token, so it is never part of the URL. Links last one hour; if you change `otp_expiry` in Supabase, change `LINK_LIFETIME_MS` in `lib/resend/password-reset.ts` and the wording to match. Both email designs are in `lib/resend/templates.ts`.

## Status

**Phase 1, built:** sign-in, password reset, invitations, roles, tables with RLS, homeowner, board and admin dashboards, homeowner management, profile.

**Also built:** private messages with attachments, blocking and reporting; invitation and password reset emails; announcements with approval; event calendar; in-app notifications.

**Phase 2, next**
- Submit requests to the association, with categories and priorities
- Request conversations with replies and unread indicators
- Assignment and status changes
- Show homeowners the names of staff who reply (RLS currently hides staff profiles from them)

**Phase 3:** announcement attachments and scheduled publishing; document uploads and private downloads; board member and audit log pages.

**Phase 4:** notification emails, address verification, delivery logging, rate limits, security review, Vercel deployment.
