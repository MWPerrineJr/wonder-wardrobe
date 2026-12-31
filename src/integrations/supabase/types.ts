export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      ai_job_state: {
        Row: {
          consecutive_failures: number
          items_on_date: string | null
          items_today: number
          job_name: string
          last_error: string | null
          last_run_at: string | null
          lease_until: string | null
          paused_at: string | null
          paused_reason: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          consecutive_failures?: number
          items_on_date?: string | null
          items_today?: number
          job_name: string
          last_error?: string | null
          last_run_at?: string | null
          lease_until?: string | null
          paused_at?: string | null
          paused_reason?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          consecutive_failures?: number
          items_on_date?: string | null
          items_today?: number
          job_name?: string
          last_error?: string | null
          last_run_at?: string | null
          lease_until?: string | null
          paused_at?: string | null
          paused_reason?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      analytics_insights: {
        Row: {
          created_at: string
          id: string
          input_fingerprint: string
          model: string | null
          payload: NonNullable<Json>
          range_days: number
          shop_id: string
          updated_at: string
          window_end: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          input_fingerprint: string
          model?: string | null
          payload: NonNullable<Json>
          range_days: number
          shop_id: string
          updated_at?: string
          window_end: string
          window_start: string
        }
        Update: {
          created_at?: string
          id?: string
          input_fingerprint?: string
          model?: string | null
          payload?: NonNullable<Json>
          range_days?: number
          shop_id?: string
          updated_at?: string
          window_end?: string
          window_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "analytics_insights_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      app_runtime_settings: {
        Row: {
          key: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      app_user_connections: {
        Row: {
          account_email: string | null
          connection_key_ciphertext: string
          connector_id: string
          created_at: string
          id: string
          last_synced_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_email?: string | null
          connection_key_ciphertext: string
          connector_id: string
          created_at?: string
          id?: string
          last_synced_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_email?: string | null
          connection_key_ciphertext?: string
          connector_id?: string
          created_at?: string
          id?: string
          last_synced_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      booking_calendar_outbox: {
        Row: {
          action: string
          attempt_count: number
          attempts: number
          booking_id: string
          created_at: string
          id: string
          last_error: string | null
          next_attempt_at: string
          processed_at: string | null
          provider_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action: string
          attempt_count?: number
          attempts?: number
          booking_id: string
          created_at?: string
          id?: string
          last_error?: string | null
          next_attempt_at?: string
          processed_at?: string | null
          provider_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          action?: string
          attempt_count?: number
          attempts?: number
          booking_id?: string
          created_at?: string
          id?: string
          last_error?: string | null
          next_attempt_at?: string
          processed_at?: string | null
          provider_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_calendar_outbox_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_calendar_outbox_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          amount_due_cents: number | null
          amount_paid_cents: number
          cancellation_reason: string | null
          cancelled_at: string | null
          created_at: string
          customer_id: string | null
          customer_name: string | null
          customer_phone: string | null
          ends_at: string
          google_event_id: string | null
          hold_expires_at: string | null
          id: string
          notes: string | null
          paid_at: string | null
          payment_environment: string | null
          payment_status: string
          price_cents: number
          processing_fee_cents: number | null
          provider_id: string | null
          refunded_at: string | null
          refunded_cents: number
          service_id: string
          shop_id: string
          source: string
          starts_at: string
          status: Database["public"]["Enums"]["booking_status"]
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_due_cents?: number | null
          amount_paid_cents?: number
          cancellation_reason?: string | null
          cancelled_at?: string | null
          created_at?: string
          customer_id?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          ends_at: string
          google_event_id?: string | null
          hold_expires_at?: string | null
          id?: string
          notes?: string | null
          paid_at?: string | null
          payment_environment?: string | null
          payment_status?: string
          price_cents: number
          processing_fee_cents?: number | null
          provider_id?: string | null
          refunded_at?: string | null
          refunded_cents?: number
          service_id: string
          shop_id: string
          source?: string
          starts_at: string
          status?: Database["public"]["Enums"]["booking_status"]
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          updated_at?: string
        }
        Update: {
          amount_due_cents?: number | null
          amount_paid_cents?: number
          cancellation_reason?: string | null
          cancelled_at?: string | null
          created_at?: string
          customer_id?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          ends_at?: string
          google_event_id?: string | null
          hold_expires_at?: string | null
          id?: string
          notes?: string | null
          paid_at?: string | null
          payment_environment?: string | null
          payment_status?: string
          price_cents?: number
          processing_fee_cents?: number | null
          provider_id?: string | null
          refunded_at?: string | null
          refunded_cents?: number
          service_id?: string
          shop_id?: string
          source?: string
          starts_at?: string
          status?: Database["public"]["Enums"]["booking_status"]
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      booth_links: {
        Row: {
          accepted_at: string | null
          created_at: string
          expires_at: string
          host_shop_id: string
          id: string
          renter_shop_id: string | null
          token: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          expires_at: string
          host_shop_id: string
          id?: string
          renter_shop_id?: string | null
          token?: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          expires_at?: string
          host_shop_id?: string
          id?: string
          renter_shop_id?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "booth_links_host_shop_id_fkey"
            columns: ["host_shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booth_links_renter_shop_id_fkey"
            columns: ["renter_shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      client_contacts: {
        Row: {
          booking_id: string
          contacted_on: string
          created_at: string
          id: string
          shop_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          contacted_on: string
          created_at?: string
          id?: string
          shop_id: string
        }
        Update: {
          booking_id?: string
          contacted_on?: string
          created_at?: string
          id?: string
          shop_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_contacts_booking_id_shop_id_fkey"
            columns: ["booking_id", "shop_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id", "shop_id"]
          },
          {
            foreignKeyName: "client_contacts_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      client_notes: {
        Row: {
          author_id: string
          body: string
          created_at: string
          customer_id: string
          id: string
          shop_id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          customer_id: string
          id?: string
          shop_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          customer_id?: string
          id?: string
          shop_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_notes_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      comp_codes: {
        Row: {
          code: string
          created_at: string
          expires_at: string | null
          id: string
          is_active: boolean
          max_redemptions: number
          note: string | null
          redeemed_count: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          max_redemptions?: number
          note?: string | null
          redeemed_count?: number
        }
        Update: {
          code?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          max_redemptions?: number
          note?: string | null
          redeemed_count?: number
        }
        Relationships: []
      }
      comp_grants: {
        Row: {
          code_id: string | null
          created_at: string
          id: string
          redeemed_at: string
          redeemed_by: string | null
          shop_id: string
        }
        ComputedFields: never
        Insert: {
          code_id?: string | null
          created_at?: string
          id?: string
          redeemed_at?: string
          redeemed_by?: string | null
          shop_id: string
        }
        Update: {
          code_id?: string | null
          created_at?: string
          id?: string
          redeemed_at?: string
          redeemed_by?: string | null
          shop_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comp_grants_code_id_fkey"
            columns: ["code_id"]
            isOneToOne: false
            referencedRelation: "comp_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comp_grants_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: true
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_feedback: {
        Row: {
          abuse_categories: string[]
          abuse_severity: string
          ai_fraud_flags: string[]
          ai_fraud_score: number | null
          created_at: string
          customer_email: string | null
          customer_id: string | null
          customer_name: string | null
          emotion: string | null
          enriched_at: string | null
          enrichment_attempts: number
          enrichment_error: string | null
          enrichment_last_attempt_at: string | null
          enrichment_model: string | null
          enrichment_next_attempt_at: string | null
          enrichment_raw: Json | null
          enrichment_status: string
          explanation: string | null
          fraud_flags: string[]
          fraud_score: number
          id: string
          is_quarantined: boolean
          key_phrases: string[]
          message: string | null
          moderated_at: string | null
          moderation_reason: string | null
          owner_reviewed_at: string | null
          rating: number | null
          recommended_response: string | null
          sentiment_label: string | null
          sentiment_score: number | null
          shop_id: string
          source: string | null
          status: string
          summary: string | null
          updated_at: string
          urgency: string | null
        }
        ComputedFields: never
        Insert: {
          abuse_categories?: string[]
          abuse_severity?: string
          ai_fraud_flags?: string[]
          ai_fraud_score?: number | null
          created_at?: string
          customer_email?: string | null
          customer_id?: string | null
          customer_name?: string | null
          emotion?: string | null
          enriched_at?: string | null
          enrichment_attempts?: number
          enrichment_error?: string | null
          enrichment_last_attempt_at?: string | null
          enrichment_model?: string | null
          enrichment_next_attempt_at?: string | null
          enrichment_raw?: Json | null
          enrichment_status?: string
          explanation?: string | null
          fraud_flags?: string[]
          fraud_score?: number
          id?: string
          is_quarantined?: boolean
          key_phrases?: string[]
          message?: string | null
          moderated_at?: string | null
          moderation_reason?: string | null
          owner_reviewed_at?: string | null
          rating?: number | null
          recommended_response?: string | null
          sentiment_label?: string | null
          sentiment_score?: number | null
          shop_id: string
          source?: string | null
          status?: string
          summary?: string | null
          updated_at?: string
          urgency?: string | null
        }
        Update: {
          abuse_categories?: string[]
          abuse_severity?: string
          ai_fraud_flags?: string[]
          ai_fraud_score?: number | null
          created_at?: string
          customer_email?: string | null
          customer_id?: string | null
          customer_name?: string | null
          emotion?: string | null
          enriched_at?: string | null
          enrichment_attempts?: number
          enrichment_error?: string | null
          enrichment_last_attempt_at?: string | null
          enrichment_model?: string | null
          enrichment_next_attempt_at?: string | null
          enrichment_raw?: Json | null
          enrichment_status?: string
          explanation?: string | null
          fraud_flags?: string[]
          fraud_score?: number
          id?: string
          is_quarantined?: boolean
          key_phrases?: string[]
          message?: string | null
          moderated_at?: string | null
          moderation_reason?: string | null
          owner_reviewed_at?: string | null
          rating?: number | null
          recommended_response?: string | null
          sentiment_label?: string | null
          sentiment_score?: number | null
          shop_id?: string
          source?: string | null
          status?: string
          summary?: string | null
          updated_at?: string
          urgency?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_feedback_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      day_closings: {
        Row: {
          closed_at: string
          counted_cash_cents: number
          expected_cash_cents: number
          id: string
          note: string | null
          shop_date: string
          shop_id: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string
          counted_cash_cents: number
          expected_cash_cents: number
          id?: string
          note?: string | null
          shop_date: string
          shop_id: string
        }
        Update: {
          closed_at?: string
          counted_cash_cents?: number
          expected_cash_cents?: number
          id?: string
          note?: string | null
          shop_date?: string
          shop_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "day_closings_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount_cents: number
          category: string
          created_at: string
          expense_date: string
          id: string
          note: string | null
          repeating_expense_id: string | null
          repeating_month: string | null
          shop_id: string
          supplier: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          category: string
          created_at?: string
          expense_date: string
          id?: string
          note?: string | null
          repeating_expense_id?: string | null
          repeating_month?: string | null
          shop_id: string
          supplier?: string | null
        }
        Update: {
          amount_cents?: number
          category?: string
          created_at?: string
          expense_date?: string
          id?: string
          note?: string | null
          repeating_expense_id?: string | null
          repeating_month?: string | null
          shop_id?: string
          supplier?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_repeating_expense_id_fkey"
            columns: ["repeating_expense_id"]
            isOneToOne: false
            referencedRelation: "repeating_expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_reports: {
        Row: {
          complaint_themes: NonNullable<Json>
          created_at: string
          feedback_count: number
          id: string
          model: string | null
          overall_sentiment: number | null
          praise_themes: NonNullable<Json>
          shop_id: string
          suggestions: NonNullable<Json>
          summary: string | null
          window_end: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          complaint_themes?: NonNullable<Json>
          created_at?: string
          feedback_count?: number
          id?: string
          model?: string | null
          overall_sentiment?: number | null
          praise_themes?: NonNullable<Json>
          shop_id: string
          suggestions?: NonNullable<Json>
          summary?: string | null
          window_end: string
          window_start: string
        }
        Update: {
          complaint_themes?: NonNullable<Json>
          created_at?: string
          feedback_count?: number
          id?: string
          model?: string | null
          overall_sentiment?: number | null
          praise_themes?: NonNullable<Json>
          shop_id?: string
          suggestions?: NonNullable<Json>
          summary?: string | null
          window_end?: string
          window_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_reports_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      owner_signups: {
        Row: {
          created_at: string
          first_touch_at: string | null
          heard_about: string | null
          heard_about_detail: string | null
          id: string
          landing_referrer: string | null
          last_synced_at: string | null
          owner_email: string | null
          owner_id: string
          owner_name: string | null
          plan_state: string
          shop_id: string
          shop_name: string
          shop_slug: string
          signed_up_at: string
          signup_trial_ends_at: string | null
          stripe_subscription_id: string | null
          trial_ends_at: string | null
          trial_expires_notified_at: string | null
          trial_source: string
          trial_started_at: string | null
          updated_at: string
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          first_touch_at?: string | null
          heard_about?: string | null
          heard_about_detail?: string | null
          id?: string
          landing_referrer?: string | null
          last_synced_at?: string | null
          owner_email?: string | null
          owner_id: string
          owner_name?: string | null
          plan_state?: string
          shop_id: string
          shop_name: string
          shop_slug: string
          signed_up_at?: string
          signup_trial_ends_at?: string | null
          stripe_subscription_id?: string | null
          trial_ends_at?: string | null
          trial_expires_notified_at?: string | null
          trial_source?: string
          trial_started_at?: string | null
          updated_at?: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Update: {
          created_at?: string
          first_touch_at?: string | null
          heard_about?: string | null
          heard_about_detail?: string | null
          id?: string
          landing_referrer?: string | null
          last_synced_at?: string | null
          owner_email?: string | null
          owner_id?: string
          owner_name?: string | null
          plan_state?: string
          shop_id?: string
          shop_name?: string
          shop_slug?: string
          signed_up_at?: string
          signup_trial_ends_at?: string | null
          stripe_subscription_id?: string | null
          trial_ends_at?: string | null
          trial_expires_notified_at?: string | null
          trial_source?: string
          trial_started_at?: string | null
          updated_at?: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "owner_signups_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: true
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      owner_trial_events: {
        Row: {
          created_at: string
          event: string
          id: string
          occurred_at: string
          owner_id: string | null
          plan_state: string | null
          shop_id: string
          source: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event: string
          id?: string
          occurred_at?: string
          owner_id?: string | null
          plan_state?: string | null
          shop_id: string
          source?: string | null
        }
        Update: {
          created_at?: string
          event?: string
          id?: string
          occurred_at?: string
          owner_id?: string | null
          plan_state?: string | null
          shop_id?: string
          source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "owner_trial_events_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_events: {
        Row: {
          attempts: number
          created_at: string
          environment: string
          event_id: string
          event_type: string
          id: string
          last_error: string | null
          processed_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          environment: string
          event_id: string
          event_type: string
          id?: string
          last_error?: string | null
          processed_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          environment?: string
          event_id?: string
          event_type?: string
          id?: string
          last_error?: string | null
          processed_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      phone_payments: {
        Row: {
          amount_cents: number
          booking_id: string | null
          created_at: string
          environment: string
          expires_at: string
          id: string
          items: NonNullable<Json>
          paid_at: string | null
          processing_fee_cents: number
          processor: string
          processor_checkout_id: string | null
          processor_payment_id: string | null
          refund_reason: string | null
          refunded_at: string | null
          request_id: string
          sale: NonNullable<Json>
          sale_id: string | null
          shop_id: string
          status: string
          tip_cents: number
          token: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          booking_id?: string | null
          created_at?: string
          environment: string
          expires_at: string
          id?: string
          items: NonNullable<Json>
          paid_at?: string | null
          processing_fee_cents?: number
          processor: string
          processor_checkout_id?: string | null
          processor_payment_id?: string | null
          refund_reason?: string | null
          refunded_at?: string | null
          request_id: string
          sale: NonNullable<Json>
          sale_id?: string | null
          shop_id: string
          status?: string
          tip_cents?: number
          token?: string
        }
        Update: {
          amount_cents?: number
          booking_id?: string | null
          created_at?: string
          environment?: string
          expires_at?: string
          id?: string
          items?: NonNullable<Json>
          paid_at?: string | null
          processing_fee_cents?: number
          processor?: string
          processor_checkout_id?: string | null
          processor_payment_id?: string | null
          refund_reason?: string | null
          refunded_at?: string | null
          request_id?: string
          sale?: NonNullable<Json>
          sale_id?: string | null
          shop_id?: string
          status?: string
          tip_cents?: number
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "phone_payments_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "phone_payments_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: true
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "phone_payments_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_refunds: {
        Row: {
          amount_cents: number
          created_at: string
          phone_payment_id: string
          processor_refund_id: string | null
          sale_id: string
          sent_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          phone_payment_id: string
          processor_refund_id?: string | null
          sale_id: string
          sent_at?: string | null
        }
        Update: {
          amount_cents?: number
          created_at?: string
          phone_payment_id?: string
          processor_refund_id?: string | null
          sale_id?: string
          sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "phone_refunds_phone_payment_id_fkey"
            columns: ["phone_payment_id"]
            isOneToOne: false
            referencedRelation: "phone_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "phone_refunds_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: true
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      processing_fee_acceptances: {
        Row: {
          accepted_at: string
          accepted_by: string | null
          fixed_cents: number
          id: string
          rate_basis_points: number
          shop_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          accepted_by?: string | null
          fixed_cents: number
          id?: string
          rate_basis_points: number
          shop_id: string
        }
        Update: {
          accepted_at?: string
          accepted_by?: string | null
          fixed_cents?: number
          id?: string
          rate_basis_points?: number
          shop_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "processing_fee_acceptances_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string | null
          id: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      providers: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string
          display_name: string
          id: string
          is_active: boolean
          shop_id: string
          specialties: string[]
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          display_name: string
          id?: string
          is_active?: boolean
          shop_id: string
          specialties?: string[]
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string
          id?: string
          is_active?: boolean
          shop_id?: string
          specialties?: string[]
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "providers_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      repeating_expenses: {
        Row: {
          added_through: string | null
          amount_cents: number
          category: string
          created_at: string
          day_of_month: number
          end_month: string | null
          id: string
          shop_id: string
          start_month: string
          supplier: string | null
        }
        ComputedFields: never
        Insert: {
          added_through?: string | null
          amount_cents: number
          category: string
          created_at?: string
          day_of_month: number
          end_month?: string | null
          id?: string
          shop_id: string
          start_month: string
          supplier?: string | null
        }
        Update: {
          added_through?: string | null
          amount_cents?: number
          category?: string
          created_at?: string
          day_of_month?: number
          end_month?: string | null
          id?: string
          shop_id?: string
          start_month?: string
          supplier?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "repeating_expenses_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_items: {
        Row: {
          corrects_item_id: string | null
          discount_cents: number
          id: string
          kind: string
          name: string
          position: number
          provider_id: string | null
          provider_name: string | null
          quantity: number
          sale_id: string
          tax_cents: number
          total_cents: number
          unit_price_cents: number
        }
        ComputedFields: never
        Insert: {
          corrects_item_id?: string | null
          discount_cents: number
          id?: string
          kind: string
          name: string
          position: number
          provider_id?: string | null
          provider_name?: string | null
          quantity: number
          sale_id: string
          tax_cents: number
          total_cents: number
          unit_price_cents: number
        }
        Update: {
          corrects_item_id?: string | null
          discount_cents?: number
          id?: string
          kind?: string
          name?: string
          position?: number
          provider_id?: string | null
          provider_name?: string | null
          quantity?: number
          sale_id?: string
          tax_cents?: number
          total_cents?: number
          unit_price_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "sale_items_corrects_item_id_fkey"
            columns: ["corrects_item_id"]
            isOneToOne: true
            referencedRelation: "sale_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_payments: {
        Row: {
          amount_cents: number
          id: string
          method: string
          sale_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          id?: string
          method: string
          sale_id: string
        }
        Update: {
          amount_cents?: number
          id?: string
          method?: string
          sale_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sale_payments_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      sales: {
        Row: {
          booking_id: string | null
          cash_discount_cents: number
          corrects_sale_id: string | null
          created_at: string
          deposit_cents: number
          discount_cents: number
          due_cents: number
          id: string
          kind: string
          request_id: string
          shop_date: string
          shop_id: string
          subtotal_cents: number
          tax_cents: number
          tax_rate_thousandths: number
          tip_cents: number
          tip_provider_id: string | null
          tip_provider_name: string | null
          total_cents: number
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          cash_discount_cents: number
          corrects_sale_id?: string | null
          created_at?: string
          deposit_cents: number
          discount_cents: number
          due_cents: number
          id?: string
          kind: string
          request_id: string
          shop_date: string
          shop_id: string
          subtotal_cents: number
          tax_cents: number
          tax_rate_thousandths: number
          tip_cents: number
          tip_provider_id?: string | null
          tip_provider_name?: string | null
          total_cents: number
        }
        Update: {
          booking_id?: string | null
          cash_discount_cents?: number
          corrects_sale_id?: string | null
          created_at?: string
          deposit_cents?: number
          discount_cents?: number
          due_cents?: number
          id?: string
          kind?: string
          request_id?: string
          shop_date?: string
          shop_id?: string
          subtotal_cents?: number
          tax_cents?: number
          tax_rate_thousandths?: number
          tip_cents?: number
          tip_provider_id?: string | null
          tip_provider_name?: string | null
          total_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "sales_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_corrects_sale_id_fkey"
            columns: ["corrects_sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_tip_provider_id_fkey"
            columns: ["tip_provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
        ]
      }
      services: {
        Row: {
          category: Database["public"]["Enums"]["service_category"]
          created_at: string
          description: string | null
          duration_minutes: number
          id: string
          is_active: boolean
          name: string
          price_cents: number
          shop_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: Database["public"]["Enums"]["service_category"]
          created_at?: string
          description?: string | null
          duration_minutes: number
          id?: string
          is_active?: boolean
          name: string
          price_cents: number
          shop_id: string
          updated_at?: string
        }
        Update: {
          category?: Database["public"]["Enums"]["service_category"]
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          is_active?: boolean
          name?: string
          price_cents?: number
          shop_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "services_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_hours: {
        Row: {
          close_time: string
          created_at: string
          id: string
          is_closed: boolean
          open_time: string
          shop_id: string
          updated_at: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          close_time?: string
          created_at?: string
          id?: string
          is_closed?: boolean
          open_time?: string
          shop_id: string
          updated_at?: string
          weekday: number
        }
        Update: {
          close_time?: string
          created_at?: string
          id?: string
          is_closed?: boolean
          open_time?: string
          shop_id?: string
          updated_at?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "shop_hours_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_payment_links: {
        Row: {
          cash_app_url: string | null
          paypal_url: string | null
          shop_id: string
          square_url: string | null
          updated_at: string
          venmo_url: string | null
        }
        ComputedFields: never
        Insert: {
          cash_app_url?: string | null
          paypal_url?: string | null
          shop_id: string
          square_url?: string | null
          updated_at?: string
          venmo_url?: string | null
        }
        Update: {
          cash_app_url?: string | null
          paypal_url?: string | null
          shop_id?: string
          square_url?: string | null
          updated_at?: string
          venmo_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shop_payment_links_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: true
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_payout_accounts: {
        Row: {
          charges_enabled: boolean
          created_at: string
          details_submitted: boolean
          environment: string
          id: string
          payouts_enabled: boolean
          shop_id: string
          stripe_account_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          charges_enabled?: boolean
          created_at?: string
          details_submitted?: boolean
          environment?: string
          id?: string
          payouts_enabled?: boolean
          shop_id: string
          stripe_account_id: string
          updated_at?: string
        }
        Update: {
          charges_enabled?: boolean
          created_at?: string
          details_submitted?: boolean
          environment?: string
          id?: string
          payouts_enabled?: boolean
          shop_id?: string
          stripe_account_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_payout_accounts_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_portfolio: {
        Row: {
          caption: string | null
          created_at: string
          id: string
          image_url: string
          shop_id: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          id?: string
          image_url: string
          shop_id: string
          storage_path: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          id?: string
          image_url?: string
          shop_id?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_portfolio_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      shops: {
        Row: {
          address: string | null
          cancel_free_hours: number
          cash_discount_basis_points: number
          categories: Database["public"]["Enums"]["service_category"][]
          contact_phone: string | null
          cover_image_url: string | null
          created_at: string
          deletion_reminder_sent_at: string | null
          deposit_percent: number
          description: string | null
          facebook_url: string | null
          free_until: string | null
          google_review_url: string | null
          id: string
          instagram_url: string | null
          is_test: boolean
          late_cancel_fee_percent: number
          logo_url: string | null
          name: string
          offline_notice_sent_at: string | null
          offline_since: string | null
          owner_id: string
          plan_notice_sent_at: string | null
          prepay_mode: string
          reschedule_allowed: boolean
          reschedule_min_hours: number
          slug: string
          social_links: NonNullable<Json>
          tax_products: boolean
          tax_rate_thousandths: number
          tax_services: boolean
          tiktok_url: string | null
          timezone: string
          updated_at: string
          website_url: string | null
          whatsapp: string | null
          x_url: string | null
          youtube_url: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          cancel_free_hours?: number
          cash_discount_basis_points?: number
          categories?: Database["public"]["Enums"]["service_category"][]
          contact_phone?: string | null
          cover_image_url?: string | null
          created_at?: string
          deletion_reminder_sent_at?: string | null
          deposit_percent?: number
          description?: string | null
          facebook_url?: string | null
          free_until?: string | null
          google_review_url?: string | null
          id?: string
          instagram_url?: string | null
          is_test?: boolean
          late_cancel_fee_percent?: number
          logo_url?: string | null
          name: string
          offline_notice_sent_at?: string | null
          offline_since?: string | null
          owner_id: string
          plan_notice_sent_at?: string | null
          prepay_mode?: string
          reschedule_allowed?: boolean
          reschedule_min_hours?: number
          slug: string
          social_links?: NonNullable<Json>
          tax_products?: boolean
          tax_rate_thousandths?: number
          tax_services?: boolean
          tiktok_url?: string | null
          timezone?: string
          updated_at?: string
          website_url?: string | null
          whatsapp?: string | null
          x_url?: string | null
          youtube_url?: string | null
        }
        Update: {
          address?: string | null
          cancel_free_hours?: number
          cash_discount_basis_points?: number
          categories?: Database["public"]["Enums"]["service_category"][]
          contact_phone?: string | null
          cover_image_url?: string | null
          created_at?: string
          deletion_reminder_sent_at?: string | null
          deposit_percent?: number
          description?: string | null
          facebook_url?: string | null
          free_until?: string | null
          google_review_url?: string | null
          id?: string
          instagram_url?: string | null
          is_test?: boolean
          late_cancel_fee_percent?: number
          logo_url?: string | null
          name?: string
          offline_notice_sent_at?: string | null
          offline_since?: string | null
          owner_id?: string
          plan_notice_sent_at?: string | null
          prepay_mode?: string
          reschedule_allowed?: boolean
          reschedule_min_hours?: number
          slug?: string
          social_links?: NonNullable<Json>
          tax_products?: boolean
          tax_rate_thousandths?: number
          tax_services?: boolean
          tiktok_url?: string | null
          timezone?: string
          updated_at?: string
          website_url?: string | null
          whatsapp?: string | null
          x_url?: string | null
          youtube_url?: string | null
        }
        Relationships: []
      }
      stripe_webhook_events: {
        Row: {
          attempts: number
          created_at: string
          environment: string
          event_type: string
          last_error: string | null
          processed_at: string | null
          status: string
          stripe_created_at: string
          stripe_event_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          environment: string
          event_type: string
          last_error?: string | null
          processed_at?: string | null
          status: string
          stripe_created_at: string
          stripe_event_id: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          environment?: string
          event_type?: string
          last_error?: string | null
          processed_at?: string | null
          status?: string
          stripe_created_at?: string
          stripe_event_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          cancel_at_period_end: boolean
          created_at: string
          current_period_end: string | null
          environment: string
          id: string
          last_stripe_event_at: string | null
          plan: string
          price_id: string | null
          shop_id: string
          status: string
          stripe_customer_id: string
          stripe_subscription_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          environment?: string
          id?: string
          last_stripe_event_at?: string | null
          plan?: string
          price_id?: string | null
          shop_id: string
          status?: string
          stripe_customer_id: string
          stripe_subscription_id?: string | null
          updated_at?: string
        }
        Update: {
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          environment?: string
          id?: string
          last_stripe_event_at?: string | null
          plan?: string
          price_id?: string | null
          shop_id?: string
          status?: string
          stripe_customer_id?: string
          stripe_subscription_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      survey_invites: {
        Row: {
          booking_id: string | null
          created_at: string
          customer_email: string
          customer_id: string | null
          customer_name: string | null
          delivery_terminal: boolean
          email_attempts: number
          email_error: string | null
          email_idempotency_key: string | null
          email_last_attempt_at: string | null
          email_next_attempt_at: string | null
          email_status: string
          emailed_at: string | null
          expires_at: string
          feedback_id: string | null
          id: string
          last_attempt_at: string | null
          next_attempt_at: string | null
          provider_id: string | null
          rating_hint: number | null
          responded_at: string | null
          sent_at: string
          shop_id: string
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          created_at?: string
          customer_email: string
          customer_id?: string | null
          customer_name?: string | null
          delivery_terminal?: boolean
          email_attempts?: number
          email_error?: string | null
          email_idempotency_key?: never
          email_last_attempt_at?: string | null
          email_next_attempt_at?: string | null
          email_status?: string
          emailed_at?: string | null
          expires_at?: string
          feedback_id?: string | null
          id?: string
          last_attempt_at?: string | null
          next_attempt_at?: string | null
          provider_id?: string | null
          rating_hint?: number | null
          responded_at?: string | null
          sent_at?: string
          shop_id: string
          token?: string
          updated_at?: string
        }
        Update: {
          booking_id?: string | null
          created_at?: string
          customer_email?: string
          customer_id?: string | null
          customer_name?: string | null
          delivery_terminal?: boolean
          email_attempts?: number
          email_error?: string | null
          email_idempotency_key?: never
          email_last_attempt_at?: string | null
          email_next_attempt_at?: string | null
          email_status?: string
          emailed_at?: string | null
          expires_at?: string
          feedback_id?: string | null
          id?: string
          last_attempt_at?: string | null
          next_attempt_at?: string | null
          provider_id?: string | null
          rating_hint?: number | null
          responded_at?: string | null
          sent_at?: string
          shop_id?: string
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "survey_invites_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_invites_feedback_id_fkey"
            columns: ["feedback_id"]
            isOneToOne: false
            referencedRelation: "customer_feedback"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_invites_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_invites_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      survey_invite_delivery_problems: {
        Row: {
          booking_id: string | null
          customer_email: string | null
          email_attempts: number | null
          email_error: string | null
          email_last_attempt_at: string | null
          email_next_attempt_at: string | null
          email_status: string | null
          expires_at: string | null
          id: string | null
          sent_at: string | null
          shop_id: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          customer_email?: string | null
          email_attempts?: number | null
          email_error?: string | null
          email_last_attempt_at?: string | null
          email_next_attempt_at?: string | null
          email_status?: string | null
          expires_at?: string | null
          id?: string | null
          sent_at?: string | null
          shop_id?: string | null
        }
        Update: {
          booking_id?: string | null
          customer_email?: string | null
          email_attempts?: number | null
          email_error?: string | null
          email_last_attempt_at?: string | null
          email_next_attempt_at?: string | null
          email_status?: string | null
          expires_at?: string | null
          id?: string | null
          sent_at?: string | null
          shop_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "survey_invites_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_invites_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      add_repeating_expenses: { Args: { p_shop_id: string }; Returns: number }
      anonymize_customer_records: { Args: { p_user_id: string }; Returns: Json }
      booking_has_open_sale: {
        Args: { p_booking_id: string }
        Returns: boolean
      }
      booking_occupies_slot: {
        Args: {
          p_hold_expires_at: string
          p_status: Database["public"]["Enums"]["booking_status"]
        }
        Returns: boolean
      }
      close_day: {
        Args: {
          p_counted_cash_cents: number
          p_note?: string
          p_shop_date: string
          p_shop_id: string
        }
        Returns: string
      }
      expire_stale_booking_holds: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_survey_invite_by_token: {
        Args: { _token: string }
        Returns: {
          customer_name: string
          provider_name: string
          rating_hint: number
          shop_name: string
          status: string
        }[]
      }
      give_back_items: {
        Args: { p_entry_id: string; p_item_ids: string[]; p_sale_id: string }
        Returns: undefined
      }
      invoke_feedback_job: { Args: { job_slug: string }; Returns: number }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      list_live_shops: {
        Args: Record<PropertyKey, never>
        Returns: {
          address: string | null
          cancel_free_hours: number
          cash_discount_basis_points: number
          categories: Database["public"]["Enums"]["service_category"][]
          contact_phone: string | null
          cover_image_url: string | null
          created_at: string
          deletion_reminder_sent_at: string | null
          deposit_percent: number
          description: string | null
          facebook_url: string | null
          free_until: string | null
          google_review_url: string | null
          id: string
          instagram_url: string | null
          is_test: boolean
          late_cancel_fee_percent: number
          logo_url: string | null
          name: string
          offline_notice_sent_at: string | null
          offline_since: string | null
          owner_id: string
          plan_notice_sent_at: string | null
          prepay_mode: string
          reschedule_allowed: boolean
          reschedule_min_hours: number
          slug: string
          social_links: NonNullable<Json>
          tax_products: boolean
          tax_rate_thousandths: number
          tax_services: boolean
          tiktok_url: string | null
          timezone: string
          updated_at: string
          website_url: string | null
          whatsapp: string | null
          x_url: string | null
          youtube_url: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "shops"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      lock_shop_today: { Args: { p_shop_id: string }; Returns: string }
      pending_survey_retries: {
        Args: Record<PropertyKey, never>
        Returns: {
          attempts: number
          customer_email: string
          customer_name: string
          invite_id: string
          provider_name: string
          service_name: string
          shop_address: string
          shop_name: string
          token: string
        }[]
      }
      pending_survey_targets: {
        Args: Record<PropertyKey, never>
        Returns: {
          booking_id: string
          customer_email: string
          customer_id: string
          customer_name: string
          ends_at: string
          google_review_url: string
          provider_id: string
          provider_name: string
          service_name: string
          shop_address: string
          shop_id: string
          shop_name: string
        }[]
      }
      provision_job_scheduler: {
        Args: { _app_url: string; _secret: string }
        Returns: string
      }
      record_sale: {
        Args: {
          p_booking_id?: string
          p_items: Json
          p_payments: Json
          p_request_id: string
          p_sale: Json
          p_shop_id: string
        }
        Returns: string
      }
      redeem_comp_code: {
        Args: { _code: string; _shop_id: string; _user_id: string }
        Returns: string
      }
      refund_sale: {
        Args: {
          p_item_ids: string[]
          p_method: string
          p_request_id: string
          p_sale_id: string
          p_shop_id: string
          p_tip_cents: number
        }
        Returns: string
      }
      require_sale_adds_up: { Args: { p_sale_id: string }; Returns: undefined }
      settle_phone_payment: {
        Args: {
          p_checkout_id: string
          p_id: string
          p_paid_cents: number
          p_payment_id: string
        }
        Returns: string
      }
      shop_has_active_analytics: {
        Args: { _env?: string; _shop_id: string }
        Returns: boolean
      }
      shop_is_live: { Args: { _shop_id: string }; Returns: boolean }
      shop_lifecycle_candidates: {
        Args: Record<PropertyKey, never>
        Returns: {
          deletion_reminder_sent_at: string
          is_live: boolean
          offline_notice_sent_at: string
          offline_since: string
          owner_id: string
          shop_id: string
          shop_name: string
        }[]
      }
      submit_survey_feedback: {
        Args: { _message: string; _rating: number; _token: string }
        Returns: {
          created_at: string
          feedback_id: string
          google_review_url: string
          prompt_google: boolean
          rating: number
        }[]
      }
      void_sale: {
        Args: { p_request_id: string; p_sale_id: string; p_shop_id: string }
        Returns: string
      }
    }
    Enums: {
      app_role: "customer" | "provider" | "owner" | "admin"
      booking_status:
        | "pending"
        | "confirmed"
        | "completed"
        | "cancelled"
        | "no_show"
      service_category:
        | "hair_barber"
        | "nails"
        | "waxing"
        | "makeup"
        | "massage"
        | "skincare_facials"
        | "brows_lashes"
        | "spa_wellness"
        | "esthetician"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["customer", "provider", "owner", "admin"],
      booking_status: [
        "pending",
        "confirmed",
        "completed",
        "cancelled",
        "no_show",
      ],
      service_category: [
        "hair_barber",
        "nails",
        "waxing",
        "makeup",
        "massage",
        "skincare_facials",
        "brows_lashes",
        "spa_wellness",
        "esthetician",
      ],
    },
  },
} as const
