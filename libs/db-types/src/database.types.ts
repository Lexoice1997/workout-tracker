// Сгенерировано из живой схемы Supabase (проект msecftduxfzbtgihsyem), 2026-11-01.
// Формат совместим с `supabase gen types typescript`: при работающем CLI можно перегенерировать поверх.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      ai_usage: {
        Row: { user_id: string; day: string; kind: string; count: number }
        Insert: { user_id: string; day: string; kind: string; count?: number }
        Update: { user_id?: string; day?: string; kind?: string; count?: number }
        Relationships: []
      }
      body_metrics: {
        Row: {
          id: string
          user_id: string
          date: string
          weight_kg: number | null
          waist_cm: number | null
          chest_cm: number | null
          biceps_r_cm: number | null
          biceps_l_cm: number | null
        }
        Insert: {
          id?: string
          user_id?: string
          date: string
          weight_kg?: number | null
          waist_cm?: number | null
          chest_cm?: number | null
          biceps_r_cm?: number | null
          biceps_l_cm?: number | null
        }
        Update: {
          id?: string
          user_id?: string
          date?: string
          weight_kg?: number | null
          waist_cm?: number | null
          chest_cm?: number | null
          biceps_r_cm?: number | null
          biceps_l_cm?: number | null
        }
        Relationships: []
      }
      exercises: {
        Row: {
          id: string
          user_id: string | null
          name: string
          equipment: string
          default_step_kg: number | null
          muscle: string | null
          media_slug: string | null
          youtube_id: string | null
          video_url: string | null
          secondary_muscles: string[]
        }
        Insert: {
          id?: string
          user_id?: string | null
          name: string
          equipment: string
          default_step_kg?: number | null
          muscle?: string | null
          media_slug?: string | null
          youtube_id?: string | null
          video_url?: string | null
          secondary_muscles?: string[]
        }
        Update: {
          id?: string
          user_id?: string | null
          name?: string
          equipment?: string
          default_step_kg?: number | null
          muscle?: string | null
          media_slug?: string | null
          youtube_id?: string | null
          video_url?: string | null
          secondary_muscles?: string[]
        }
        Relationships: []
      }
      goals: {
        Row: {
          id: string
          user_id: string
          exercise_id: string
          target_kg: number
          target_reps: number
          deadline: string
          achieved_at: string | null
        }
        Insert: {
          id?: string
          user_id?: string
          exercise_id: string
          target_kg: number
          target_reps: number
          deadline: string
          achieved_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          exercise_id?: string
          target_kg?: number
          target_reps?: number
          deadline?: string
          achieved_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "goals_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
        ]
      }
      meals: {
        Row: {
          id: string
          user_id: string
          date: string
          slot: string
          title: string
          items: Json
          kcal: number
          protein_g: number
          fat_g: number
          carbs_g: number
          source: string
          note: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          date: string
          slot: string
          title: string
          items?: Json
          kcal: number
          protein_g: number
          fat_g: number
          carbs_g: number
          source?: string
          note?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          date?: string
          slot?: string
          title?: string
          items?: Json
          kcal?: number
          protein_g?: number
          fat_g?: number
          carbs_g?: number
          source?: string
          note?: string | null
          created_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          user_id: string
          timezone: string
          kcal_target: number | null
          protein_target_g: number | null
          goal: string | null
          experience: string | null
          days_per_week: number | null
          display_name: string | null
          rest_default_sec: number
          rest_vibrate: boolean
          notify_workout: boolean
          notify_food: boolean
          notify_workout_hour: number
          notify_food_hour: number
          notify_weekly: boolean
          track_water: boolean
          sex: string | null
          birth_year: number | null
          height_cm: number | null
          activity: string | null
          water_target_ml: number | null
          ui_prefs: Json | null
        }
        Insert: {
          user_id?: string
          timezone?: string
          kcal_target?: number | null
          protein_target_g?: number | null
          goal?: string | null
          experience?: string | null
          days_per_week?: number | null
          display_name?: string | null
          rest_default_sec?: number
          rest_vibrate?: boolean
          notify_workout?: boolean
          notify_food?: boolean
          notify_workout_hour?: number
          notify_food_hour?: number
          notify_weekly?: boolean
          track_water?: boolean
          sex?: string | null
          birth_year?: number | null
          height_cm?: number | null
          activity?: string | null
          water_target_ml?: number | null
          ui_prefs?: Json | null
        }
        Update: {
          user_id?: string
          timezone?: string
          kcal_target?: number | null
          protein_target_g?: number | null
          goal?: string | null
          experience?: string | null
          days_per_week?: number | null
          display_name?: string | null
          rest_default_sec?: number
          rest_vibrate?: boolean
          notify_workout?: boolean
          notify_food?: boolean
          notify_workout_hour?: number
          notify_food_hour?: number
          notify_weekly?: boolean
          track_water?: boolean
          sex?: string | null
          birth_year?: number | null
          height_cm?: number | null
          activity?: string | null
          water_target_ml?: number | null
          ui_prefs?: Json | null
        }
        Relationships: []
      }
      program_days: {
        Row: {
          id: string
          user_id: string | null
          program_id: string
          code: string
          title: string
          weekday: number | null
          sort: number
        }
        Insert: {
          id?: string
          user_id?: string | null
          program_id: string
          code: string
          title: string
          weekday?: number | null
          sort?: number
        }
        Update: {
          id?: string
          user_id?: string | null
          program_id?: string
          code?: string
          title?: string
          weekday?: number | null
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "program_days_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      program_exercises: {
        Row: {
          id: string
          user_id: string | null
          day_id: string
          exercise_id: string
          sets: number
          rep_min: number
          rep_max: number
          step_kg: number | null
          start_kg: number | null
          is_main: boolean
          sort: number
          rest_sec: number | null
        }
        Insert: {
          id?: string
          user_id?: string | null
          day_id: string
          exercise_id: string
          sets: number
          rep_min: number
          rep_max: number
          step_kg?: number | null
          start_kg?: number | null
          is_main?: boolean
          sort?: number
          rest_sec?: number | null
        }
        Update: {
          id?: string
          user_id?: string | null
          day_id?: string
          exercise_id?: string
          sets?: number
          rep_min?: number
          rep_max?: number
          step_kg?: number | null
          start_kg?: number | null
          is_main?: boolean
          sort?: number
          rest_sec?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "program_exercises_day_id_fkey"
            columns: ["day_id"]
            isOneToOne: false
            referencedRelation: "program_days"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "program_exercises_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
        ]
      }
      programs: {
        Row: {
          id: string
          user_id: string | null
          title: string
          is_active: boolean
          cycle_start: string | null
          deload_every: number
          description: string | null
          level: string | null
          template_key: string | null
        }
        Insert: {
          id?: string
          user_id?: string | null
          title: string
          is_active?: boolean
          cycle_start?: string | null
          deload_every?: number
          description?: string | null
          level?: string | null
          template_key?: string | null
        }
        Update: {
          id?: string
          user_id?: string | null
          title?: string
          is_active?: boolean
          cycle_start?: string | null
          deload_every?: number
          description?: string | null
          level?: string | null
          template_key?: string | null
        }
        Relationships: []
      }
      set_logs: {
        Row: {
          id: string
          user_id: string
          workout_id: string
          program_exercise_id: string | null
          exercise_id: string
          rep_min: number
          rep_max: number
          weight_kg: number
          reps: number[]
          weights: number[] | null
          updated_at: string
        }
        Insert: {
          id: string
          user_id?: string
          workout_id: string
          program_exercise_id?: string | null
          exercise_id: string
          rep_min: number
          rep_max: number
          weight_kg: number
          reps: number[]
          weights?: number[] | null
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          workout_id?: string
          program_exercise_id?: string | null
          exercise_id?: string
          rep_min?: number
          rep_max?: number
          weight_kg?: number
          reps?: number[]
          weights?: number[] | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "set_logs_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "set_logs_program_exercise_id_fkey"
            columns: ["program_exercise_id"]
            isOneToOne: false
            referencedRelation: "program_exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "set_logs_workout_id_fkey"
            columns: ["workout_id"]
            isOneToOne: false
            referencedRelation: "workouts"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_links: {
        Row: { user_id: string; chat_id: number; lang: string; linked_at: string }
        Insert: { user_id: string; chat_id: number; lang?: string; linked_at?: string }
        Update: { user_id?: string; chat_id?: number; lang?: string; linked_at?: string }
        Relationships: []
      }
      water_logs: {
        Row: { id: string; user_id: string; date: string; ml: number; created_at: string }
        Insert: { id?: string; user_id?: string; date: string; ml: number; created_at?: string }
        Update: { id?: string; user_id?: string; date?: string; ml?: number; created_at?: string }
        Relationships: []
      }
      weekly_reports: {
        Row: {
          id: string
          user_id: string
          week_start: string
          status: string
          facts: Json
          body: Json | null
          lang: string
          model: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          week_start: string
          status?: string
          facts: Json
          body?: Json | null
          lang?: string
          model?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          week_start?: string
          status?: string
          facts?: Json
          body?: Json | null
          lang?: string
          model?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      workouts: {
        Row: {
          id: string
          user_id: string
          day_id: string | null
          day_title: string
          date: string
          is_deload: boolean
          cardio_min: number | null
          note: string | null
          updated_at: string
          finished_at: string | null
        }
        Insert: {
          id: string
          user_id?: string
          day_id?: string | null
          day_title: string
          date: string
          is_deload?: boolean
          cardio_min?: number | null
          note?: string | null
          updated_at?: string
          finished_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          day_id?: string | null
          day_title?: string
          date?: string
          is_deload?: boolean
          cardio_min?: number | null
          note?: string | null
          updated_at?: string
          finished_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "workouts_day_id_fkey"
            columns: ["day_id"]
            isOneToOne: false
            referencedRelation: "program_days"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      last_normal_set_logs: {
        Row: {
          id: string | null
          user_id: string | null
          workout_id: string | null
          program_exercise_id: string | null
          exercise_id: string | null
          rep_min: number | null
          rep_max: number | null
          weight_kg: number | null
          reps: number[] | null
          updated_at: string | null
          date: string | null
          weights: number[] | null
        }
        Relationships: []
      }
    }
    Functions: {
      create_telegram_link_code: {
        Args: { p_lang?: string }
        Returns: string
      }
      activate_program: {
        Args: { program_id: string; start_date: string }
        Returns: undefined
      }
      create_program_from_template: {
        Args: { template_id: string; start_date: string }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type PublicSchema = Database['public'];
type TablesAndViews = PublicSchema['Tables'] & PublicSchema['Views'];

/** Строка таблицы или view: Tables<'set_logs'> */
export type Tables<T extends keyof TablesAndViews> = TablesAndViews[T] extends { Row: infer R } ? R : never;

/** Объект для insert: TablesInsert<'set_logs'> */
export type TablesInsert<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Insert'];

/** Объект для update: TablesUpdate<'set_logs'> */
export type TablesUpdate<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Update'];
