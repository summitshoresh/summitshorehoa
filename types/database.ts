/**
 * Mirrors supabase/migrations. Once the project is linked, this can be compared with:
 *   npx supabase gen types typescript --linked
 */
export type UserRole = "homeowner" | "board_member" | "super_admin";
export type AccountStatus = "active" | "deactivated";
export type ConversationCategory = "general_question" | "maintenance_request" | "complaint" | "community_concern" | "other";
export type ConversationStatus = "pending" | "in_progress" | "resolved" | "closed";
export type ConversationPriority = "low" | "normal" | "high" | "urgent";
export type AnnouncementCategory = "general" | "emergency" | "maintenance" | "board_communication" | "meeting_notice";
export type AnnouncementStatus = "draft" | "pending_approval" | "approved" | "rejected" | "published";
export type AnnouncementAudience = "all_homeowners" | "selected_homeowners";
export type DocumentCategory = "meeting_minutes" | "policy" | "community_guideline" | "financial_report" | "meeting_agenda" | "important_notice" | "other";
export type DocumentAccess = "all_members" | "board" | "admins";
export type NotificationType = "announcement" | "request_reply" | "request_status" | "document" | "alert" | "event";
export type EventCategory = "meeting" | "social" | "maintenance" | "deadline" | "other";
export type EmailDeliveryStatus = "queued" | "sent" | "delivered" | "failed";
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Table<Row, Relationships extends Relationship[] = []> = {
  Row: Row;
  Insert: Partial<Row>;
  Update: Partial<Row>;
  Relationships: Relationships;
};
type Relationship = {
  foreignKeyName: string;
  columns: string[];
  isOneToOne: boolean;
  referencedRelation: string;
  referencedColumns: string[];
};
type BelongsTo<Name extends string, Column extends string, Target extends string> = {
  foreignKeyName: Name;
  columns: [Column];
  isOneToOne: false;
  referencedRelation: Target;
  referencedColumns: ["id"];
};
type Timestamps = { created_at: string; updated_at: string };

export type Database = {
  public: {
    Tables: {
      properties: Table<{ id: string; unit_number: string } & Timestamps>;
      profiles: Table<
        {
          id: string; full_name: string; email: string; role: UserRole; status: AccountStatus;
          property_id: string | null; email_verified_at: string | null; deactivated_at: string | null;
          notifications_seen_at: string; terms_version: string | null; terms_accepted_at: string | null; photo_id: string | null;
        } & Timestamps,
        [BelongsTo<"profiles_property_id_fkey", "property_id", "properties">]
      >;
      user_invitations: Table<
        {
          id: string; email: string; full_name: string; role: UserRole; property_id: string | null; token_hash: string;
          expires_at: string; invited_by: string | null; claimed_at: string | null; accepted_at: string | null;
          accepted_user_id: string | null; revoked_at: string | null;
        } & Timestamps,
        [BelongsTo<"user_invitations_property_id_fkey", "property_id", "properties">]
      >;
      conversations: Table<
        {
          id: string; reference_number: string; subject: string; category: ConversationCategory; description: string;
          submitted_by: string; assigned_to: string | null; status: ConversationStatus; priority: ConversationPriority;
        } & Timestamps,
        [
          BelongsTo<"conversations_submitted_by_fkey", "submitted_by", "profiles">,
          BelongsTo<"conversations_assigned_to_fkey", "assigned_to", "profiles">,
        ]
      >;
      conversation_messages: Table<
        { id: string; conversation_id: string; sender_id: string; body: string; created_at: string },
        [
          BelongsTo<"conversation_messages_conversation_id_fkey", "conversation_id", "conversations">,
          BelongsTo<"conversation_messages_sender_id_fkey", "sender_id", "profiles">,
        ]
      >;
      announcements: Table<
        {
          id: string; title: string; content: string; category: AnnouncementCategory; audience: AnnouncementAudience;
          status: AnnouncementStatus; created_by: string; reviewed_by: string | null; reviewed_at: string | null;
          rejection_reason: string | null; published_at: string | null;
        } & Timestamps
      >;
      announcement_recipients: Table<{ id: string; announcement_id: string; user_id: string; created_at: string }>;
      documents: Table<
        {
          id: string; title: string; description: string | null; category: DocumentCategory; access_level: DocumentAccess;
          storage_path: string; file_name: string; mime_type: string; size_bytes: number; uploaded_by: string;
          archived_at: string | null;
        } & Timestamps
      >;
      events: Table<{
        id: string; title: string; description: string; location: string; category: EventCategory; starts_at: string; ends_at: string;
        all_day: boolean; created_by: string; cancelled_at: string | null;
      } & Timestamps>;
      notifications: Table<{
        id: string; user_id: string; type: NotificationType; title: string; body: string | null;
        link_path: string | null; read_at: string | null; created_at: string;
      }>;
      email_delivery_logs: Table<
        {
          id: string; recipient_id: string | null; invitation_id: string | null; recipient_email: string; template: string;
          dedupe_key: string; status: EmailDeliveryStatus; provider_message_id: string | null; error: string | null;
        } & Timestamps
      >;
      direct_threads: Table<{ id: string; subject: string; created_by: string; last_message_at: string; created_at: string }>;
      direct_thread_participants: Table<{ id: string; thread_id: string; user_id: string; last_read_at: string; flagged_at: string | null; archived_at: string | null; trashed_at: string | null; created_at: string }>;
      message_drafts: Table<{ id: string; user_id: string; recipient_id: string | null; subject: string; body: string } & Timestamps>;
      direct_messages: Table<{ id: string; thread_id: string; sender_id: string; body: string; removed_at: string | null; created_at: string }>;
      message_attachments: Table<
        {
          id: string; message_id: string | null; uploaded_by: string; storage_path: string; file_name: string; mime_type: string;
          size_bytes: number; verified_at: string | null; created_at: string;
        },
        [BelongsTo<"message_attachments_message_id_fkey", "message_id", "direct_messages">]
      >;
      member_blocks: Table<{ id: string; blocker_id: string; blocked_id: string; created_at: string }>;
      message_reports: Table<{
        id: string; message_id: string; reported_by: string; reason: string; message_body: string;
        resolution: "dismissed" | "removed" | null; resolved_by: string | null; resolved_at: string | null; created_at: string;
      }>;
      audit_logs: Table<{
        id: string; actor_id: string | null; actor_name: string | null; action: string; entity_type: string;
        entity_id: string | null; details: Json; created_at: string;
      }>;
    };
    Views: Record<never, never>;
    Functions: {
      create_property: { Args: { p_unit_number: string }; Returns: string };
      create_invitation: {
        Args: { p_email: string; p_full_name: string; p_role: UserRole; p_property_id: string | null; p_token_hash: string };
        Returns: string;
      };
      regenerate_invitation: { Args: { p_id: string; p_token_hash: string }; Returns: undefined };
      revoke_invitation: { Args: { p_id: string }; Returns: undefined };
      update_member: { Args: { p_id: string; p_full_name: string; p_role: UserRole; p_property_id: string | null }; Returns: undefined };
      set_member_status: { Args: { p_id: string; p_status: AccountStatus }; Returns: undefined };
      delete_member: { Args: { p_id: string }; Returns: string | null };
      search_members: {
        Args: { p_query: string; p_role: UserRole | null; p_status: AccountStatus | null; p_limit: number; p_offset: number };
        Returns: {
          id: string; full_name: string; email: string; role: UserRole; status: AccountStatus;
          unit_number: string | null; created_at: string; total_count: number;
        }[];
      };
      active_homeowner_count: { Args: Record<never, never>; Returns: number };
      start_thread: { Args: { p_recipient_id: string; p_subject: string; p_body: string; p_attachment_ids: string[] }; Returns: string };
      reply_to_thread: { Args: { p_thread_id: string; p_body: string; p_attachment_ids: string[] }; Returns: string };
      mark_thread_read: { Args: { p_thread_id: string }; Returns: undefined };
      member_directory: { Args: Record<never, never>; Returns: { id: string; full_name: string; role: UserRole; photo_id: string | null }[] };
      set_profile_photo: { Args: { p_photo_id: string | null }; Returns: string | null };
      is_current_photo: { Args: { p_user_id: string; p_photo_id: string }; Returns: boolean };
      mailbox_threads: {
        Args: { p_folder: string; p_query: string; p_unread_only: boolean; p_limit: number; p_offset: number };
        Returns: {
          id: string; subject: string; other_name: string; preview: string; last_message_at: string; last_from_me: boolean;
          unread: boolean; flagged: boolean; has_attachments: boolean; message_count: number; total_count: number;
          other_id: string; other_photo_id: string | null;
        }[];
      };
      change_thread: { Args: { p_thread_id: string; p_change: string }; Returns: undefined };
      save_draft: { Args: { p_id: string | null; p_recipient_id: string | null; p_subject: string; p_body: string }; Returns: string };
      delete_draft: { Args: { p_id: string }; Returns: undefined };
      unread_thread_count: { Args: Record<never, never>; Returns: number };
      get_thread: {
        Args: { p_thread_id: string };
        Returns: {
          subject: string; other_id: string; other_name: string; other_role: UserRole;
          can_reply: boolean; can_block: boolean; blocked_by_me: boolean; unread: boolean; flagged: boolean; archived: boolean; trashed: boolean;
          other_photo_id: string | null;
        }[];
      };
      set_member_block: { Args: { p_user_id: string; p_blocked: boolean }; Returns: undefined };
      report_message: { Args: { p_message_id: string; p_reason: string }; Returns: undefined };
      open_reports: {
        Args: Record<never, never>;
        Returns: {
          id: string; message_id: string; reason: string; message_body: string; sender_id: string; sender_name: string;
          reporter_name: string; sent_at: string; created_at: string;
        }[];
      };
      resolve_report: { Args: { p_id: string; p_remove: boolean }; Returns: undefined };
      reserve_attachment: { Args: { p_storage_path: string; p_file_name: string; p_mime_type: string; p_size_bytes: number }; Returns: string };
      new_notification_count: { Args: Record<never, never>; Returns: number };
      mark_notifications_seen: { Args: Record<never, never>; Returns: undefined };
      mark_notifications_read: { Args: { p_id: string | null }; Returns: undefined };
      save_announcement: {
        Args: { p_id: string | null; p_title: string; p_content: string; p_category: AnnouncementCategory; p_audience: AnnouncementAudience; p_recipient_ids: string[] };
        Returns: string;
      };
      submit_announcement: { Args: { p_id: string }; Returns: undefined };
      publish_announcement: { Args: { p_id: string }; Returns: undefined };
      reject_announcement: { Args: { p_id: string; p_reason: string }; Returns: undefined };
      delete_announcement: { Args: { p_id: string }; Returns: undefined };
      withdraw_announcement: { Args: { p_id: string }; Returns: undefined };
      announcement_recipient_ids: { Args: { p_id: string }; Returns: string[] };
      save_event: {
        Args: {
          p_id: string | null; p_title: string; p_description: string; p_location: string; p_category: EventCategory;
          p_starts_at: string; p_ends_at: string; p_all_day: boolean; p_notify: boolean;
        };
        Returns: string;
      };
      cancel_event: { Args: { p_id: string; p_notify: boolean }; Returns: undefined };
      claim_invitation: { Args: { p_token_hash: string }; Returns: { id: string; email: string; full_name: string }[] };
      release_invitation: { Args: { p_id: string }; Returns: undefined };
      complete_invitation: { Args: { p_id: string; p_user_id: string; p_terms_version: string }; Returns: undefined };
      bootstrap_super_admin: { Args: { p_user_id: string; p_full_name: string }; Returns: undefined };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
