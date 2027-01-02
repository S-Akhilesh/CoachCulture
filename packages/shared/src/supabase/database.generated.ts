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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      admin_actions: {
        Row: {
          action: string
          admin_id: string
          created_at: string
          id: number
          reason: string
          target_id: string
        }
        Insert: {
          action: string
          admin_id: string
          created_at?: string
          id?: never
          reason?: string
          target_id: string
        }
        Update: {
          action?: string
          admin_id?: string
          created_at?: string
          id?: never
          reason?: string
          target_id?: string
        }
        Relationships: []
      }
      check_ins: {
        Row: {
          client_id: string
          created_at: string
          energy: number
          food: number
          notes: string
          progress_entry_id: string | null
          seen_at: string | null
          sleep: number
          training: number
          week: string
        }
        Insert: {
          client_id: string
          created_at?: string
          energy: number
          food: number
          notes?: string
          progress_entry_id?: string | null
          seen_at?: string | null
          sleep: number
          training: number
          week: string
        }
        Update: {
          client_id?: string
          created_at?: string
          energy?: number
          food?: number
          notes?: string
          progress_entry_id?: string | null
          seen_at?: string | null
          sleep?: number
          training?: number
          week?: string
        }
        Relationships: [
          {
            foreignKeyName: "check_ins_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_ins_progress_entry_id_fkey"
            columns: ["progress_entry_id"]
            isOneToOne: false
            referencedRelation: "progress_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      client_invitations: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          coach_id: string
          created_at: string
          email: string
          expires_at: string
          full_name: string
          id: string
          revoked_at: string | null
          status: Database["public"]["Enums"]["invitation_status"]
          token_hash: string
          updated_at: string
        }
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          coach_id: string
          created_at?: string
          email: string
          expires_at: string
          full_name?: string
          id?: string
          revoked_at?: string | null
          status?: Database["public"]["Enums"]["invitation_status"]
          token_hash: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          coach_id?: string
          created_at?: string
          email?: string
          expires_at?: string
          full_name?: string
          id?: string
          revoked_at?: string | null
          status?: Database["public"]["Enums"]["invitation_status"]
          token_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_invitations_accepted_by_fkey"
            columns: ["accepted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_invitations_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      coach_access: {
        Row: {
          admins_emailed_at: string | null
          coach_id: string
          created_at: string
          heard_from: string | null
          heard_from_detail: string
          status: Database["public"]["Enums"]["coach_access_status"]
          updated_at: string
        }
        Insert: {
          admins_emailed_at?: string | null
          coach_id: string
          created_at?: string
          heard_from?: string | null
          heard_from_detail?: string
          status?: Database["public"]["Enums"]["coach_access_status"]
          updated_at?: string
        }
        Update: {
          admins_emailed_at?: string | null
          coach_id?: string
          created_at?: string
          heard_from?: string | null
          heard_from_detail?: string
          status?: Database["public"]["Enums"]["coach_access_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "coach_access_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      coach_client_notes: {
        Row: {
          coach_client_id: string
          created_at: string
          notes: string
          updated_at: string
        }
        Insert: {
          coach_client_id: string
          created_at?: string
          notes?: string
          updated_at?: string
        }
        Update: {
          coach_client_id?: string
          created_at?: string
          notes?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "coach_client_notes_coach_client_id_fkey"
            columns: ["coach_client_id"]
            isOneToOne: true
            referencedRelation: "coach_clients"
            referencedColumns: ["id"]
          },
        ]
      }
      coach_clients: {
        Row: {
          client_id: string
          coach_id: string
          created_at: string
          fitness_goal: string
          id: string
          start_date: string
          status: Database["public"]["Enums"]["relationship_status"]
          updated_at: string
        }
        Insert: {
          client_id: string
          coach_id: string
          created_at?: string
          fitness_goal?: string
          id?: string
          start_date?: string
          status?: Database["public"]["Enums"]["relationship_status"]
          updated_at?: string
        }
        Update: {
          client_id?: string
          coach_id?: string
          created_at?: string
          fitness_goal?: string
          id?: string
          start_date?: string
          status?: Database["public"]["Enums"]["relationship_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "coach_clients_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coach_clients_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      coach_portfolios: {
        Row: {
          bio: string
          certifications: Json
          city: string
          coach_id: string
          created_at: string
          faqs: Json
          first_published_at: string | null
          gallery: string[]
          headline: string
          hidden_at: string | null
          instagram: string
          is_published: boolean
          languages: string[]
          name: string
          photo: string | null
          services: Json
          specialities: string[]
          training: string
          updated_at: string
          username: string
          whatsapp: string
          years_experience: number | null
        }
        Insert: {
          bio?: string
          certifications?: Json
          city?: string
          coach_id: string
          created_at?: string
          faqs?: Json
          first_published_at?: string | null
          gallery?: string[]
          headline?: string
          hidden_at?: string | null
          instagram?: string
          is_published?: boolean
          languages?: string[]
          name: string
          photo?: string | null
          services?: Json
          specialities?: string[]
          training?: string
          updated_at?: string
          username: string
          whatsapp?: string
          years_experience?: number | null
        }
        Update: {
          bio?: string
          certifications?: Json
          city?: string
          coach_id?: string
          created_at?: string
          faqs?: Json
          first_published_at?: string | null
          gallery?: string[]
          headline?: string
          hidden_at?: string | null
          instagram?: string
          is_published?: boolean
          languages?: string[]
          name?: string
          photo?: string | null
          services?: Json
          specialities?: string[]
          training?: string
          updated_at?: string
          username?: string
          whatsapp?: string
          years_experience?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "coach_portfolios_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coach_portfolios_username_fkey"
            columns: ["username"]
            isOneToOne: true
            referencedRelation: "coach_usernames"
            referencedColumns: ["username"]
          },
        ]
      }
      coach_usernames: {
        Row: {
          coach_id: string
          created_at: string
          username: string
        }
        Insert: {
          coach_id: string
          created_at?: string
          username: string
        }
        Update: {
          coach_id?: string
          created_at?: string
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "coach_usernames_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      diet_assignments: {
        Row: {
          assigned_at: string
          client_id: string
          coach_id: string
          created_at: string
          diet_plan_id: string
          diet_plan_revision_id: string
          end_date: string | null
          id: string
          start_date: string | null
          status: Database["public"]["Enums"]["assignment_status"]
          updated_at: string
        }
        Insert: {
          assigned_at?: string
          client_id: string
          coach_id: string
          created_at?: string
          diet_plan_id: string
          diet_plan_revision_id: string
          end_date?: string | null
          id?: string
          start_date?: string | null
          status?: Database["public"]["Enums"]["assignment_status"]
          updated_at?: string
        }
        Update: {
          assigned_at?: string
          client_id?: string
          coach_id?: string
          created_at?: string
          diet_plan_id?: string
          diet_plan_revision_id?: string
          end_date?: string | null
          id?: string
          start_date?: string | null
          status?: Database["public"]["Enums"]["assignment_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "diet_assignments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diet_assignments_diet_plan_id_fkey"
            columns: ["diet_plan_id"]
            isOneToOne: false
            referencedRelation: "diet_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diet_assignments_diet_plan_revision_id_fkey"
            columns: ["diet_plan_revision_id"]
            isOneToOne: false
            referencedRelation: "diet_plan_revisions"
            referencedColumns: ["id"]
          },
        ]
      }
      diet_food_items: {
        Row: {
          item_order: number
          coach_notes: string
          created_at: string
          diet_meal_id: string
          food_id: string
          id: string
          quantity: number
          serving_multiplier: number
          updated_at: string
        }
        Insert: {
          item_order?: number
          coach_notes?: string
          created_at?: string
          diet_meal_id: string
          food_id: string
          id?: string
          quantity?: number
          serving_multiplier?: number
          updated_at?: string
        }
        Update: {
          item_order?: number
          coach_notes?: string
          created_at?: string
          diet_meal_id?: string
          food_id?: string
          id?: string
          quantity?: number
          serving_multiplier?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "diet_food_items_diet_meal_id_fkey"
            columns: ["diet_meal_id"]
            isOneToOne: false
            referencedRelation: "diet_meals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diet_food_items_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
        ]
      }
      diet_meals: {
        Row: {
          timing: string
          created_at: string
          diet_plan_id: string
          id: string
          meal_order: number
          meal_time: string | null
          name: string
          notes: string
          updated_at: string
        }
        Insert: {
          timing?: string
          created_at?: string
          diet_plan_id: string
          id?: string
          meal_order?: number
          meal_time?: string | null
          name: string
          notes?: string
          updated_at?: string
        }
        Update: {
          timing?: string
          created_at?: string
          diet_plan_id?: string
          id?: string
          meal_order?: number
          meal_time?: string | null
          name?: string
          notes?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "diet_meals_diet_plan_id_fkey"
            columns: ["diet_plan_id"]
            isOneToOne: false
            referencedRelation: "diet_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      diet_plan_revisions: {
        Row: {
          carbs_target: number | null
          daily_calories: number | null
          description: string
          diet_plan_id: string
          fat_target: number | null
          goal: string
          id: string
          name: string
          protein_target: number | null
          published_at: string
          published_by: string
          revision: number
        }
        Insert: {
          carbs_target?: number | null
          daily_calories?: number | null
          description?: string
          diet_plan_id: string
          fat_target?: number | null
          goal?: string
          id?: string
          name: string
          protein_target?: number | null
          published_at?: string
          published_by: string
          revision: number
        }
        Update: {
          carbs_target?: number | null
          daily_calories?: number | null
          description?: string
          diet_plan_id?: string
          fat_target?: number | null
          goal?: string
          id?: string
          name?: string
          protein_target?: number | null
          published_at?: string
          published_by?: string
          revision?: number
        }
        Relationships: [
          {
            foreignKeyName: "diet_plan_revisions_diet_plan_id_fkey"
            columns: ["diet_plan_id"]
            isOneToOne: false
            referencedRelation: "diet_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      diet_plans: {
        Row: {
          archived_at: string | null
          carbs_target: number | null
          coach_id: string
          created_at: string
          current_revision: number
          daily_calories: number | null
          description: string
          fat_target: number | null
          goal: string
          id: string
          name: string
          protein_target: number | null
          status: Database["public"]["Enums"]["plan_status"]
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          carbs_target?: number | null
          coach_id: string
          created_at?: string
          current_revision?: number
          daily_calories?: number | null
          description?: string
          fat_target?: number | null
          goal?: string
          id?: string
          name: string
          protein_target?: number | null
          status?: Database["public"]["Enums"]["plan_status"]
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          carbs_target?: number | null
          coach_id?: string
          created_at?: string
          current_revision?: number
          daily_calories?: number | null
          description?: string
          fat_target?: number | null
          goal?: string
          id?: string
          name?: string
          protein_target?: number | null
          status?: Database["public"]["Enums"]["plan_status"]
          updated_at?: string
        }
        Relationships: []
      }
      diet_revision_food_items: {
        Row: {
          item_order: number
          coach_notes: string
          food_id: string
          id: string
          quantity: number
          revision_meal_id: string
          serving_multiplier: number
        }
        Insert: {
          item_order?: number
          coach_notes?: string
          food_id: string
          id?: string
          quantity: number
          revision_meal_id: string
          serving_multiplier: number
        }
        Update: {
          item_order?: number
          coach_notes?: string
          food_id?: string
          id?: string
          quantity?: number
          revision_meal_id?: string
          serving_multiplier?: number
        }
        Relationships: [
          {
            foreignKeyName: "diet_revision_food_items_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diet_revision_food_items_revision_meal_id_fkey"
            columns: ["revision_meal_id"]
            isOneToOne: false
            referencedRelation: "diet_revision_meals"
            referencedColumns: ["id"]
          },
        ]
      }
      diet_revision_meals: {
        Row: {
          timing: string
          id: string
          meal_order: number
          meal_time: string | null
          name: string
          notes: string
          revision_id: string
        }
        Insert: {
          timing?: string
          id?: string
          meal_order: number
          meal_time?: string | null
          name: string
          notes?: string
          revision_id: string
        }
        Update: {
          timing?: string
          id?: string
          meal_order?: number
          meal_time?: string | null
          name?: string
          notes?: string
          revision_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "diet_revision_meals_revision_id_fkey"
            columns: ["revision_id"]
            isOneToOne: false
            referencedRelation: "diet_plan_revisions"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_set_logs: {
        Row: {
          actual_reps: number | null
          actual_weight: number | null
          created_at: string
          id: string
          is_completed: boolean
          prescribed_reps: number | null
          prescribed_weight: number | null
          set_number: number
          workout_revision_exercise_id: string
          workout_session_id: string
        }
        Insert: {
          actual_reps?: number | null
          actual_weight?: number | null
          created_at?: string
          id?: string
          is_completed?: boolean
          prescribed_reps?: number | null
          prescribed_weight?: number | null
          set_number: number
          workout_revision_exercise_id: string
          workout_session_id: string
        }
        Update: {
          actual_reps?: number | null
          actual_weight?: number | null
          created_at?: string
          id?: string
          is_completed?: boolean
          prescribed_reps?: number | null
          prescribed_weight?: number | null
          set_number?: number
          workout_revision_exercise_id?: string
          workout_session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exercise_set_logs_workout_revision_exercise_id_fkey"
            columns: ["workout_revision_exercise_id"]
            isOneToOne: false
            referencedRelation: "workout_revision_exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercise_set_logs_workout_session_id_fkey"
            columns: ["workout_session_id"]
            isOneToOne: false
            referencedRelation: "workout_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      exercises: {
        Row: {
          created_at: string
          description: string
          equipment: string
          id: string
          instructions: string
          muscle_group: string
          name: string
          owner_coach_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string
          equipment?: string
          id?: string
          instructions?: string
          muscle_group?: string
          name: string
          owner_coach_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          equipment?: string
          id?: string
          instructions?: string
          muscle_group?: string
          name?: string
          owner_coach_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      foods: {
        Row: {
          calories: number
          carbohydrates: number
          created_at: string
          fat: number
          id: string
          micronutrients: Json
          name: string
          owner_coach_id: string | null
          protein: number
          serving_size: number
          serving_unit: string
          updated_at: string
        }
        Insert: {
          calories?: number
          carbohydrates?: number
          created_at?: string
          fat?: number
          id?: string
          micronutrients?: Json
          name: string
          owner_coach_id?: string | null
          protein?: number
          serving_size?: number
          serving_unit?: string
          updated_at?: string
        }
        Update: {
          calories?: number
          carbohydrates?: number
          created_at?: string
          fat?: number
          id?: string
          micronutrients?: Json
          name?: string
          owner_coach_id?: string | null
          protein?: number
          serving_size?: number
          serving_unit?: string
          updated_at?: string
        }
        Relationships: []
      }
      meal_log_items: {
        Row: {
          actual_calories: number
          actual_carbs: number
          actual_fat: number
          actual_protein: number
          actual_quantity: number
          created_at: string
          diet_revision_food_item_id: string
          food_id: string
          id: string
          meal_log_id: string
        }
        Insert: {
          actual_calories?: number
          actual_carbs?: number
          actual_fat?: number
          actual_protein?: number
          actual_quantity?: number
          created_at?: string
          diet_revision_food_item_id: string
          food_id: string
          id?: string
          meal_log_id: string
        }
        Update: {
          actual_calories?: number
          actual_carbs?: number
          actual_fat?: number
          actual_protein?: number
          actual_quantity?: number
          created_at?: string
          diet_revision_food_item_id?: string
          food_id?: string
          id?: string
          meal_log_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_log_items_diet_revision_food_item_id_fkey"
            columns: ["diet_revision_food_item_id"]
            isOneToOne: false
            referencedRelation: "diet_revision_food_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meal_log_items_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meal_log_items_meal_log_id_fkey"
            columns: ["meal_log_id"]
            isOneToOne: false
            referencedRelation: "meal_logs"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_logs: {
        Row: {
          client_id: string
          created_at: string
          diet_assignment_id: string
          diet_revision_meal_id: string
          id: string
          log_date: string
          logged_at: string
          notes: string
          status: Database["public"]["Enums"]["meal_log_status"]
          updated_at: string
        }
        Insert: {
          client_id: string
          created_at?: string
          diet_assignment_id: string
          diet_revision_meal_id: string
          id?: string
          log_date?: string
          logged_at?: string
          notes?: string
          status?: Database["public"]["Enums"]["meal_log_status"]
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          diet_assignment_id?: string
          diet_revision_meal_id?: string
          id?: string
          log_date?: string
          logged_at?: string
          notes?: string
          status?: Database["public"]["Enums"]["meal_log_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_logs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meal_logs_diet_assignment_id_fkey"
            columns: ["diet_assignment_id"]
            isOneToOne: false
            referencedRelation: "diet_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meal_logs_diet_revision_meal_id_fkey"
            columns: ["diet_revision_meal_id"]
            isOneToOne: false
            referencedRelation: "diet_revision_meals"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_admins: {
        Row: {
          created_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          phone: string | null
          role: Database["public"]["Enums"]["user_role"]
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          full_name?: string
          id: string
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Relationships: []
      }
      push_devices: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          p256dh: string
          session_id: string
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          p256dh: string
          session_id: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          p256dh?: string
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_devices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      progress_entries: {
        Row: {
          body_weight: number | null
          chest: number | null
          client_id: string
          created_at: string
          hips: number | null
          id: string
          notes: string
          recorded_at: string
          updated_at: string
          waist: number | null
        }
        Insert: {
          body_weight?: number | null
          chest?: number | null
          client_id: string
          created_at?: string
          hips?: number | null
          id?: string
          notes?: string
          recorded_at?: string
          updated_at?: string
          waist?: number | null
        }
        Update: {
          body_weight?: number | null
          chest?: number | null
          client_id?: string
          created_at?: string
          hips?: number | null
          id?: string
          notes?: string
          recorded_at?: string
          updated_at?: string
          waist?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "progress_entries_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_videos: {
        Row: {
          coach_id: string
          exercise_id: string
          start_seconds: number
          youtube_id: string
        }
        Insert: {
          coach_id: string
          exercise_id: string
          start_seconds?: number
          youtube_id: string
        }
        Update: {
          coach_id?: string
          exercise_id?: string
          start_seconds?: number
          youtube_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exercise_videos_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercise_videos_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          alerted_at: string | null
          body: string
          client_id: string
          coach_id: string
          created_at: string
          from_coach: boolean
          id: string
          read_at: string | null
          seq: number
        }
        Insert: {
          alerted_at?: string | null
          body: string
          client_id: string
          coach_id: string
          created_at?: string
          from_coach: boolean
          id: string
          read_at?: string | null
          seq?: never
        }
        Update: {
          alerted_at?: string | null
          body?: string
          client_id?: string
          coach_id?: string
          created_at?: string
          from_coach?: boolean
          id?: string
          read_at?: string | null
          seq?: never
        }
        Relationships: [
          {
            foreignKeyName: "messages_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      progress_photos: {
        Row: {
          angle: string
          client_id: string
          created_at: string
          id: string
          taken_on: string
        }
        Insert: {
          angle: string
          client_id: string
          created_at?: string
          id: string
          taken_on: string
        }
        Update: {
          angle?: string
          client_id?: string
          created_at?: string
          id?: string
          taken_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "progress_photos_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_assignments: {
        Row: {
          assigned_at: string
          client_id: string
          coach_id: string
          created_at: string
          end_date: string | null
          id: string
          start_date: string | null
          status: Database["public"]["Enums"]["assignment_status"]
          updated_at: string
          workout_plan_id: string
          workout_plan_revision_id: string
        }
        Insert: {
          assigned_at?: string
          client_id: string
          coach_id: string
          created_at?: string
          end_date?: string | null
          id?: string
          start_date?: string | null
          status?: Database["public"]["Enums"]["assignment_status"]
          updated_at?: string
          workout_plan_id: string
          workout_plan_revision_id: string
        }
        Update: {
          assigned_at?: string
          client_id?: string
          coach_id?: string
          created_at?: string
          end_date?: string | null
          id?: string
          start_date?: string | null
          status?: Database["public"]["Enums"]["assignment_status"]
          updated_at?: string
          workout_plan_id?: string
          workout_plan_revision_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_assignments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_assignments_workout_plan_id_fkey"
            columns: ["workout_plan_id"]
            isOneToOne: false
            referencedRelation: "workout_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_assignments_workout_plan_revision_id_fkey"
            columns: ["workout_plan_revision_id"]
            isOneToOne: false
            referencedRelation: "workout_plan_revisions"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_days: {
        Row: {
          focus: string
          created_at: string
          day_name: string
          day_order: number
          id: string
          is_rest_day: boolean
          updated_at: string
          workout_plan_id: string
        }
        Insert: {
          focus?: string
          created_at?: string
          day_name: string
          day_order?: number
          id?: string
          is_rest_day?: boolean
          updated_at?: string
          workout_plan_id: string
        }
        Update: {
          focus?: string
          created_at?: string
          day_name?: string
          day_order?: number
          id?: string
          is_rest_day?: boolean
          updated_at?: string
          workout_plan_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_days_workout_plan_id_fkey"
            columns: ["workout_plan_id"]
            isOneToOne: false
            referencedRelation: "workout_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_exercises: {
        Row: {
          coach_notes: string
          created_at: string
          exercise_id: string
          exercise_order: number
          id: string
          prescribed_weight: number | null
          reps: string
          rest_seconds: number | null
          sets: number
          updated_at: string
          workout_day_id: string
        }
        Insert: {
          coach_notes?: string
          created_at?: string
          exercise_id: string
          exercise_order?: number
          id?: string
          prescribed_weight?: number | null
          reps?: string
          rest_seconds?: number | null
          sets?: number
          updated_at?: string
          workout_day_id: string
        }
        Update: {
          coach_notes?: string
          created_at?: string
          exercise_id?: string
          exercise_order?: number
          id?: string
          prescribed_weight?: number | null
          reps?: string
          rest_seconds?: number | null
          sets?: number
          updated_at?: string
          workout_day_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_exercises_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_exercises_workout_day_id_fkey"
            columns: ["workout_day_id"]
            isOneToOne: false
            referencedRelation: "workout_days"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_plan_revisions: {
        Row: {
          description: string
          goal: string
          id: string
          name: string
          published_at: string
          published_by: string
          revision: number
          workout_plan_id: string
        }
        Insert: {
          description?: string
          goal?: string
          id?: string
          name: string
          published_at?: string
          published_by: string
          revision: number
          workout_plan_id: string
        }
        Update: {
          description?: string
          goal?: string
          id?: string
          name?: string
          published_at?: string
          published_by?: string
          revision?: number
          workout_plan_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_plan_revisions_workout_plan_id_fkey"
            columns: ["workout_plan_id"]
            isOneToOne: false
            referencedRelation: "workout_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_plans: {
        Row: {
          archived_at: string | null
          days_per_week: number
          coach_id: string
          created_at: string
          current_revision: number
          description: string
          goal: string
          id: string
          name: string
          status: Database["public"]["Enums"]["plan_status"]
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          days_per_week?: number
          coach_id: string
          created_at?: string
          current_revision?: number
          description?: string
          goal?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["plan_status"]
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          days_per_week?: number
          coach_id?: string
          created_at?: string
          current_revision?: number
          description?: string
          goal?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["plan_status"]
          updated_at?: string
        }
        Relationships: []
      }
      workout_revision_days: {
        Row: {
          focus: string
          day_name: string
          day_order: number
          id: string
          is_rest_day: boolean
          revision_id: string
        }
        Insert: {
          focus?: string
          day_name: string
          day_order: number
          id?: string
          is_rest_day?: boolean
          revision_id: string
        }
        Update: {
          focus?: string
          day_name?: string
          day_order?: number
          id?: string
          is_rest_day?: boolean
          revision_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_revision_days_revision_id_fkey"
            columns: ["revision_id"]
            isOneToOne: false
            referencedRelation: "workout_plan_revisions"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_revision_exercises: {
        Row: {
          coach_notes: string
          exercise_id: string
          exercise_order: number
          id: string
          prescribed_weight: number | null
          reps: string
          rest_seconds: number | null
          revision_day_id: string
          sets: number
        }
        Insert: {
          coach_notes?: string
          exercise_id: string
          exercise_order: number
          id?: string
          prescribed_weight?: number | null
          reps?: string
          rest_seconds?: number | null
          revision_day_id: string
          sets: number
        }
        Update: {
          coach_notes?: string
          exercise_id?: string
          exercise_order?: number
          id?: string
          prescribed_weight?: number | null
          reps?: string
          rest_seconds?: number | null
          revision_day_id?: string
          sets?: number
        }
        Relationships: [
          {
            foreignKeyName: "workout_revision_exercises_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_revision_exercises_revision_day_id_fkey"
            columns: ["revision_day_id"]
            isOneToOne: false
            referencedRelation: "workout_revision_days"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_sessions: {
        Row: {
          client_id: string
          completed_at: string | null
          created_at: string
          id: string
          notes: string
          started_at: string
          status: Database["public"]["Enums"]["workout_session_status"]
          updated_at: string
          workout_assignment_id: string
          workout_revision_day_id: string
        }
        Insert: {
          client_id: string
          completed_at?: string | null
          created_at?: string
          id?: string
          notes?: string
          started_at?: string
          status?: Database["public"]["Enums"]["workout_session_status"]
          updated_at?: string
          workout_assignment_id: string
          workout_revision_day_id: string
        }
        Update: {
          client_id?: string
          completed_at?: string | null
          created_at?: string
          id?: string
          notes?: string
          started_at?: string
          status?: Database["public"]["Enums"]["workout_session_status"]
          updated_at?: string
          workout_assignment_id?: string
          workout_revision_day_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_sessions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_sessions_workout_assignment_id_fkey"
            columns: ["workout_assignment_id"]
            isOneToOne: false
            referencedRelation: "workout_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_sessions_workout_revision_day_id_fkey"
            columns: ["workout_revision_day_id"]
            isOneToOne: false
            referencedRelation: "workout_revision_days"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_count_coaches: {
        Args: never
        Returns: {
          never_signed_in: number
          status: Database["public"]["Enums"]["coach_access_status"]
          total: number
        }[]
      }
      admin_cancel_invitation: { Args: { p_invitation_id: string }; Returns: undefined }
      admin_check_delete_account: { Args: { p_user_id: string }; Returns: undefined }
      admin_delete_account: {
        Args: { p_reason: string; p_user_id: string }
        Returns: undefined
      }
      admin_list_clients: {
        Args: { p_limit?: number; p_offset?: number; p_search?: string; p_state?: string }
        Returns: {
          coach_id: string | null
          coach_name: string | null
          email: string
          full_name: string
          id: string
          joined_at: string
          last_active_at: string | null
          matches: number
          status: string
        }[]
      }
      admin_list_invitations: {
        Args: { p_expired?: boolean; p_limit?: number; p_offset?: number; p_search?: string }
        Returns: {
          coach_name: string
          created_at: string
          email: string
          expires_at: string
          full_name: string
          id: string
          matches: number
        }[]
      }
      admin_list_portfolios: {
        Args: { p_limit?: number; p_offset?: number; p_search?: string; p_state?: string }
        Returns: {
          coach_id: string
          email: string
          matches: number
          name: string
          updated_at: string
          featured: boolean
          username: string
        }[]
      }
      admin_set_portfolio_featured: {
        Args: { p_coach_id: string; p_featured: boolean }
        Returns: undefined
      }
      admin_set_portfolio_hidden: {
        Args: { p_coach_id: string; p_hidden: boolean; p_reason?: string }
        Returns: undefined
      }
      get_featured_portfolios: { Args: Record<PropertyKey, never>; Returns: Json }
      get_own_portfolio: { Args: Record<PropertyKey, never>; Returns: Json }
      get_public_portfolio: { Args: { p_username: string }; Returns: Json }
      list_conversations: {
        Args: never
        Returns: {
          active: boolean
          client_id: string
          email: string
          full_name: string
          last_at: string | null
          last_body: string | null
          last_from_coach: boolean | null
          unread: number
        }[]
      }
      claim_check_in_reminders: {
        Args: { p_now?: string }
        Returns: {
          auth: string
          client_id: string
          endpoint: string
          p256dh: string
        }[]
      }
      claim_message_alert: {
        Args: { p_id: string; p_sender_id: string }
        Returns: {
          auth: string
          client_id: string
          endpoint: string
          from_coach: boolean
          p256dh: string
          sender_name: string
        }[]
      }
      list_check_ins: {
        Args: never
        Returns: {
          client_id: string
          created_at: string | null
          email: string
          energy: number | null
          food: number | null
          full_name: string
          notes: string | null
          seen_at: string | null
          sleep: number | null
          training: number | null
          week: string
          weight: number | null
        }[]
      }
      mark_check_ins_seen: { Args: { p_client_ids: string[] }; Returns: undefined }
      mark_messages_read: {
        Args: { p_client_id: string; p_up_to: number }
        Returns: undefined
      }
      my_check_in_week: {
        Args: never
        Returns: { expected: boolean; week: string }[]
      }
      remove_push_device: { Args: { p_endpoint: string }; Returns: undefined }
      save_check_in: {
        Args: {
          p_energy: number
          p_food: number
          p_notes: string
          p_sleep: number
          p_training: number
          p_week: string
          p_weight: number | null
        }
        Returns: undefined
      }
      save_push_device: {
        Args: { p_auth: string; p_endpoint: string; p_p256dh: string }
        Returns: undefined
      }
      send_message: {
        Args: { p_body: string; p_client_id: string; p_id: string }
        Returns: undefined
      }
      unread_message_count: { Args: never; Returns: number }
      save_coach_portfolio: {
        Args: { p_portfolio: Json; p_publish: boolean }
        Returns: undefined
      }
      admin_move_client: {
        Args: { p_client_id: string; p_coach_id: string; p_reason?: string }
        Returns: undefined
      }
      admin_overview: {
        Args: Record<PropertyKey, never>
        Returns: {
          clients: number
          clients_active: number
          clients_new: number
          coaches: number
          coaches_active: number
          coaches_new: number
          coaches_waiting: number
          invitations_pending: number
        }[]
      }
      admin_quiet_coaches: {
        Args: { p_limit?: number }
        Returns: {
          active_clients: number
          email: string
          full_name: string
          id: string
          last_active_at: string | null
        }[]
      }
      admin_request_password_reset: {
        Args: { p_user_id: string }
        Returns: { email: string; role: Database["public"]["Enums"]["user_role"] }[]
      }
      admin_list_actions: {
        Args: { p_limit?: number; p_offset?: number }
        Returns: {
          action: string
          admin_name: string | null
          created_at: string
          from_coach_name: string | null
          id: number
          matches: number
          reason: string
          target_name: string | null
          to_coach_name: string | null
        }[]
      }
      admin_heard_from: {
        Args: never
        Returns: { source: string; total: number }[]
      }
      save_heard_from: {
        Args: { p_detail?: string; p_source: string }
        Returns: undefined
      }
      admin_list_coaches: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_search?: string
          p_signed_in?: boolean
          p_status?: Database["public"]["Enums"]["coach_access_status"]
        }
        Returns: {
          active_clients: number
          email: string
          email_confirmed: boolean
          full_name: string
          heard_from: string | null
          heard_from_detail: string
          id: string
          joined_at: string
          last_sign_in_at: string | null
          matches: number
          plans: number
          status: Database["public"]["Enums"]["coach_access_status"]
        }[]
      }
      admin_set_coach_status: {
        Args: {
          p_coach_id: string
          p_reason?: string
          p_status: Database["public"]["Enums"]["coach_access_status"]
        }
        Returns: undefined
      }
      admin_set_user_role: {
        Args: {
          p_role: Database["public"]["Enums"]["user_role"]
          p_user_id: string
        }
        Returns: {
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          phone: string | null
          role: Database["public"]["Enums"]["user_role"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      assign_latest_diet_plan: {
        Args: {
          p_client_id: string
          p_end_date?: string
          p_plan_id: string
          p_start_date?: string
        }
        Returns: {
          assigned_at: string
          client_id: string
          coach_id: string
          created_at: string
          diet_plan_id: string
          diet_plan_revision_id: string
          end_date: string | null
          id: string
          start_date: string | null
          status: Database["public"]["Enums"]["assignment_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "diet_assignments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      assign_latest_workout_plan: {
        Args: {
          p_client_id: string
          p_end_date?: string
          p_plan_id: string
          p_start_date?: string
        }
        Returns: {
          assigned_at: string
          client_id: string
          coach_id: string
          created_at: string
          end_date: string | null
          id: string
          start_date: string | null
          status: Database["public"]["Enums"]["assignment_status"]
          updated_at: string
          workout_plan_id: string
          workout_plan_revision_id: string
        }
        SetofOptions: {
          from: "*"
          to: "workout_assignments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      client_can_read_diet_revision: {
        Args: { p_revision_id: string }
        Returns: boolean
      }
      client_can_read_exercise: {
        Args: { p_exercise_id: string }
        Returns: boolean
      }
      client_can_read_food: { Args: { p_food_id: string }; Returns: boolean }
      client_can_read_workout_revision: {
        Args: { p_revision_id: string }
        Returns: boolean
      }
      client_has_active_diet_access: {
        Args: { p_revision_id: string }
        Returns: boolean
      }
      client_has_active_workout_access: {
        Args: { p_revision_id: string }
        Returns: boolean
      }
      coach_can_view_client_history: {
        Args: { p_client_id: string }
        Returns: boolean
      }
      coach_can_view_meal_log: {
        Args: { p_meal_log_id: string }
        Returns: boolean
      }
      coach_can_view_workout_session: {
        Args: { p_session_id: string }
        Returns: boolean
      }
      coach_owns_client: { Args: { p_client_id: string }; Returns: boolean }
      coach_owns_diet_revision: {
        Args: { p_revision_id: string }
        Returns: boolean
      }
      coach_owns_workout_revision: {
        Args: { p_revision_id: string }
        Returns: boolean
      }
      current_user_role: {
        Args: never
        Returns: Database["public"]["Enums"]["user_role"]
      }
      diet_meal_plan_id: { Args: { p_meal_id: string }; Returns: string }
      diet_revision_food_item_revision_id: {
        Args: { p_item_id: string }
        Returns: string
      }
      diet_revision_meal_revision_id: {
        Args: { p_meal_id: string }
        Returns: string
      }
      is_client: { Args: never; Returns: boolean }
      is_coach: { Args: never; Returns: boolean }
      is_my_active_coach: { Args: { p_coach_id: string }; Returns: boolean }
      is_service_role: { Args: never; Returns: boolean }
      owns_diet_plan: { Args: { p_plan_id: string }; Returns: boolean }
      owns_meal_log: { Args: { p_meal_log_id: string }; Returns: boolean }
      owns_workout_plan: { Args: { p_plan_id: string }; Returns: boolean }
      owns_workout_session: { Args: { p_session_id: string }; Returns: boolean }
      publish_diet_plan: {
        Args: { p_plan_id: string }
        Returns: {
          carbs_target: number | null
          daily_calories: number | null
          description: string
          diet_plan_id: string
          fat_target: number | null
          goal: string
          id: string
          name: string
          protein_target: number | null
          published_at: string
          published_by: string
          revision: number
        }
        SetofOptions: {
          from: "*"
          to: "diet_plan_revisions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      publish_workout_plan: {
        Args: { p_plan_id: string }
        Returns: {
          description: string
          goal: string
          id: string
          name: string
          published_at: string
          published_by: string
          revision: number
          workout_plan_id: string
        }
        SetofOptions: {
          from: "*"
          to: "workout_plan_revisions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      delete_diet_plan: { Args: { p_plan_id: string }; Returns: string }
      save_diet_plan: {
        Args: { p_plan: Json; p_plan_id: string | null; p_publish: boolean }
        Returns: string
      }
      set_diet_plan_clients: {
        Args: { p_client_ids: string[]; p_plan_id: string }
        Returns: undefined
      }
      delete_workout_plan: { Args: { p_plan_id: string }; Returns: string }
      save_meal_log: {
        Args: {
          p_date: string
          p_eaten: boolean
          p_meal_id: string
          p_quantities: Json
        }
        Returns: string
      }
      save_workout_plan: {
        Args: { p_plan: Json; p_plan_id: string | null; p_publish: boolean }
        Returns: string
      }
      set_workout_plan_clients: {
        Args: { p_client_ids: string[]; p_plan_id: string }
        Returns: undefined
      }
      workout_day_plan_id: { Args: { p_day_id: string }; Returns: string }
      workout_revision_day_revision_id: {
        Args: { p_day_id: string }
        Returns: string
      }
      workout_revision_exercise_revision_id: {
        Args: { p_exercise_id: string }
        Returns: string
      }
    }
    Enums: {
      assignment_status: "active" | "completed" | "cancelled"
      coach_access_status: "pending" | "approved" | "rejected" | "suspended"
      invitation_status: "pending" | "accepted" | "expired" | "revoked"
      meal_log_status: "pending" | "completed" | "skipped"
      plan_status: "draft" | "active"
      relationship_status: "active" | "inactive"
      user_role: "coach" | "client"
      workout_session_status: "in_progress" | "completed" | "abandoned"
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
      assignment_status: ["active", "completed", "cancelled"],
      coach_access_status: ["pending", "approved", "rejected", "suspended"],
      invitation_status: ["pending", "accepted", "expired", "revoked"],
      meal_log_status: ["pending", "completed", "skipped"],
      plan_status: ["draft", "active"],
      relationship_status: ["active", "inactive"],
      user_role: ["coach", "client"],
      workout_session_status: ["in_progress", "completed", "abandoned"],
    },
  },
} as const
