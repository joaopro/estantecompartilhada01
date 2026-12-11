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
      books: {
        Row: {
          authors: string
          category: string | null
          cover_url: string | null
          created_at: string
          id: string
          is_lent: boolean
          isbn: string
          lendable: boolean
          owner_id: string
          published_year: string
          publisher: string
          reading_duration: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          authors?: string
          category?: string | null
          cover_url?: string | null
          created_at?: string
          id?: string
          is_lent?: boolean
          isbn?: string
          lendable?: boolean
          owner_id: string
          published_year?: string
          publisher?: string
          reading_duration?: string | null
          title: string
        }
        Update: {
          authors?: string
          category?: string | null
          cover_url?: string | null
          created_at?: string
          id?: string
          is_lent?: boolean
          isbn?: string
          lendable?: boolean
          owner_id?: string
          published_year?: string
          publisher?: string
          reading_duration?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "books_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      book_reviews: {
        Row: {
          id: string
          book_id: string
          group_id: string
          reviewer_id: string
          rating: number
          title: string
          body: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          book_id: string
          group_id: string
          reviewer_id: string
          rating: number
          title: string
          body: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          book_id?: string
          group_id?: string
          reviewer_id?: string
          rating?: number
          title?: string
          body?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "book_reviews_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_reviews_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_reviews_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          }
        ]
      }
      group_members: {
        Row: {
          group_id: string
          joined_at: string
          user_id: string
          role: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          joined_at?: string
          user_id: string
          role?: string
        }
        Update: {
          group_id?: string
          joined_at?: string
          user_id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          created_at: string
          created_by: string
          description: string
          id: string
          invite_code: string
          name: string
          avatar_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description?: string
          id?: string
          invite_code?: string
          name: string
          avatar_url?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string
          id?: string
          invite_code?: string
          name?: string
          avatar_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "groups_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      loans: {
        Row: {
          agreed_to_care: boolean
          book_id: string
          borrower_id: string
          days: number
          decided_at: string | null
          due_date: string | null
          id: string
          owner_id: string
          purpose: string
          requested_at: string
          returned_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          agreed_to_care: boolean
          book_id: string
          borrower_id: string
          days: number
          decided_at?: string | null
          due_date?: string | null
          id?: string
          owner_id: string
          purpose: string
          requested_at?: string
          returned_at?: string | null
          status?: string
        }
        Update: {
          agreed_to_care?: boolean
          book_id?: string
          borrower_id?: string
          days?: number
          decided_at?: string | null
          due_date?: string | null
          id?: string
          owner_id?: string
          purpose?: string
          requested_at?: string
          returned_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "loans_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loans_borrower_id_fkey"
            columns: ["borrower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loans_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          whatsapp: string | null
          id: string
          avatar_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string
          whatsapp?: string | null
          id: string
          avatar_url?: string | null
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
          avatar_url?: string | null
        }
        Relationships: []
      }
      notifications: {
        Row: { id: string; user_id: string; actor_id: string | null; type: string; loan_id: string | null; message: string; read_at: string | null; created_at: string }
        Insert: { id?: string; user_id: string; actor_id?: string | null; type: string; loan_id?: string | null; message: string; read_at?: string | null; created_at?: string }
        Update: { id?: string; user_id?: string; actor_id?: string | null; type?: string; loan_id?: string | null; message?: string; read_at?: string | null; created_at?: string }
        Relationships: []
      }
      loan_extension_requests: {
        Row: { id: string; loan_id: string; borrower_id: string; owner_id: string; requested_days: number; message: string; status: string; created_at: string; decided_at: string | null }
        Insert: { id?: string; loan_id: string; borrower_id: string; owner_id: string; requested_days: number; message?: string; status?: string; created_at?: string; decided_at?: string | null }
        Update: { id?: string; loan_id?: string; borrower_id?: string; owner_id?: string; requested_days?: number; message?: string; status?: string; created_at?: string; decided_at?: string | null }
        Relationships: []
      }
      platform_admins: {
        Row: { user_id: string; created_at: string }
        Insert: { user_id: string; created_at?: string }
        Update: { user_id?: string; created_at?: string }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      is_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      platform_admin_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      platform_admin_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      platform_admin_action: { Args: { p_action: string; p_id: string; p_payload?: Json }; Returns: Json }
      request_loan_extension: { Args: { p_loan_id: string; p_days: number; p_message?: string }; Returns: string }
      decide_loan_extension: { Args: { p_request_id: string; p_approve: boolean }; Returns: undefined }
      generate_loan_due_reminders: { Args: Record<PropertyKey, never>; Returns: number }
      can_manage_group: { Args: { p_group_id: string }; Returns: boolean }
      set_group_avatar: { Args: { p_group_id: string; p_avatar_url: string }; Returns: undefined }
      set_group_description: { Args: { p_group_id: string; p_description: string | null }; Returns: undefined }
      set_group_member_role: { Args: { p_group_id: string; p_user_id: string; p_role: string }; Returns: undefined }
      remove_group_member: { Args: { p_group_id: string; p_user_id: string }; Returns: undefined }
      create_group: {
        Args: { p_description?: string; p_name: string }
        Returns: string
      }
      join_group: { Args: { p_code: string }; Returns: string }
      user_group_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      visible_user_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
