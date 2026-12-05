export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      debtors: {
        Row: {
          created_at: string;
          email: string | null;
          id: string;
          name: string;
          notes: string | null;
          org_id: string;
          tax_id: string | null;
          updated_at: string;
          whatsapp_phone: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email?: string | null;
          id?: string;
          name: string;
          notes?: string | null;
          org_id: string;
          tax_id?: string | null;
          updated_at?: string;
          whatsapp_phone: string;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          id?: string;
          name?: string;
          notes?: string | null;
          org_id?: string;
          tax_id?: string | null;
          updated_at?: string;
          whatsapp_phone?: string;
        };
        Relationships: [
          {
            foreignKeyName: "debtors_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      dunning_rules: {
        Row: {
          active: boolean;
          channel: string;
          created_at: string;
          days_offset: number;
          id: string;
          name: string;
          notify_manager: boolean;
          org_id: string;
          template: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          channel: string;
          created_at?: string;
          days_offset: number;
          id?: string;
          name: string;
          notify_manager?: boolean;
          org_id: string;
          template: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          channel?: string;
          created_at?: string;
          days_offset?: number;
          id?: string;
          name?: string;
          notify_manager?: boolean;
          org_id?: string;
          template?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "dunning_rules_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      exchange_rates: {
        Row: {
          created_at: string;
          id: string;
          org_id: string | null;
          rate_bs: number;
          rate_date: string;
          source: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          org_id?: string | null;
          rate_bs: number;
          rate_date: string;
          source: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          org_id?: string | null;
          rate_bs?: number;
          rate_date?: string;
          source?: string;
        };
        Relationships: [
          {
            foreignKeyName: "exchange_rates_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      invoice_events: {
        Row: {
          actor_email: string | null;
          actor_id: string | null;
          created_at: string;
          data: NonNullable<Json>;
          id: string;
          invoice_id: string;
          kind: string;
          org_id: string;
        };
        ComputedFields: never;
        Insert: {
          actor_email?: string | null;
          actor_id?: string | null;
          created_at?: string;
          data?: NonNullable<Json>;
          id?: string;
          invoice_id: string;
          kind: string;
          org_id: string;
        };
        Update: {
          actor_email?: string | null;
          actor_id?: string | null;
          created_at?: string;
          data?: NonNullable<Json>;
          id?: string;
          invoice_id?: string;
          kind?: string;
          org_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "invoice_events_invoice_id_org_id_fkey";
            columns: ["invoice_id", "org_id"];
            isOneToOne: false;
            referencedRelation: "invoices";
            referencedColumns: ["id", "org_id"];
          },
          {
            foreignKeyName: "invoice_events_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      invoices: {
        Row: {
          amount_paid_usd: number;
          amount_usd: number;
          created_at: string;
          debtor_id: string;
          due_date: string;
          exchange_rate_bs: number | null;
          id: string;
          invoice_number: string;
          last_reminder_at: string | null;
          org_id: string;
          public_token: string;
          reminders_sent_count: number;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount_paid_usd?: number;
          amount_usd: number;
          created_at?: string;
          debtor_id: string;
          due_date: string;
          exchange_rate_bs?: number | null;
          id?: string;
          invoice_number: string;
          last_reminder_at?: string | null;
          org_id: string;
          public_token?: string;
          reminders_sent_count?: number;
          status?: string;
          updated_at?: string;
        };
        Update: {
          amount_paid_usd?: number;
          amount_usd?: number;
          created_at?: string;
          debtor_id?: string;
          due_date?: string;
          exchange_rate_bs?: number | null;
          id?: string;
          invoice_number?: string;
          last_reminder_at?: string | null;
          org_id?: string;
          public_token?: string;
          reminders_sent_count?: number;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "invoices_debtor_id_org_id_fkey";
            columns: ["debtor_id", "org_id"];
            isOneToOne: false;
            referencedRelation: "debtors";
            referencedColumns: ["id", "org_id"];
          },
          {
            foreignKeyName: "invoices_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      message_logs: {
        Row: {
          attempts: number;
          body: string;
          channel: string;
          created_at: string;
          error: string | null;
          id: string;
          invoice_id: string;
          is_manager_alert: boolean;
          next_attempt_at: string;
          org_id: string;
          provider: string;
          provider_message_id: string | null;
          recipient: string;
          rule_id: string | null;
          sent_at: string | null;
          status: string;
          subject: string | null;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          body: string;
          channel: string;
          created_at?: string;
          error?: string | null;
          id?: string;
          invoice_id: string;
          is_manager_alert?: boolean;
          next_attempt_at?: string;
          org_id: string;
          provider: string;
          provider_message_id?: string | null;
          recipient: string;
          rule_id?: string | null;
          sent_at?: string | null;
          status?: string;
          subject?: string | null;
        };
        Update: {
          attempts?: number;
          body?: string;
          channel?: string;
          created_at?: string;
          error?: string | null;
          id?: string;
          invoice_id?: string;
          is_manager_alert?: boolean;
          next_attempt_at?: string;
          org_id?: string;
          provider?: string;
          provider_message_id?: string | null;
          recipient?: string;
          rule_id?: string | null;
          sent_at?: string | null;
          status?: string;
          subject?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "message_logs_invoice_id_org_id_fkey";
            columns: ["invoice_id", "org_id"];
            isOneToOne: false;
            referencedRelation: "invoices";
            referencedColumns: ["id", "org_id"];
          },
          {
            foreignKeyName: "message_logs_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "message_logs_rule_id_org_id_fkey";
            columns: ["rule_id", "org_id"];
            isOneToOne: false;
            referencedRelation: "dunning_rules";
            referencedColumns: ["id", "org_id"];
          },
        ];
      };
      organization_members: {
        Row: {
          created_at: string;
          org_id: string;
          role: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          org_id: string;
          role?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          org_id?: string;
          role?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organization_members_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organizations: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          manager_email: string | null;
          manager_phone: string | null;
          name: string;
          payment_methods_info: NonNullable<Json>;
          updated_at: string;
          webhook_secret: string | null;
          webhook_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          manager_email?: string | null;
          manager_phone?: string | null;
          name: string;
          payment_methods_info?: NonNullable<Json>;
          updated_at?: string;
          webhook_secret?: string | null;
          webhook_url?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          manager_email?: string | null;
          manager_phone?: string | null;
          name?: string;
          payment_methods_info?: NonNullable<Json>;
          updated_at?: string;
          webhook_secret?: string | null;
          webhook_url?: string | null;
        };
        Relationships: [];
      };
      payment_reports: {
        Row: {
          amount_approved_usd: number | null;
          amount_original: number | null;
          amount_reported: number;
          created_at: string;
          currency: string;
          id: string;
          invoice_id: string;
          method: string;
          org_id: string;
          rate_bs: number | null;
          receipt_image_path: string | null;
          reference_number: string;
          review_note: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          amount_approved_usd?: number | null;
          amount_original?: number | null;
          amount_reported: number;
          created_at?: string;
          currency?: string;
          id?: string;
          invoice_id: string;
          method: string;
          org_id: string;
          rate_bs?: number | null;
          receipt_image_path?: string | null;
          reference_number: string;
          review_note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
        };
        Update: {
          amount_approved_usd?: number | null;
          amount_original?: number | null;
          amount_reported?: number;
          created_at?: string;
          currency?: string;
          id?: string;
          invoice_id?: string;
          method?: string;
          org_id?: string;
          rate_bs?: number | null;
          receipt_image_path?: string | null;
          reference_number?: string;
          review_note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payment_reports_invoice_id_org_id_fkey";
            columns: ["invoice_id", "org_id"];
            isOneToOne: false;
            referencedRelation: "invoices";
            referencedColumns: ["id", "org_id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      caracas_today: { Args: Record<PropertyKey, never>; Returns: string };
      claim_queued_messages: {
        Args: { p_limit?: number };
        Returns: {
          attempts: number;
          body: string;
          channel: string;
          created_at: string;
          error: string | null;
          id: string;
          invoice_id: string;
          is_manager_alert: boolean;
          next_attempt_at: string;
          org_id: string;
          provider: string;
          provider_message_id: string | null;
          recipient: string;
          rule_id: string | null;
          sent_at: string | null;
          status: string;
          subject: string | null;
        }[];
        SetofOptions: {
          from: "*";
          to: "message_logs";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      dashboard_aging: {
        Args: { p_from?: string; p_org: string; p_to?: string };
        Returns: {
          amount_usd: number;
          bucket: string;
          invoice_count: number;
          sort_order: number;
        }[];
      };
      dashboard_projection: {
        Args: { p_org: string; p_weeks?: number };
        Returns: {
          amount_usd: number;
          invoice_count: number;
          week_end: string;
          week_index: number;
          week_start: string;
        }[];
      };
      dashboard_recovery: {
        Args: { p_from?: string; p_org: string; p_to?: string };
        Returns: {
          collected_usd: number;
          due_usd: number;
          month: string;
          rate_pct: number;
        }[];
      };
      dashboard_summary: {
        Args: { p_from?: string; p_org: string; p_to?: string };
        Returns: {
          in_review_count: number;
          open_count: number;
          overdue_count: number;
          overdue_over30_count: number;
          overdue_over30_usd: number;
          overdue_usd: number;
          total_open_usd: number;
        }[];
      };
      enqueue_messages: { Args: { p_org: string; p_rows: Json }; Returns: number };
      ensure_webhook_secret: { Args: { p_org: string; p_regenerate?: boolean }; Returns: string };
      get_webhook_secret: { Args: { p_org: string }; Returns: string };
      has_org_role: { Args: { p_org: string; p_roles: string[] }; Returns: boolean };
      import_invoices: { Args: { p_org: string; p_rows: Json }; Returns: Json };
      is_org_member: { Args: { p_org: string }; Returns: boolean };
      log_invoice_event: {
        Args: { p_actor?: string; p_data: Json; p_invoice: string; p_kind: string; p_org: string };
        Returns: undefined;
      };
      review_payment_report: {
        Args: { p_amount_usd?: number; p_approve: boolean; p_note?: string; p_report_id: string };
        Returns: Json;
      };
      submit_payment_report: {
        Args: {
          p_amount_original: number;
          p_amount_usd: number;
          p_currency: string;
          p_invoice_id: string;
          p_method: string;
          p_rate_bs: number;
          p_receipt_path: string;
          p_reference: string;
        };
        Returns: string;
      };
      try_uuid: { Args: { p_text: string }; Returns: string };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
