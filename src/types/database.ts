
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "household_rules": {
                  Row: {
                    "allow_teen_accounts": boolean,"half_done_pct": number,"household_id": string,"incomplete_pct": number,"max_away_weeks_per_month": number | null,"max_busy_weeks_per_month": number | null,"penalty_enabled": boolean,"priority_incomplete_pct": number,"unlock_mode": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_teen_accounts"?: boolean,"half_done_pct"?: number,"household_id": string,"incomplete_pct"?: number,"max_away_weeks_per_month"?: number | null,"max_busy_weeks_per_month"?: number | null,"penalty_enabled"?: boolean,"priority_incomplete_pct"?: number,"unlock_mode"?: string
                  }
                  Update: {
                    "allow_teen_accounts"?: boolean,"half_done_pct"?: number,"household_id"?: string,"incomplete_pct"?: number,"max_away_weeks_per_month"?: number | null,"max_busy_weeks_per_month"?: number | null,"penalty_enabled"?: boolean,"priority_incomplete_pct"?: number,"unlock_mode"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "household_rules_household_id_fkey"
      columns: ["household_id"]
isOneToOne: true
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"households": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"review_deadline_offset": string,"review_dow": number,"template": Database["public"]['Enums']["household_template"],"timezone": string,"week_start_dow": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"review_deadline_offset"?: string,"review_dow"?: number,"template": Database["public"]['Enums']["household_template"],"timezone"?: string,"week_start_dow"?: number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"review_deadline_offset"?: string,"review_dow"?: number,"template"?: Database["public"]['Enums']["household_template"],"timezone"?: string,"week_start_dow"?: number
                  }
                  Relationships: [
                    
                  ]
                },"invitations": {
                  Row: {
                    "code": string,"created_at": string,"created_by": string | null,"expires_at": string,"household_id": string,"id": string,"max_uses": number,"role": Database["public"]['Enums']["member_role"],"target_member_id": string | null,"uses": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"created_at"?: string,"created_by"?: string | null,"expires_at"?: string,"household_id": string,"id"?: string,"max_uses"?: number,"role": Database["public"]['Enums']["member_role"],"target_member_id"?: string | null,"uses"?: number
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"created_by"?: string | null,"expires_at"?: string,"household_id"?: string,"id"?: string,"max_uses"?: number,"role"?: Database["public"]['Enums']["member_role"],"target_member_id"?: string | null,"uses"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_target_member_id_fkey"
      columns: ["target_member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"member_balances": {
                  Row: {
                    "balance": number,"member_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "balance"?: number,"member_id": string,"updated_at"?: string
                  }
                  Update: {
                    "balance"?: number,"member_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_balances_member_id_fkey"
      columns: ["member_id"]
isOneToOne: true
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"member_pins": {
                  Row: {
                    "failed_attempts": number,"locked_until": string | null,"member_id": string,"pin_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "failed_attempts"?: number,"locked_until"?: string | null,"member_id": string,"pin_hash": string
                  }
                  Update: {
                    "failed_attempts"?: number,"locked_until"?: string | null,"member_id"?: string,"pin_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_pins_member_id_fkey"
      columns: ["member_id"]
isOneToOne: true
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"member_streaks": {
                  Row: {
                    "best_weeks": number,"current_weeks": number,"last_counted_week_id": string | null,"member_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "best_weeks"?: number,"current_weeks"?: number,"last_counted_week_id"?: string | null,"member_id": string
                  }
                  Update: {
                    "best_weeks"?: number,"current_weeks"?: number,"last_counted_week_id"?: string | null,"member_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_streaks_last_counted_week_id_fkey"
      columns: ["last_counted_week_id"]
isOneToOne: false
      referencedRelation: "weeks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_streaks_member_id_fkey"
      columns: ["member_id"]
isOneToOne: true
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"member_validators": {
                  Row: {
                    "member_id": string,"validator_member_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "member_id": string,"validator_member_id": string
                  }
                  Update: {
                    "member_id"?: string,"validator_member_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_validators_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_validators_validator_member_id_fkey"
      columns: ["validator_member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"member_week_modes": {
                  Row: {
                    "created_at": string,"member_id": string,"mode": Database["public"]['Enums']["availability_mode"],"set_by": string | null,"week_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"member_id": string,"mode": Database["public"]['Enums']["availability_mode"],"set_by"?: string | null,"week_id": string
                  }
                  Update: {
                    "created_at"?: string,"member_id"?: string,"mode"?: Database["public"]['Enums']["availability_mode"],"set_by"?: string | null,"week_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_week_modes_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_week_modes_set_by_fkey"
      columns: ["set_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_week_modes_week_id_fkey"
      columns: ["week_id"]
isOneToOne: false
      referencedRelation: "weeks"
      referencedColumns: ["id"]
    }
                  ]
                },"members": {
                  Row: {
                    "analytics_enabled": boolean,"avatar": string | null,"birth_year": number | null,"color": string | null,"created_at": string,"display_name": string,"household_id": string,"id": string,"removed_at": string | null,"role": Database["public"]['Enums']["member_role"],"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "analytics_enabled"?: boolean,"avatar"?: string | null,"birth_year"?: number | null,"color"?: string | null,"created_at"?: string,"display_name": string,"household_id": string,"id"?: string,"removed_at"?: string | null,"role": Database["public"]['Enums']["member_role"],"user_id"?: string | null
                  }
                  Update: {
                    "analytics_enabled"?: boolean,"avatar"?: string | null,"birth_year"?: number | null,"color"?: string | null,"created_at"?: string,"display_name"?: string,"household_id"?: string,"id"?: string,"removed_at"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "members_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications_outbox": {
                  Row: {
                    "attempts": number,"body": string,"created_at": string,"data": NonNullable<Json>,"dedupe_key": string | null,"id": string,"kind": string,"sent_at": string | null,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"body": string,"created_at"?: string,"data"?: NonNullable<Json>,"dedupe_key"?: string | null,"id"?: string,"kind": string,"sent_at"?: string | null,"title": string,"user_id": string
                  }
                  Update: {
                    "attempts"?: number,"body"?: string,"created_at"?: string,"data"?: NonNullable<Json>,"dedupe_key"?: string | null,"id"?: string,"kind"?: string,"sent_at"?: string | null,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"point_ledger": {
                  Row: {
                    "applied_amount": number,"created_at": string,"household_id": string,"id": string,"idempotency_key": string,"kind": Database["public"]['Enums']["ledger_kind"],"member_id": string,"raw_amount": number,"reference_id": string | null,"week_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "applied_amount": number,"created_at"?: string,"household_id": string,"id"?: string,"idempotency_key": string,"kind": Database["public"]['Enums']["ledger_kind"],"member_id": string,"raw_amount": number,"reference_id"?: string | null,"week_id"?: string | null
                  }
                  Update: {
                    "applied_amount"?: number,"created_at"?: string,"household_id"?: string,"id"?: string,"idempotency_key"?: string,"kind"?: Database["public"]['Enums']["ledger_kind"],"member_id"?: string,"raw_amount"?: number,"reference_id"?: string | null,"week_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "point_ledger_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "point_ledger_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "point_ledger_week_id_fkey"
      columns: ["week_id"]
isOneToOne: false
      referencedRelation: "weeks"
      referencedColumns: ["id"]
    }
                  ]
                },"processed_client_actions": {
                  Row: {
                    "client_id": string,"created_at": string,"result_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"result_id"?: string | null,"user_id": string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"result_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_tokens": {
                  Row: {
                    "created_at": string,"last_seen_at": string,"platform": string,"token": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"last_seen_at"?: string,"platform": string,"token": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"last_seen_at"?: string,"platform"?: string,"token"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"rewards": {
                  Row: {
                    "active": boolean,"audience": Database["public"]['Enums']["reward_audience"],"category": string | null,"cost": number,"created_at": string,"household_id": string,"icon": string | null,"id": string,"is_shared": boolean,"limit_period": string | null,"name": string,"unlock_requires": string,"unlock_scope": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"audience"?: Database["public"]['Enums']["reward_audience"],"category"?: string | null,"cost": number,"created_at"?: string,"household_id": string,"icon"?: string | null,"id"?: string,"is_shared"?: boolean,"limit_period"?: string | null,"name": string,"unlock_requires"?: string,"unlock_scope"?: string
                  }
                  Update: {
                    "active"?: boolean,"audience"?: Database["public"]['Enums']["reward_audience"],"category"?: string | null,"cost"?: number,"created_at"?: string,"household_id"?: string,"icon"?: string | null,"id"?: string,"is_shared"?: boolean,"limit_period"?: string | null,"name"?: string,"unlock_requires"?: string,"unlock_scope"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rewards_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"streak_bonus_tiers": {
                  Row: {
                    "bonus_pct": number,"household_id": string,"weeks": number
                  }
                  ComputedFields: never
                  Insert: {
                    "bonus_pct": number,"household_id": string,"weeks": number
                  }
                  Update: {
                    "bonus_pct"?: number,"household_id"?: string,"weeks"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "streak_bonus_tiers_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"task_participants": {
                  Row: {
                    "member_id": string,"quota_override": number | null,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "member_id": string,"quota_override"?: number | null,"task_id": string
                  }
                  Update: {
                    "member_id"?: string,"quota_override"?: number | null,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_participants_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_participants_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"task_swaps": {
                  Row: {
                    "created_at": string,"from_assignment_id": string,"id": string,"proposed_by": string | null,"responded_by": string | null,"status": Database["public"]['Enums']["swap_status"],"to_assignment_id": string,"week_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"from_assignment_id": string,"id"?: string,"proposed_by"?: string | null,"responded_by"?: string | null,"status"?: Database["public"]['Enums']["swap_status"],"to_assignment_id": string,"week_id": string
                  }
                  Update: {
                    "created_at"?: string,"from_assignment_id"?: string,"id"?: string,"proposed_by"?: string | null,"responded_by"?: string | null,"status"?: Database["public"]['Enums']["swap_status"],"to_assignment_id"?: string,"week_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_swaps_from_assignment_id_fkey"
      columns: ["from_assignment_id"]
isOneToOne: false
      referencedRelation: "week_assignments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_swaps_proposed_by_fkey"
      columns: ["proposed_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_swaps_responded_by_fkey"
      columns: ["responded_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_swaps_to_assignment_id_fkey"
      columns: ["to_assignment_id"]
isOneToOne: false
      referencedRelation: "week_assignments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_swaps_week_id_fkey"
      columns: ["week_id"]
isOneToOne: false
      referencedRelation: "weeks"
      referencedColumns: ["id"]
    }
                  ]
                },"tasks": {
                  Row: {
                    "active": boolean,"cadence": string,"category": string | null,"created_at": string,"default_member_id": string | null,"effort": Database["public"]['Enums']["task_effort"],"household_id": string,"icon": string | null,"id": string,"is_optional": boolean,"is_priority": boolean,"kind": Database["public"]['Enums']["task_kind"],"max_per_week": number | null,"name": string,"points_per_time": number,"rotation_enabled": boolean,"weekly_quantity": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"cadence"?: string,"category"?: string | null,"created_at"?: string,"default_member_id"?: string | null,"effort"?: Database["public"]['Enums']["task_effort"],"household_id": string,"icon"?: string | null,"id"?: string,"is_optional"?: boolean,"is_priority"?: boolean,"kind": Database["public"]['Enums']["task_kind"],"max_per_week"?: number | null,"name": string,"points_per_time": number,"rotation_enabled"?: boolean,"weekly_quantity"?: number | null
                  }
                  Update: {
                    "active"?: boolean,"cadence"?: string,"category"?: string | null,"created_at"?: string,"default_member_id"?: string | null,"effort"?: Database["public"]['Enums']["task_effort"],"household_id"?: string,"icon"?: string | null,"id"?: string,"is_optional"?: boolean,"is_priority"?: boolean,"kind"?: Database["public"]['Enums']["task_kind"],"max_per_week"?: number | null,"name"?: string,"points_per_time"?: number,"rotation_enabled"?: boolean,"weekly_quantity"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_default_member_id_fkey"
      columns: ["default_member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"vouchers": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"cost_snapshot": number,"created_at": string,"household_id": string,"id": string,"requested_by": string,"reward_id": string,"status": Database["public"]['Enums']["voucher_status"],"used_at": string | null,"_voucher_reviewer": string | null
                  }
                  ComputedFields: "_voucher_reviewer"
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"cost_snapshot": number,"created_at"?: string,"household_id": string,"id"?: string,"requested_by": string,"reward_id": string,"status"?: Database["public"]['Enums']["voucher_status"],"used_at"?: string | null
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"cost_snapshot"?: number,"created_at"?: string,"household_id"?: string,"id"?: string,"requested_by"?: string,"reward_id"?: string,"status"?: Database["public"]['Enums']["voucher_status"],"used_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "vouchers_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vouchers_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vouchers_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vouchers_reward_id_fkey"
      columns: ["reward_id"]
isOneToOne: false
      referencedRelation: "rewards"
      referencedColumns: ["id"]
    }
                  ]
                },"week_assignments": {
                  Row: {
                    "cadence_snapshot": string,"completed_times": number,"half_done_times": number,"id": string,"member_id": string,"optional_snapshot": boolean,"points_snapshot": number,"priority_snapshot": boolean,"quota": number,"review_comment": string | null,"self_done_count": number,"source": Database["public"]['Enums']["assignment_source"],"task_id": string,"week_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cadence_snapshot"?: string,"completed_times": number,"half_done_times"?: number,"id"?: string,"member_id": string,"optional_snapshot"?: boolean,"points_snapshot": number,"priority_snapshot"?: boolean,"quota": number,"review_comment"?: string | null,"self_done_count"?: number,"source": Database["public"]['Enums']["assignment_source"],"task_id": string,"week_id": string
                  }
                  Update: {
                    "cadence_snapshot"?: string,"completed_times"?: number,"half_done_times"?: number,"id"?: string,"member_id"?: string,"optional_snapshot"?: boolean,"points_snapshot"?: number,"priority_snapshot"?: boolean,"quota"?: number,"review_comment"?: string | null,"self_done_count"?: number,"source"?: Database["public"]['Enums']["assignment_source"],"task_id"?: string,"week_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "week_assignments_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "week_assignments_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "week_assignments_week_id_fkey"
      columns: ["week_id"]
isOneToOne: false
      referencedRelation: "weeks"
      referencedColumns: ["id"]
    }
                  ]
                },"week_reviews": {
                  Row: {
                    "confirmed_at": string | null,"id": string,"member_id": string,"reviewed_by": string | null,"status": Database["public"]['Enums']["review_status"],"week_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "confirmed_at"?: string | null,"id"?: string,"member_id": string,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["review_status"],"week_id": string
                  }
                  Update: {
                    "confirmed_at"?: string | null,"id"?: string,"member_id"?: string,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["review_status"],"week_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "week_reviews_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "week_reviews_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "week_reviews_week_id_fkey"
      columns: ["week_id"]
isOneToOne: false
      referencedRelation: "weeks"
      referencedColumns: ["id"]
    }
                  ]
                },"weeks": {
                  Row: {
                    "closed_at": string | null,"closed_reason": Database["public"]['Enums']["week_close_reason"] | null,"end_date": string,"household_id": string,"id": string,"start_date": string,"status": Database["public"]['Enums']["week_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"closed_reason"?: Database["public"]['Enums']["week_close_reason"] | null,"end_date": string,"household_id": string,"id"?: string,"start_date": string,"status"?: Database["public"]['Enums']["week_status"]
                  }
                  Update: {
                    "closed_at"?: string | null,"closed_reason"?: Database["public"]['Enums']["week_close_reason"] | null,"end_date"?: string,"household_id"?: string,"id"?: string,"start_date"?: string,"status"?: Database["public"]['Enums']["week_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "weeks_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "_generate_week":
{ Args: { "p_household_id": string,"p_start": string }; Returns: string
                           },
"_household_adult_users":
{ Args: { "p_except_user"?: string,"p_household_id": string }; Returns: (string)[]
                           },
"_load_default_catalog":
{ Args: { "p_household_id": string }; Returns: number
                           },
"_lock_message":
{ Args: { "p_reason": string,"p_who": string }; Returns: string
                           },
"_member_week_settled":
{ Args: { "p_member_id": string,"p_week_id": string }; Returns: boolean
                           },
"_notify":
{ Args: { "p_body": string,"p_data"?: Json,"p_dedupe"?: string,"p_kind": string,"p_title": string,"p_user_ids": (string)[] }; Returns: undefined
                           },
"_obligation_gap":
{ Args: { "p_member_id": string,"p_period": string }; Returns: number
                           },
"_redistribute_member":
{ Args: { "p_member_id": string,"p_week_id": string }; Returns: undefined
                           },
"_reward_lock":
{ Args: { "p_member_id": string,"p_reward_id": string }; Returns: {
              "missing": number,"reason": string,"who": string
            }[]
                           },
"_voucher_reviewer":
{ Args: { "p_voucher": Omit<Database["public"]['Tables']["vouchers"]['Row'], Database["public"]['Tables']["vouchers"]['ComputedFields']> }; Returns: string
                           },
"accept_invitation":
{ Args: { "p_code": string,"p_display_name"?: string }; Returns: string
                           },
"apply_ledger_entry":
{ Args: { "p_household_id": string,"p_idempotency_key": string,"p_kind": Database["public"]['Enums']["ledger_kind"],"p_member_id": string,"p_raw_amount": number,"p_reference_id": string,"p_week_id": string }; Returns: number
                           },
"approve_voucher":
{ Args: { "p_voucher_id": string }; Returns: undefined
                           },
"can_act_as":
{ Args: { "p_member_id": string }; Returns: boolean
                           },
"cancel_voucher":
{ Args: { "p_voucher_id": string }; Returns: undefined
                           },
"close_due_weeks":
{ Args: { "p_now"?: string }; Returns: undefined
                           },
"compute_member_week":
{ Args: { "p_half_pct": number,"p_incomplete_pct": number,"p_lines": Json,"p_mode": Database["public"]['Enums']["availability_mode"],"p_penalty_enabled": boolean,"p_priority_pct": number,"p_streak_before": number,"p_tiers": Json }; Returns: Json
                           },
"confirm_review":
{ Args: { "p_exceptions"?: Json,"p_review_id": string }; Returns: undefined
                           },
"create_household":
{ Args: { "p_display_name"?: string,"p_name": string,"p_template": Database["public"]['Enums']["household_template"],"p_timezone"?: string,"p_with_defaults"?: boolean }; Returns: string
                           },
"current_member_in":
{ Args: { "p_household_id": string }; Returns: string
                           },
"delete_my_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"dispatch_notifications":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"finalize_review":
{ Args: { "p_early"?: boolean,"p_exceptions": Json,"p_review_id": string,"p_reviewer_id": string,"p_status": Database["public"]['Enums']["review_status"] }; Returns: undefined
                           },
"generate_invite_code":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"generate_week":
{ Args: { "p_household_id": string,"p_start_date": string }; Returns: string
                           },
"has_pin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"household_of_member":
{ Args: { "p_member_id": string }; Returns: string
                           },
"household_of_task":
{ Args: { "p_task_id": string }; Returns: string
                           },
"household_of_week":
{ Args: { "p_week_id": string }; Returns: string
                           },
"is_admin_of":
{ Args: { "p_household_id": string }; Returns: boolean
                           },
"is_member_of":
{ Args: { "p_household_id": string }; Returns: boolean
                           },
"is_validator_of":
{ Args: { "p_member_id": string }; Returns: boolean
                           },
"load_default_catalog":
{ Args: { "p_household_id": string }; Returns: number
                           },
"member_role_in":
{ Args: { "p_household_id": string }; Returns: Database["public"]['Enums']["member_role"]
                           },
"propose_swap":
{ Args: { "p_from_assignment_id": string,"p_to_assignment_id": string }; Returns: string
                           },
"queue_midweek_reminders":
{ Args: { "p_now"?: string }; Returns: number
                           },
"register_push_token":
{ Args: { "p_platform": string,"p_token": string }; Returns: undefined
                           },
"reject_voucher":
{ Args: { "p_voucher_id": string }; Returns: undefined
                           },
"remove_member":
{ Args: { "p_member_id": string }; Returns: undefined
                           },
"request_voucher":
{ Args: { "p_client_id"?: string,"p_member_id"?: string,"p_reward_id": string }; Returns: string
                           },
"respond_swap":
{ Args: { "p_accept": boolean,"p_swap_id": string }; Returns: undefined
                           },
"review_member_now":
{ Args: { "p_exceptions"?: Json,"p_member_id": string,"p_week_id": string }; Returns: undefined
                           },
"reward_availability":
{ Args: { "p_member_id": string }; Returns: {
              "missing": number,"reason": string,"reward_id": string,"who": string
            }[]
                           },
"set_availability":
{ Args: { "p_member_id": string,"p_mode": Database["public"]['Enums']["availability_mode"],"p_week_id": string }; Returns: undefined
                           },
"set_my_analytics":
{ Args: { "p_enabled": boolean }; Returns: undefined
                           },
"set_pin":
{ Args: { "p_pin": string }; Returns: undefined
                           },
"take_free_task":
{ Args: { "p_client_id"?: string,"p_member_id"?: string,"p_task_id": string,"p_times"?: number }; Returns: string
                           },
"unregister_push_token":
{ Args: { "p_token": string }; Returns: undefined
                           },
"use_voucher":
{ Args: { "p_voucher_id": string }; Returns: undefined
                           },
"verify_notifications_secret":
{ Args: { "p_secret": string }; Returns: boolean
                           },
"verify_pin":
{ Args: { "p_member_id": string,"p_pin": string }; Returns: boolean
                           }
          }
          Enums: {
            "assignment_source": "assigned"|"shared_quota"|"free_taken","availability_mode": "busy"|"away","household_template": "couple"|"family_young_kids"|"family_teens","ledger_kind": "task"|"penalty"|"streak_bonus"|"redemption"|"adjustment","member_role": "admin"|"adult"|"teen"|"child","review_status": "pending"|"confirmed"|"auto_closed","reward_audience": "all"|"adults"|"minors","swap_status": "pending"|"accepted"|"rejected"|"cancelled","task_effort": "low"|"medium"|"high"|"very_high","task_kind": "assigned"|"shared"|"free","voucher_status": "requested"|"approved"|"rejected"|"used"|"cancelled","week_close_reason": "review"|"auto","week_status": "open"|"in_review"|"closed"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "assignment_source": ["assigned", "shared_quota", "free_taken"],"availability_mode": ["busy", "away"],"household_template": ["couple", "family_young_kids", "family_teens"],"ledger_kind": ["task", "penalty", "streak_bonus", "redemption", "adjustment"],"member_role": ["admin", "adult", "teen", "child"],"review_status": ["pending", "confirmed", "auto_closed"],"reward_audience": ["all", "adults", "minors"],"swap_status": ["pending", "accepted", "rejected", "cancelled"],"task_effort": ["low", "medium", "high", "very_high"],"task_kind": ["assigned", "shared", "free"],"voucher_status": ["requested", "approved", "rejected", "used", "cancelled"],"week_close_reason": ["review", "auto"],"week_status": ["open", "in_review", "closed"]
          }
        }
} as const
