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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      admin_login_grants: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          rp_id: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          rp_id: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          rp_id?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      admin_passkeys: {
        Row: {
          counter: number
          created_at: string
          credential_id: string
          device_name: string
          email: string
          id: string
          last_used_at: string | null
          public_key: string
          rp_id: string
          transports: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          counter?: number
          created_at?: string
          credential_id: string
          device_name?: string
          email: string
          id?: string
          last_used_at?: string | null
          public_key: string
          rp_id: string
          transports?: string[]
          user_id: string
        }
        Update: {
          counter?: number
          created_at?: string
          credential_id?: string
          device_name?: string
          email?: string
          id?: string
          last_used_at?: string | null
          public_key?: string
          rp_id?: string
          transports?: string[]
          user_id?: string
        }
        Relationships: []
      }
      admin_security_challenges: {
        Row: {
          action: string
          attempts: number
          code_hash: string
          created_at: string
          expires_at: string
          id: string
          last_sent_at: string
          resend_count: number
          resource_id: string | null
          rp_id: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          attempts?: number
          code_hash: string
          created_at?: string
          expires_at: string
          id?: string
          last_sent_at?: string
          resend_count?: number
          resource_id?: string | null
          rp_id: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          action?: string
          attempts?: number
          code_hash?: string
          created_at?: string
          expires_at?: string
          id?: string
          last_sent_at?: string
          resend_count?: number
          resource_id?: string | null
          rp_id?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      admin_security_events: {
        Row: {
          created_at: string
          detail: NonNullable<Json>
          event_type: string
          id: string
          rp_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: NonNullable<Json>
          event_type: string
          id?: string
          rp_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          detail?: NonNullable<Json>
          event_type?: string
          id?: string
          rp_id?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_security_grants: {
        Row: {
          action: string
          created_at: string
          expires_at: string
          id: string
          resource_id: string | null
          rp_id: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          expires_at: string
          id?: string
          resource_id?: string | null
          rp_id: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          expires_at?: string
          id?: string
          resource_id?: string | null
          rp_id?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      admin_webauthn_challenges: {
        Row: {
          challenge: string
          created_at: string
          email: string
          expires_at: string
          id: string
          kind: string
          rp_id: string
          security_grant_id: string | null
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          challenge: string
          created_at?: string
          email: string
          expires_at: string
          id?: string
          kind: string
          rp_id: string
          security_grant_id?: string | null
          used_at?: string | null
          user_id: string
        }
        Update: {
          challenge?: string
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          kind?: string
          rp_id?: string
          security_grant_id?: string | null
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_webauthn_challenges_security_grant_id_fkey"
            columns: ["security_grant_id"]
            isOneToOne: false
            referencedRelation: "admin_security_grants"
            referencedColumns: ["id"]
          },
        ]
      }
      directory_hosts: {
        Row: {
          hostname: string
          redirect_to_host: string | null
          role: Database["public"]["Enums"]["domain_role"]
        }
        ComputedFields: never
        Insert: {
          hostname: string
          redirect_to_host?: string | null
          role: Database["public"]["Enums"]["domain_role"]
        }
        Update: {
          hostname?: string
          redirect_to_host?: string | null
          role?: Database["public"]["Enums"]["domain_role"]
        }
        Relationships: []
      }
      email_actions: {
        Row: {
          account_type: Database["public"]["Enums"]["account_type"] | null
          created_at: string
          email: string
          expires_at: string
          id: string
          is_licensed_agent: boolean
          kind: string
          market_id: string
          token_hash: string | null
          used_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_type?: Database["public"]["Enums"]["account_type"] | null
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          is_licensed_agent?: boolean
          kind: string
          market_id: string
          token_hash?: string | null
          used_at?: string | null
          user_id?: string | null
        }
        Update: {
          account_type?: Database["public"]["Enums"]["account_type"] | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          is_licensed_agent?: boolean
          kind?: string
          market_id?: string
          token_hash?: string | null
          used_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_actions_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_arrangements: {
        Row: {
          arrangement_type: string
          available_from: string | null
          billing_period: Database["public"]["Enums"]["billing_period"]
          created_at: string
          id: string
          is_active: boolean
          lease_structure: string | null
          listing_id: string
          market_id: string
          max_term_months: number | null
          min_term_months: number | null
          price_amount: number
          price_basis: Database["public"]["Enums"]["price_basis"]
          security_deposit: number | null
          sort_order: number
          terms: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          arrangement_type: string
          available_from?: string | null
          billing_period: Database["public"]["Enums"]["billing_period"]
          created_at?: string
          id?: string
          is_active?: boolean
          lease_structure?: string | null
          listing_id: string
          market_id: string
          max_term_months?: number | null
          min_term_months?: number | null
          price_amount: number
          price_basis?: Database["public"]["Enums"]["price_basis"]
          security_deposit?: number | null
          sort_order?: number
          terms?: NonNullable<Json>
        }
        Update: {
          arrangement_type?: string
          available_from?: string | null
          billing_period?: Database["public"]["Enums"]["billing_period"]
          created_at?: string
          id?: string
          is_active?: boolean
          lease_structure?: string | null
          listing_id?: string
          market_id?: string
          max_term_months?: number | null
          min_term_months?: number | null
          price_amount?: number
          price_basis?: Database["public"]["Enums"]["price_basis"]
          security_deposit?: number | null
          sort_order?: number
          terms?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "listing_arrangements_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_arrangements_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_inquiries: {
        Row: {
          created_at: string
          id: string
          listing_id: string
          market_id: string
          message: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          listing_id: string
          market_id?: string
          message: string
          owner_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          listing_id?: string
          market_id?: string
          message?: string
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_inquiries_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_inquiries_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_media: {
        Row: {
          caption: string | null
          created_at: string
          id: string
          is_cover: boolean
          listing_id: string
          market_id: string
          sort_order: number
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          id?: string
          is_cover?: boolean
          listing_id: string
          market_id: string
          sort_order?: number
          storage_path: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          id?: string
          is_cover?: boolean
          listing_id?: string
          market_id?: string
          sort_order?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_media_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_media_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
        ]
      }
      listings: {
        Row: {
          attributes: NonNullable<Json>
          bathrooms: number | null
          bedrooms: number | null
          category: Database["public"]["Enums"]["listing_category"]
          city: string
          created_at: string
          description: string | null
          expires_at: string | null
          id: string
          is_claimed: boolean | null
          is_featured: boolean
          is_mixed_use: boolean
          is_test_inventory: boolean
          location: unknown
          market_id: string
          node_type: Database["public"]["Enums"]["listing_node_type"]
          owner_id: string | null
          parent_id: string | null
          postal_code: string
          property_type: string | null
          published_at: string | null
          slug: string
          square_feet: number | null
          state: string
          status: Database["public"]["Enums"]["listing_status"]
          street_address: string
          title: string | null
          unit: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attributes?: NonNullable<Json>
          bathrooms?: number | null
          bedrooms?: number | null
          category: Database["public"]["Enums"]["listing_category"]
          city: string
          created_at?: string
          description?: string | null
          expires_at?: string | null
          id?: string
          is_claimed?: never
          is_featured?: boolean
          is_mixed_use?: boolean
          is_test_inventory?: boolean
          location: unknown
          market_id?: string
          node_type?: Database["public"]["Enums"]["listing_node_type"]
          owner_id?: string | null
          parent_id?: string | null
          postal_code: string
          property_type?: string | null
          published_at?: string | null
          slug: string
          square_feet?: number | null
          state: string
          status?: Database["public"]["Enums"]["listing_status"]
          street_address: string
          title?: string | null
          unit?: string | null
          updated_at?: string
        }
        Update: {
          attributes?: NonNullable<Json>
          bathrooms?: number | null
          bedrooms?: number | null
          category?: Database["public"]["Enums"]["listing_category"]
          city?: string
          created_at?: string
          description?: string | null
          expires_at?: string | null
          id?: string
          is_claimed?: never
          is_featured?: boolean
          is_mixed_use?: boolean
          is_test_inventory?: boolean
          location?: unknown
          market_id?: string
          node_type?: Database["public"]["Enums"]["listing_node_type"]
          owner_id?: string | null
          parent_id?: string | null
          postal_code?: string
          property_type?: string | null
          published_at?: string | null
          slug?: string
          square_feet?: number | null
          state?: string
          status?: Database["public"]["Enums"]["listing_status"]
          street_address?: string
          title?: string | null
          unit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "listings_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listings_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      mailerlite_webhook_events: {
        Row: {
          error: string | null
          event_key: string
          event_type: string
          payload: Json | null
          processed_at: string | null
          received_at: string
        }
        ComputedFields: never
        Insert: {
          error?: string | null
          event_key: string
          event_type: string
          payload?: Json | null
          processed_at?: string | null
          received_at?: string
        }
        Update: {
          error?: string | null
          event_key?: string
          event_type?: string
          payload?: Json | null
          processed_at?: string | null
          received_at?: string
        }
        Relationships: []
      }
      market_domains: {
        Row: {
          created_at: string
          hostname: string
          last_checked_at: string | null
          market_id: string
          redirect_to_host: string | null
          role: Database["public"]["Enums"]["domain_role"]
          verification_error: string | null
          verification_status: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hostname: string
          last_checked_at?: string | null
          market_id: string
          redirect_to_host?: string | null
          role?: Database["public"]["Enums"]["domain_role"]
          verification_error?: string | null
          verification_status?: string
          verified_at?: string | null
        }
        Update: {
          created_at?: string
          hostname?: string
          last_checked_at?: string | null
          market_id?: string
          redirect_to_host?: string | null
          role?: Database["public"]["Enums"]["domain_role"]
          verification_error?: string | null
          verification_status?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "market_domains_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
        ]
      }
      market_local_areas: {
        Row: {
          boundary: unknown
          created_at: string
          id: string
          market_id: string
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          boundary?: unknown
          created_at?: string
          id?: string
          market_id: string
          name: string
          slug: string
        }
        Update: {
          boundary?: unknown
          created_at?: string
          id?: string
          market_id?: string
          name?: string
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "market_local_areas_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
        ]
      }
      market_locations: {
        Row: {
          boundary: unknown
          created_at: string
          id: string
          include_in_boundary: boolean
          is_primary: boolean
          kind: string
          location: unknown
          market_id: string
          name: string
          parent_id: string | null
          place_id: string | null
          slug: string
          sort_order: number
          source: string
        }
        ComputedFields: never
        Insert: {
          boundary?: unknown
          created_at?: string
          id?: string
          include_in_boundary?: boolean
          is_primary?: boolean
          kind?: string
          location?: unknown
          market_id: string
          name: string
          parent_id?: string | null
          place_id?: string | null
          slug: string
          sort_order?: number
          source?: string
        }
        Update: {
          boundary?: unknown
          created_at?: string
          id?: string
          include_in_boundary?: boolean
          is_primary?: boolean
          kind?: string
          location?: unknown
          market_id?: string
          name?: string
          parent_id?: string | null
          place_id?: string | null
          slug?: string
          sort_order?: number
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "market_locations_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_locations_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "market_locations"
            referencedColumns: ["id"]
          },
        ]
      }
      market_memberships: {
        Row: {
          account_type: Database["public"]["Enums"]["account_type"]
          is_licensed_agent: boolean
          joined_at: string
          market_id: string
          revoked_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_type?: Database["public"]["Enums"]["account_type"]
          is_licensed_agent?: boolean
          joined_at?: string
          market_id: string
          revoked_at?: string | null
          user_id: string
        }
        Update: {
          account_type?: Database["public"]["Enums"]["account_type"]
          is_licensed_agent?: boolean
          joined_at?: string
          market_id?: string
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "market_memberships_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
        ]
      }
      market_referrals: {
        Row: {
          created_at: string
          market_id: string
          related_market_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          market_id: string
          related_market_id: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          market_id?: string
          related_market_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "market_referrals_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_referrals_related_market_id_fkey"
            columns: ["related_market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_consent_events: {
        Row: {
          action: string
          group_id: string
          id: string
          market_id: string | null
          occurred_at: string
          source: string
          subscriber_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          group_id: string
          id?: string
          market_id?: string | null
          occurred_at?: string
          source: string
          subscriber_id: string
        }
        Update: {
          action?: string
          group_id?: string
          id?: string
          market_id?: string | null
          occurred_at?: string
          source?: string
          subscriber_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_consent_events_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketing_consent_events_subscriber_id_fkey"
            columns: ["subscriber_id"]
            isOneToOne: false
            referencedRelation: "marketing_subscribers"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_subscribers: {
        Row: {
          created_at: string
          email: string
          id: string
          last_synced_at: string | null
          normalized_email: string
          provider_observed_at: string | null
          provider_status: string
          provider_subscriber_id: string | null
          provider_updated_at: string | null
          sync_error: string | null
          sync_status: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          last_synced_at?: string | null
          normalized_email: string
          provider_observed_at?: string | null
          provider_status?: string
          provider_subscriber_id?: string | null
          provider_updated_at?: string | null
          sync_error?: string | null
          sync_status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          last_synced_at?: string | null
          normalized_email?: string
          provider_observed_at?: string | null
          provider_status?: string
          provider_subscriber_id?: string | null
          provider_updated_at?: string | null
          sync_error?: string | null
          sync_status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      marketing_subscriptions: {
        Row: {
          confirmed_at: string | null
          consented_at: string | null
          created_at: string
          group_id: string
          id: string
          last_synced_at: string | null
          market_id: string | null
          source: string
          status: string
          subscriber_id: string
          sync_error: string | null
          sync_status: string
          unsubscribed_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          confirmed_at?: string | null
          consented_at?: string | null
          created_at?: string
          group_id: string
          id?: string
          last_synced_at?: string | null
          market_id?: string | null
          source: string
          status?: string
          subscriber_id: string
          sync_error?: string | null
          sync_status?: string
          unsubscribed_at?: string | null
          updated_at?: string
        }
        Update: {
          confirmed_at?: string | null
          consented_at?: string | null
          created_at?: string
          group_id?: string
          id?: string
          last_synced_at?: string | null
          market_id?: string | null
          source?: string
          status?: string
          subscriber_id?: string
          sync_error?: string | null
          sync_status?: string
          unsubscribed_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_subscriptions_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketing_subscriptions_subscriber_id_fkey"
            columns: ["subscriber_id"]
            isOneToOne: false
            referencedRelation: "marketing_subscribers"
            referencedColumns: ["id"]
          },
        ]
      }
      markets: {
        Row: {
          boundary: unknown
          brand_color: string
          coming_soon_enabled: boolean
          created_at: string
          discovery_radius_miles: number
          display_name: string
          email_from: string | null
          email_from_address: string | null
          email_from_name: string | null
          id: string
          is_active: boolean
          kind: Database["public"]["Enums"]["market_kind"]
          mailerlite_group_id: string | null
          maintenance_enabled: boolean
          maintenance_estimated_restore: string | null
          maintenance_message: string | null
          primary_location: unknown
          primary_location_boundary: unknown
          primary_location_kind: string | null
          primary_location_name: string | null
          primary_location_place_id: string | null
          seo_description: string | null
          seo_title: string | null
          service_area: unknown
          slug: string
          status: Database["public"]["Enums"]["market_status"]
        }
        ComputedFields: never
        Insert: {
          boundary?: unknown
          brand_color?: string
          coming_soon_enabled?: boolean
          created_at?: string
          discovery_radius_miles?: number
          display_name: string
          email_from?: string | null
          email_from_address?: string | null
          email_from_name?: string | null
          id?: string
          is_active?: boolean
          kind?: Database["public"]["Enums"]["market_kind"]
          mailerlite_group_id?: string | null
          maintenance_enabled?: boolean
          maintenance_estimated_restore?: string | null
          maintenance_message?: string | null
          primary_location?: unknown
          primary_location_boundary?: unknown
          primary_location_kind?: string | null
          primary_location_name?: string | null
          primary_location_place_id?: string | null
          seo_description?: string | null
          seo_title?: string | null
          service_area?: unknown
          slug: string
          status?: Database["public"]["Enums"]["market_status"]
        }
        Update: {
          boundary?: unknown
          brand_color?: string
          coming_soon_enabled?: boolean
          created_at?: string
          discovery_radius_miles?: number
          display_name?: string
          email_from?: string | null
          email_from_address?: string | null
          email_from_name?: string | null
          id?: string
          is_active?: boolean
          kind?: Database["public"]["Enums"]["market_kind"]
          mailerlite_group_id?: string | null
          maintenance_enabled?: boolean
          maintenance_estimated_restore?: string | null
          maintenance_message?: string | null
          primary_location?: unknown
          primary_location_boundary?: unknown
          primary_location_kind?: string | null
          primary_location_name?: string | null
          primary_location_place_id?: string | null
          seo_description?: string | null
          seo_title?: string | null
          service_area?: unknown
          slug?: string
          status?: Database["public"]["Enums"]["market_status"]
        }
        Relationships: []
      }
      network_settings: {
        Row: {
          coming_soon_description: string
          coming_soon_headline: string
          coming_soon_image_url: string | null
          created_at: string
          id: boolean
          mailerlite_webhook_id: string | null
          mailerlite_webhook_secret: string | null
          mailerlite_webhook_url: string | null
          maintenance_estimated_restore: string | null
          maintenance_message: string | null
          network_maintenance_enabled: boolean
          statewide_mailerlite_group_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          coming_soon_description?: string
          coming_soon_headline?: string
          coming_soon_image_url?: string | null
          created_at?: string
          id?: boolean
          mailerlite_webhook_id?: string | null
          mailerlite_webhook_secret?: string | null
          mailerlite_webhook_url?: string | null
          maintenance_estimated_restore?: string | null
          maintenance_message?: string | null
          network_maintenance_enabled?: boolean
          statewide_mailerlite_group_id?: string | null
          updated_at?: string
        }
        Update: {
          coming_soon_description?: string
          coming_soon_headline?: string
          coming_soon_image_url?: string | null
          created_at?: string
          id?: boolean
          mailerlite_webhook_id?: string | null
          mailerlite_webhook_secret?: string | null
          mailerlite_webhook_url?: string | null
          maintenance_estimated_restore?: string | null
          maintenance_message?: string | null
          network_maintenance_enabled?: boolean
          statewide_mailerlite_group_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          id: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          id?: string
        }
        Relationships: []
      }
      session_markets: {
        Row: {
          client_instance_id: string | null
          created_at: string
          last_active_at: string
          market_id: string
          revoked_at: string | null
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_instance_id?: string | null
          created_at?: string
          last_active_at?: string
          market_id: string
          revoked_at?: string | null
          session_id: string
          user_id: string
        }
        Update: {
          client_instance_id?: string | null
          created_at?: string
          last_active_at?: string
          market_id?: string
          revoked_at?: string | null
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_markets_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
        ]
      }
      session_refresh_flights: {
        Row: {
          created_at: string
          rt_hash: string
          session_id: string | null
          state: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          rt_hash: string
          session_id?: string | null
          state?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          rt_hash?: string
          session_id?: string | null
          state?: string
          user_id?: string | null
        }
        Relationships: []
      }
      test_points: {
        Row: {
          created_at: string
          id: string
          label: string
          location: unknown
          market_id: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label: string
          location: unknown
          market_id?: string
          owner_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          location?: unknown
          market_id?: string
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "test_points_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
        ]
      }
      test_records: {
        Row: {
          body: string
          created_at: string
          id: string
          market_id: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          market_id?: string
          owner_id?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          market_id?: string
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "test_records_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_generate_market_boundary: {
        Args: { _market: string }
        Returns: number
      }
      admin_market_geography: { Args: { _market: string }; Returns: Json }
      admin_save_listing: {
        Args: {
          _actor: string
          _arrangements: Json
          _expected_updated_at: string
          _listing: string
          _listing_data: Json
          _market: string
          _media: Json
        }
        Returns: string
      }
      admin_set_location_outline: {
        Args: {
          _boundary: Json
          _id: string
          _market: string
          _place_id: string
        }
        Returns: undefined
      }
      admin_set_market_boundary: {
        Args: { _geojson: Json; _market: string }
        Returns: undefined
      }
      admin_set_primary_location: {
        Args: {
          _lat: number
          _lng: number
          _market: string
          _name: string
          _place_id: string
          _radius: number
        }
        Returns: undefined
      }
      admin_set_primary_place: {
        Args: {
          _boundary: Json
          _kind: string
          _lat: number
          _lng: number
          _market: string
          _name: string
          _place_id: string
          _radius: number
          _slug: string
        }
        Returns: undefined
      }
      admin_upsert_market_location: {
        Args: {
          _boundary: Json
          _kind: string
          _lat: number
          _lng: number
          _market: string
          _name: string
          _parent: string
          _place_id: string
          _slug: string
          _source: string
        }
        Returns: string
      }
      apply_mailerlite_subscriber_state: {
        Args: {
          _added: string[]
          _confirmed_at: string
          _create: boolean
          _email: string
          _group_ids: string[]
          _observed_at: string
          _provider_id: string
          _provider_updated_at: string
          _removed: string[]
          _status: string
          _unsubscribed_at: string
        }
        Returns: string
      }
      can_access_market_row: {
        Args: { _market: string; _owner: string }
        Returns: boolean
      }
      current_market_id: { Args: Record<PropertyKey, never>; Returns: string }
      geo_multipolygon: { Args: { _g: Json }; Returns: unknown }
      has_active_membership: {
        Args: { _market: string; _user: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      listing_address_slug: {
        Args: {
          _city: string
          _state: string
          _street: string
          _unit: string
          _zip: string
        }
        Returns: string
      }
      listing_detail_visible: {
        Args: { _s: Database["public"]["Enums"]["listing_status"] }
        Returns: boolean
      }
      listing_is_searchable: {
        Args: { _s: Database["public"]["Enums"]["listing_status"] }
        Returns: boolean
      }
      owns_listing: { Args: { _listing: string }; Returns: boolean }
      test_points_within: {
        Args: { _lat: number; _lng: number; _meters: number }
        Returns: {
          id: string
          label: string
          market_id: string
        }[]
      }
    }
    Enums: {
      account_type: "renter" | "landlord" | "brokerage"
      app_role: "master_admin" | "uat_tester"
      billing_period: "night" | "week" | "month" | "year"
      domain_role: "primary" | "redirect" | "reserved"
      listing_category: "residential" | "commercial"
      listing_node_type: "standalone" | "complex" | "building" | "space"
      listing_status:
        | "draft"
        | "active"
        | "pending"
        | "leased"
        | "expired"
        | "inactive"
        | "archived"
      market_kind: "regional" | "management"
      market_status: "draft" | "prelaunch" | "live" | "suspended" | "archived"
      price_basis: "total" | "per_sq_ft"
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
      account_type: ["renter", "landlord", "brokerage"],
      app_role: ["master_admin", "uat_tester"],
      billing_period: ["night", "week", "month", "year"],
      domain_role: ["primary", "redirect", "reserved"],
      listing_category: ["residential", "commercial"],
      listing_node_type: ["standalone", "complex", "building", "space"],
      listing_status: [
        "draft",
        "active",
        "pending",
        "leased",
        "expired",
        "inactive",
        "archived",
      ],
      market_kind: ["regional", "management"],
      market_status: ["draft", "prelaunch", "live", "suspended", "archived"],
      price_basis: ["total", "per_sq_ft"],
    },
  },
} as const
