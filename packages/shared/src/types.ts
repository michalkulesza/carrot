import type { RecipeTaxonomy } from "./taxonomy/types";

export const UNITS = [
  "ml",
  "l",
  "tsp",
  "tbsp",
  "cup",
  "cl",
  "g",
  "kg",
  "oz",
  "lb",
  "clove",
  "leaf",
  "sheet",
  "slice",
  "can",
  "bunch",
  "pinch",
  "sprig",
  "handful",
  "piece",
] as const;

export type Unit = (typeof UNITS)[number];

export const SHOPPING_CATEGORIES = [
  "produce",
  "pantry",
  "dairy_eggs",
  "meat_seafood",
  "frozen",
  "other",
] as const;

export type ShoppingCategory = (typeof SHOPPING_CATEGORIES)[number];

export const DEFAULT_SHOPPING_CATEGORIES: ShoppingCategory[] = [
  ...SHOPPING_CATEGORIES,
];

export type IngredientLinkKind = 'recipe' | 'external';

export interface ShoppingListItemInput {
  id: string;
  text: string;
  category: ShoppingCategory;
}

export interface BuyAgainSuggestion {
  name: string;
  category: ShoppingCategory;
  count: number;
}

export type ShoppingCategoryOrders = Partial<
  Record<ShoppingCategory, string[]>
>;

export const isShoppingCategory = (value: string): value is ShoppingCategory =>
  SHOPPING_CATEGORIES.includes(value as ShoppingCategory);

export const normalizeShoppingCategories = (
  categories: readonly ShoppingCategory[] | null | undefined,
): ShoppingCategory[] => {
  const enabled = new Set(categories);
  return SHOPPING_CATEGORIES.filter(
    (category) => category === "other" || enabled.has(category),
  );
};

export const displayedShoppingCategory = (
  category: ShoppingCategory,
  enabledCategories: readonly ShoppingCategory[],
): ShoppingCategory =>
  enabledCategories.includes(category) ? category : "other";

// Items shown under 'other' because their category is disabled keep that category; anything moved in from an enabled aisle becomes 'other'.
export const destinationShoppingCategory = (
  itemCategory: ShoppingCategory,
  aisle: ShoppingCategory,
  enabledCategories: readonly ShoppingCategory[],
): ShoppingCategory =>
  aisle === "other" && !enabledCategories.includes(itemCategory)
    ? itemCategory
    : aisle;

export interface AllergenFlag {
  allergen: string | null;
  allergens?: string[] | null;
  checked_text?: string | null;
  substitute: string | null;
  substitute_applied: boolean;
  original_display: string | null;
  original_values?: Record<string, string> | null;
  original_conversions?: Partial<Record<IngredientConversionField, IngredientConversion | null>> | null;
  linked_allergens?: string[] | null;
  ingredient_name?: string | null;
}

export interface Ingredient {
  qty: string | null;
  unit: Unit | null;
  name: string;
  shopping_list_value?: string | null;
  shopping_list_category?: ShoppingCategory | null;
  allergens?: string[] | null;
  substitute?: string | null;
}

export type UnitSystem = 'metric' | 'imperial' | 'original';

export type IngredientConversionField = 'metric_ingredient_conversions' | 'imperial_ingredient_conversions';

export type IngredientConversionKind = 'weight' | 'volume' | 'density' | 'length';

export type IngredientConversionSource = 'recipe' | 'converter';

export interface IngredientConversion {
  original_qty: number;
  original_unit: string;
  converted_qty: number;
  // Upper ends, only present when the line is a range ("3-4 cups"); the plain fields then hold the low end.
  original_qty_max?: number;
  converted_qty_max?: number;
  converted_unit: string;
  kind: IngredientConversionKind;
  cup_ml: number | null;
  // 'recipe': the amount came from the author's own bracket ("1/2 cup (60ml)"); 'converter': computed by Carrot.
  // Missing on conversions stored before stated equivalents existed (treated as 'converter').
  source?: IngredientConversionSource;
}

// The metric amount a recipe states for ONE source unit of an ingredient, e.g. { per_unit: 'cup', amount: 120, unit: 'ml' }.
export interface StatedEquivalent {
  per_unit: string;
  amount: number;
  unit: 'ml' | 'g';
}

export interface UnitPreviewRequest {
  line: string;
  source_url?: string | null;
  resolve?: boolean;
  stated_equivalent?: StatedEquivalent | null;
}

export type UnitPreviewStatus = 'converted' | 'unchanged' | 'pending' | 'failed';

export interface UnitPreviewVariant {
  line: string;
  conversion: IngredientConversion | null;
}

export interface UnitPreviewResponse {
  status: UnitPreviewStatus;
  metric: UnitPreviewVariant | null;
  imperial: UnitPreviewVariant | null;
  // The line as the original-units reader sees it, with the "≈" chip for a stated equivalent.
  original?: UnitPreviewVariant | null;
}

export interface RecipeComponent {
  role: string;
  name: string | null;
  yield_note: string | null;
  ingredients: Ingredient[];
  steps: string[];
  metric_ingredients: string[];
  imperial_ingredients: string[];
  metric_steps: string[];
  imperial_steps: string[];
  metric_ingredient_conversions?: (IngredientConversion | null)[] | null;
  imperial_ingredient_conversions?: (IngredientConversion | null)[] | null;
  original_ingredient_conversions?: (IngredientConversion | null)[] | null;
  stated_equivalents?: (StatedEquivalent | null)[] | null;
  shopping_list_categories?: ShoppingCategory[] | null;
  step_ingredient_line?: (number | null)[] | null;
  step_ingredient_component?: (number | null)[] | null;
  ingredient_links?: (string | null)[];
  linked_recipe_ids?: (string | null)[];
  ingredient_link_kinds?: (IngredientLinkKind | null)[];
  ingredient_evidence?: { references?: unknown[]; links?: unknown[] }[];
  step_evidence?: { references?: unknown[] }[];
  name_evidence?: unknown[];
  title_evidence?: unknown[];
}

export interface RecipeGroup {
  title: string | null;
  servings: number | null;
  total_time_minutes: number | null;
  kcal_per_serving: number | null;
  protein_per_serving: number | null;
  fat_per_serving: number | null;
  carbs_per_serving: number | null;
  taxonomy?: RecipeTaxonomy;
  components: RecipeComponent[];
}

export interface ImportMetadata {
  creator_handle: string | null;
  thumbnail_url: string | null;
  source_url: string;
}

export type ImportStage = "description" | "link" | "transcript" | "failed";

export interface ImportResult {
  stage: ImportStage;
  recipe: RecipeGroup | null;
  metadata: ImportMetadata;
  error: string | null;
}

export interface StageEvent {
  key: string;
  label: string;
}

export interface LinkedRecipeImportResult {
  recipe_id: string | null;
  job_id: string | null;
}

export type ImportJobKind = "url" | "text" | "image";
export type ImportJobStatus =
  | "pending"
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled";
export type ImportFailureCode =
  | "extraction_failed"
  | "user_action_required"
  | "invalid_input"
  | "household_access_changed"
  | "retries_exhausted"
  | "unexpected"
  | "unsupported_source"
  | "unsupported_language"
  | "language_undetermined"
  | "no_recipe_content"
  | "ambiguous_recipe"
  | "unreadable_content"
  | "source_fetch_failed"
  | "source_blocked"
  | "egress_unavailable"
  | "transcription_failed"
  | "model_timeout"
  | "model_rate_limited"
  | "invalid_model_response"
  | "duplicate_recipe"
  | "unknown_error";

export type RecipeIssueCode = "MISSING_INGREDIENTS" | "MISSING_INSTRUCTIONS";
export type ValueProvenanceStatus = "source" | "ai" | "user" | "unknown";
export interface ValueProvenance {
  status: ValueProvenanceStatus;
}

export type ImportEntryPoint = "app" | "share_extension" | "web";

export interface ImportJobEnqueue {
  kind: ImportJobKind;
  input: Record<string, string>;
  model?: string;
  idempotency_key: string;
  entry_point?: ImportEntryPoint;
}

export type ImportProgressStep =
  | "fetching"
  | "reading"
  | "extracting"
  | "enriching"
  | "saving"
  | "linking";

export interface ImportJob {
  id: string;
  status: ImportJobStatus;
  kind: ImportJobKind;
  source_url: string | null;
  household_id: string | null;
  created_by_user_id: string;
  created_by_name: string | null;
  result_recipe_id: string | null;
  duplicate_recipe_id: string | null;
  failure_code: ImportFailureCode | null;
  failure_stage: string | null;
  outcome: "complete" | "incomplete" | "failed" | null;
  retry_count: number;
  next_attempt_at: string | null;
  device_capture_eligible: boolean;
  progress_step: ImportProgressStep | null;
  progress_step_index: number | null;
  progress_step_count: number | null;
  created_at: string;
  updated_at: string;
}

export interface CapturedHtmlPayload {
  html: string;
  final_url: string;
}

export type ImportJobOut = ImportJob;

export interface ImportJobsSnapshot {
  jobs: ImportJob[];
}

export interface AllergenRecheckStatus {
  total: number;
  pending: number;
  running: number;
  failed: number;
  completed: number;
  done: boolean;
}

export interface ImportJobEvent {
  id: number;
  type:
    | "import_job.created"
    | "import_job.running"
    | "import_job.retry_scheduled"
    | "import_job.succeeded"
    | "import_job.failed"
    | "import_job.cancelled"
    | "import_job.dismissed";
  job: ImportJob;
}

export interface SaveComponent {
  name: string;
  yield_note: string;
  ingredients: string[];
  shopping_list_ingredients?: string[] | null;
  shopping_list_categories?: ShoppingCategory[] | null;
  steps: string[];
  metric_ingredients?: string[] | null;
  imperial_ingredients?: string[] | null;
  metric_steps?: string[] | null;
  imperial_steps?: string[] | null;
  metric_ingredient_conversions?: (IngredientConversion | null)[] | null;
  imperial_ingredient_conversions?: (IngredientConversion | null)[] | null;
  original_ingredient_conversions?: (IngredientConversion | null)[] | null;
  stated_equivalents?: (StatedEquivalent | null)[] | null;
  ingredient_flags?: AllergenFlag[];
  step_ingredient_line?: (number | null)[] | null;
  step_ingredient_component?: (number | null)[] | null;
  ingredient_links?: (string | null)[];
  linked_recipe_ids?: (string | null)[];
  ingredient_link_kinds?: (IngredientLinkKind | null)[];
  ingredient_evidence?: { references?: unknown[]; links?: unknown[] }[];
  step_evidence?: { references?: unknown[] }[];
  name_evidence?: unknown[];
}

export interface RecipeSaveRequest {
  title: string;
  servings: number | null;
  total_time_minutes: number | null;
  kcal_per_serving: number | null;
  protein_per_serving: number | null;
  fat_per_serving: number | null;
  carbs_per_serving: number | null;
  thumbnail_url: string | null;
  creator_handle: string | null;
  source_url: string | null;
  notes?: string | null;
  components: SaveComponent[];
  taxonomy?: RecipeTaxonomy;
  expected_edit_version?: number;
}

export interface RecipeOut {
  id: string;
  title: string;
  source_title: string | null;
  servings: number | null;
  total_time_minutes: number | null;
  kcal_per_serving: number | null;
  protein_per_serving: number | null;
  fat_per_serving: number | null;
  carbs_per_serving: number | null;
  thumbnail_url: string | null;
  creator_handle: string | null;
  source_url: string | null;
  notes: string | null;
  source_notes?: string | null;
  issue_codes: RecipeIssueCode[];
  nutrition_provenance: Partial<
    Record<
      | "kcal_per_serving"
      | "protein_per_serving"
      | "fat_per_serving"
      | "carbs_per_serving",
      ValueProvenance
    >
  >;
  nutrition_status: "complete" | "incomplete" | "unknown";
  total_time_provenance: ValueProvenance;
  allergen_status: "analyzed" | "uncertain" | "unknown" | "checking";
  overview: string | null;
  title_evidence?: unknown[];
  components: SaveComponent[];
  created_at: string;
  updated_at: string;
  taxonomy: RecipeTaxonomy;
  household_ids: string[];
  author_id: string | null;
  added_by: string | null;
  is_favourite: boolean;
  edit_version: number;
}

export interface RecipeSourceEvidence {
  schema_version: number;
  evidence: {
    id: string;
    kind: string;
    source_url: string;
    text: string;
    language: { code: string | null; confidence: number | null };
    author_verified?: boolean | null;
  }[];
  trace: {
    stage: string;
    event: string;
    detail?: string | null;
    evidence_ids: string[];
  }[];
}

export interface PublicRecipeOut {
  title: string;
  servings: number | null;
  total_time_minutes: number | null;
  total_time_provenance: ValueProvenance;
  kcal_per_serving: number | null;
  protein_per_serving: number | null;
  fat_per_serving: number | null;
  carbs_per_serving: number | null;
  nutrition_provenance: RecipeOut["nutrition_provenance"];
  nutrition_status: RecipeOut["nutrition_status"];
  allergen_status: RecipeOut["allergen_status"];
  overview: string | null;
  source_notes?: string | null;
  thumbnail_url: string | null;
  /** Signed /api/proxy/image path that works without a session; null when the thumbnail needs no proxy. */
  thumbnail_proxy_url?: string | null;
  source_url: string | null;
  components: SaveComponent[];
  taxonomy: RecipeTaxonomy;
}

export interface RecipePublicShare {
  url: string;
  expires_at: string;
}

export interface RecipeStats {
  total_recipes: number;
  total_ingredients: number;
  avg_kcal: number | null;
  with_kcal: number;
  avg_protein: number | null;
  with_protein: number;
  avg_fat: number | null;
  with_fat: number;
  avg_carbs: number | null;
  with_carbs: number;
}

export type CookCounts = Record<string, number>

export const INSIGHT_PERIODS = ['7d', '30d', '3m', '6m', '12m'] as const
export type InsightPeriod = (typeof INSIGHT_PERIODS)[number]
export const DEFAULT_INSIGHT_PERIOD: InsightPeriod = '30d'

export interface InsightCount {
  slug: string
  count: number
}

export interface InsightPeriodStats {
  days_total: number
  days_planned: number
  different_dishes: number
  takeaways: number
  /** One char per day, oldest to today: r = recipe, q = quick meal, n = nothing. */
  strip: string | null
  protein: InsightCount[]
  carb: InsightCount[]
}

export interface MealPlanInsights {
  periods: Record<InsightPeriod, InsightPeriodStats>
}

export type RecipePlannedDays = Record<string, number>

export interface MealPlanEntry {
  id: string;
  date: string; // "YYYY-MM-DD"
  recipe: RecipeOut | null;
  text: string | null;
  /** ISO timestamp set when the household ticked "got everything for this dish"; null/absent otherwise. */
  shopped_at?: string | null;
}

export type MealPlanItemInput = { recipeId: string; recipe?: RecipeOut } | { text: string };

export interface UserPreferences {
  week_start_day: number; // 0=Sun 1=Mon 6=Sat
  auto_substitute: boolean;
  personal_allergens: string[] | null;
  language: string;
  unit_system: UnitSystem;
  recipe_serving_overrides: Record<string, number>;
  dish_type_tile_overrides: Record<string, string>;
  shopping_categories: ShoppingCategory[];
  show_completed_shopping_items: boolean;
  analytics_consent: boolean | null;
  notify_household_activity: boolean;
  checks_queued?: number;
}

export interface HouseholdOut {
  id: string;
  name: string;
  color: string;
  created_at: string;
  allergens: string[] | null;
  invite_code: string;
  recipe_count: number;
  member_count: number;
  checks_queued?: number;
}

export type HouseholdRole = "admin" | "member";

export interface MemberOut {
  user_id: string;
  email: string;
  nickname: string | null;
  joined_at: string;
  role: HouseholdRole;
}

export interface InvitationOut {
  id: string;
  household_id: string;
  household_name: string;
  invited_by_email: string;
  invited_by_nickname: string | null;
  created_at: string;
}

export interface AuthUser {
  id: string;
  email: string;
  nickname: string | null;
  is_active: boolean;
  is_verified: boolean;
  is_superuser: boolean;
  active_household_id: string | null;
  google_account: boolean;
  has_password: boolean;
  password_changed_at: string | null;
}

export interface ShoppingListItem {
  id: string;
  user_id: string;
  household_id: string | null;
  text: string;
  completed: boolean;
  category: ShoppingCategory;
  position: number;
  restore_before_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface PresenceUser {
  user_id: string;
  nickname: string;
  color: string;
  item_id: string | null;
}

export interface SubstituteRequest {
  component: number;
  line: number;
  avoid: string[];
}
