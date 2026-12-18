from __future__ import annotations

import uuid
from datetime import date as DateType, datetime, timezone
from enum import StrEnum
from typing import Annotated, Any, Literal

from pydantic import BaseModel, Field, StringConstraints, computed_field, field_validator, model_validator
from sqlalchemy import JSON, Boolean, CheckConstraint, Column, Date, Float, ForeignKey, Index, Integer, SmallInteger, String, DateTime, Table, Text, UniqueConstraint, func, text
from sqlalchemy.types import UserDefinedType
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID as PG_UUID

from api.database import Base
from api.safe_url import MAX_URL_LENGTH, HttpUrlStr
from api.taxonomy import LLMTaxonomy, RecipeTaxonomy
from api.services.stated_equivalents import valid_equivalent
from api.services.recipe_payloads import slim_components, slim_nutrition_provenance, slim_total_time_provenance


class Vector(UserDefinedType):
    cache_ok = True

    def __init__(self, dimensions: int) -> None:
        self.dimensions = dimensions

    def get_col_spec(self, **_: Any) -> str:
        return f"VECTOR({self.dimensions})"


# ── Request size limits ───────────────────────────────────────────────────────
# Generous caps: real data (checked against prod maxima) fits well under them. They exist so oversized
# input fails with a 422 instead of a DB error (500) or unbounded storage.
MAX_TITLE_LENGTH = 300
MAX_CREATOR_HANDLE_LENGTH = 50  # recipes.creator_handle is VARCHAR(50)
MAX_LONG_TEXT_LENGTH = 20_000  # overview / notes
MAX_COMPONENTS = 50
MAX_LINES_PER_COMPONENT = 500  # ingredients / steps per component
MAX_INGREDIENT_LENGTH = 1_000
MAX_STEP_LENGTH = 5_000
MAX_EVIDENCE_ENTRIES = 1_000
MAX_SHOPPING_ITEM_LENGTH = MAX_INGREDIENT_LENGTH  # items are added from recipe lines; typed items stop at 200 in the frontends
MAX_SHOPPING_ITEMS_PER_REQUEST = 500
MAX_HOUSEHOLD_NAME_LENGTH = 100  # households.name is VARCHAR(100)
MAX_NICKNAME_LENGTH = 50  # users.nickname is VARCHAR(50)

LineStr = Annotated[str, StringConstraints(max_length=MAX_INGREDIENT_LENGTH)]
StepStr = Annotated[str, StringConstraints(max_length=MAX_STEP_LENGTH)]
Evidence = Annotated[list[dict[str, Any]], Field(max_length=MAX_EVIDENCE_ENTRIES)]
PerLine = Field(max_length=MAX_LINES_PER_COMPONENT)


# ── Unit enum ─────────────────────────────────────────────────────────────────

class UnitEnum(StrEnum):
    ML = "ml"
    L = "l"
    TSP = "tsp"
    TBSP = "tbsp"
    CUP = "cup"
    CL = "cl"
    G = "g"
    KG = "kg"
    OZ = "oz"
    LB = "lb"
    CLOVE = "clove"
    LEAF = "leaf"
    SHEET = "sheet"
    SLICE = "slice"
    CAN = "can"
    BUNCH = "bunch"
    PINCH = "pinch"
    SPRIG = "sprig"
    HANDFUL = "handful"
    PIECE = "piece"


class ShoppingCategory(StrEnum):
    PRODUCE = "produce"
    PANTRY = "pantry"
    DAIRY_EGGS = "dairy_eggs"
    MEAT_SEAFOOD = "meat_seafood"
    FROZEN = "frozen"
    OTHER = "other"


DEFAULT_SHOPPING_CATEGORIES = tuple(ShoppingCategory)


# ── Allergen helpers ──────────────────────────────────────────────────────────

class AllergenFlag(BaseModel):
    allergen: str | None = None
    allergens: list[str] | None = None
    checked_text: str | None = None
    substitute: str | None = None
    substitute_applied: bool = False
    original_display: str | None = None
    original_values: dict[str, str] | None = None
    original_conversions: dict[str, dict[str, Any] | None] | None = None
    linked_allergens: list[str] | None = None


# ── Association tables ────────────────────────────────────────────────────────

user_recipe_favourites_table = Table(
    "user_recipe_favourites",
    Base.metadata,
    Column("user_id", PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("recipe_id", PG_UUID(as_uuid=True), ForeignKey("recipes.id", ondelete="CASCADE"), primary_key=True),
)

recipe_households_table = Table(
    "recipe_households",
    Base.metadata,
    Column("recipe_id", PG_UUID(as_uuid=True), ForeignKey("recipes.id", ondelete="CASCADE"), primary_key=True),
    Column("household_id", PG_UUID(as_uuid=True), ForeignKey("households.id", ondelete="CASCADE"), primary_key=True),
    Column("added_at", DateTime, default=datetime.utcnow, nullable=False),
    Index("ix_recipe_households_household_id", "household_id"),
)

recipe_related_recipes_table = Table(
    "recipe_related_recipes",
    Base.metadata,
    Column("recipe_id", PG_UUID(as_uuid=True), ForeignKey("recipes.id", ondelete="CASCADE"), primary_key=True),
    Column("related_recipe_id", PG_UUID(as_uuid=True), ForeignKey("recipes.id", ondelete="CASCADE"), primary_key=True),
    CheckConstraint("recipe_id < related_recipe_id", name="ck_recipe_related_recipes_order"),
    Index("ix_recipe_related_recipes_related_recipe_id", "related_recipe_id"),
)


# ── Household models ──────────────────────────────────────────────────────────

class Household(Base):
    __tablename__ = "households"

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    color: Mapped[str] = mapped_column(String(20), nullable=False, default="#6366f1")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    allergens: Mapped[list[str] | None] = mapped_column(JSONB, nullable=True)
    invite_code: Mapped[str] = mapped_column(String(8), unique=True, nullable=False)


class HouseholdMember(Base):
    __tablename__ = "household_members"

    household_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("households.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    joined_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    role: Mapped[str] = mapped_column(String(20), nullable=False, default="member")


class InvitationStatus(StrEnum):
    PENDING = "pending"
    ACCEPTED = "accepted"
    DECLINED = "declined"


class HouseholdInvitation(Base):
    __tablename__ = "household_invitations"

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    household_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("households.id", ondelete="CASCADE"), nullable=False
    )
    invited_user_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True
    )
    invited_email: Mapped[str | None] = mapped_column(String(320), nullable=True)
    invited_by_user_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False, default=InvitationStatus.PENDING)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class VerificationCode(Base):
    __tablename__ = "verification_codes"

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    code_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class PendingSignup(Base):
    __tablename__ = "pending_signups"

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(320), nullable=False, unique=True)
    code_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class AccountActionCode(Base):
    """Emailed 6-digit code that re-authenticates a sensitive account action (change email, set
    password, delete account). One live code per (user, purpose); target_email pins an email-change
    code to the address it was sent to."""

    __tablename__ = "account_action_codes"
    __table_args__ = (UniqueConstraint("user_id", "purpose", name="uq_account_action_codes_user_purpose"),)

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    purpose: Mapped[str] = mapped_column(String(32), nullable=False)
    target_email: Mapped[str | None] = mapped_column(String(320), nullable=True)
    code_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class PendingAppleLogin(Base):
    """An Apple login that matched no account, waiting for the person to choose between creating one
    and signing in to an existing one. One row per Apple ID; only the hash of the token is stored, and
    the Apple refresh token is encrypted with a key derived from that token (see
    services/apple_pending_logins)."""

    __tablename__ = "pending_apple_logins"

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    apple_sub: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    email: Mapped[str | None] = mapped_column(String(320), nullable=True)
    full_name: Mapped[str | None] = mapped_column(String(50), nullable=True)
    refresh_token_encrypted: Mapped[str | None] = mapped_column(Text, nullable=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)


class Recipe(Base):
    __tablename__ = "recipes"

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    author_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    title: Mapped[str] = mapped_column(String, nullable=False)
    source_title: Mapped[str | None] = mapped_column(String, nullable=True)
    servings: Mapped[int | None] = mapped_column(nullable=True)
    total_time_minutes: Mapped[int | None] = mapped_column(nullable=True)
    kcal_per_serving: Mapped[int | None] = mapped_column(nullable=True)
    protein_per_serving: Mapped[int | None] = mapped_column(nullable=True)
    fat_per_serving: Mapped[int | None] = mapped_column(nullable=True)
    carbs_per_serving: Mapped[int | None] = mapped_column(nullable=True)
    thumbnail_url: Mapped[str | None] = mapped_column(String, nullable=True)
    creator_handle: Mapped[str | None] = mapped_column(String(50), nullable=True)
    source_url: Mapped[str | None] = mapped_column(String, nullable=True)
    components: Mapped[list[Any]] = mapped_column(JSON, default=list)
    issue_codes: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    nutrition_provenance: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    nutrition_status: Mapped[str] = mapped_column(String(20), default="unknown", nullable=False)
    total_time_provenance: Mapped[dict[str, Any]] = mapped_column(JSON, default=lambda: {"status": "unknown"}, nullable=False)
    allergen_status: Mapped[str] = mapped_column(String(20), default="unknown", nullable=False)
    allergens_complete: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"), nullable=False)
    edit_version: Mapped[int] = mapped_column(Integer, default=1, server_default="1", nullable=False)
    overview: Mapped[str | None] = mapped_column(String, nullable=True)
    title_evidence: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False, deferred=True)
    notes: Mapped[str | None] = mapped_column(String, nullable=True)
    source_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    position: Mapped[int | None] = mapped_column(Integer, nullable=True)
    dish_type: Mapped[str | None] = mapped_column(String(20), nullable=True)
    meal: Mapped[list[str]] = mapped_column(ARRAY(String(20)), default=list, server_default=text("'{}'"), nullable=False)
    diet: Mapped[list[str]] = mapped_column(ARRAY(String(20)), default=list, server_default=text("'{}'"), nullable=False)
    protein: Mapped[list[str]] = mapped_column(ARRAY(String(20)), default=list, server_default=text("'{}'"), nullable=False)
    carb: Mapped[list[str]] = mapped_column(ARRAY(String(20)), default=list, server_default=text("'{}'"), nullable=False)
    cuisine: Mapped[list[str]] = mapped_column(ARRAY(String(20)), default=list, server_default=text("'{}'"), nullable=False)
    method: Mapped[list[str]] = mapped_column(ARRAY(String(20)), default=list, server_default=text("'{}'"), nullable=False)
    taxonomy_version: Mapped[int] = mapped_column(SmallInteger, default=0, server_default="0", nullable=False)
    taxonomy_user_edited: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false", nullable=False)
    taxonomy_backfill_attempts: Mapped[int] = mapped_column(SmallInteger, default=0, server_default="0", nullable=False)
    author: Mapped["User | None"] = relationship("User", foreign_keys="Recipe.author_id", lazy="selectin")  # type: ignore[name-defined]

    @property
    def taxonomy(self) -> RecipeTaxonomy:
        return RecipeTaxonomy(
            dish_type=self.dish_type,
            meal=self.meal or [],
            diet=self.diet or [],
            protein=self.protein or [],
            carb=self.carb or [],
            cuisine=self.cuisine or [],
            method=self.method or [],
        )

    def set_taxonomy(self, taxonomy: RecipeTaxonomy) -> None:
        self.dish_type = taxonomy.dish_type
        self.meal = list(taxonomy.meal)
        self.diet = list(taxonomy.diet)
        self.protein = list(taxonomy.protein)
        self.carb = list(taxonomy.carb)
        self.cuisine = list(taxonomy.cuisine)
        self.method = list(taxonomy.method)


class RecipeSourceEvidence(Base):
    __tablename__ = "recipe_source_evidence"

    recipe_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("recipes.id", ondelete="CASCADE"), primary_key=True,
    )
    schema_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    evidence: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)
    trace: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)
    capture: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)


class RecipePublicShare(Base):
    __tablename__ = "recipe_public_shares"

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    recipe_id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("recipes.id", ondelete="CASCADE"), unique=True, nullable=False)
    token: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)


class RecipePublicShareLibraryAddition(Base):
    __tablename__ = "recipe_public_share_library_additions"
    __table_args__ = (UniqueConstraint("public_share_id", "user_id", name="uq_public_share_library_addition"),)

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    public_share_id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("recipe_public_shares.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    recipe_id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("recipes.id", ondelete="CASCADE"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)


class RecipeDuplication(Base):
    __tablename__ = "recipe_duplications"
    __table_args__ = (UniqueConstraint("user_id", "idempotency_key", name="uq_recipe_duplication_key"),)

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(128), nullable=False)
    recipe_id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("recipes.id", ondelete="CASCADE"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)


class EmbeddingStatus(StrEnum):
    PENDING = "pending"
    RUNNING = "running"
    SUCCEEDED = "succeeded"
    FAILED = "failed"


class RecipeEmbedding(Base):
    __tablename__ = "recipe_embeddings"
    __table_args__ = (
        Index("ix_recipe_embeddings_queue", "status", "next_attempt_at"),
    )

    recipe_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("recipes.id", ondelete="CASCADE"), primary_key=True
    )
    embedding: Mapped[list[float] | None] = mapped_column(Vector(768), nullable=True)
    model: Mapped[str] = mapped_column(String(100), nullable=False)
    dimensions: Mapped[int] = mapped_column(Integer, nullable=False, default=768)
    document_version: Mapped[str] = mapped_column(String(30), nullable=False, default="v1")
    document_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    source_updated_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default=EmbeddingStatus.PENDING)
    retry_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    next_attempt_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    last_error: Mapped[str | None] = mapped_column(String(500), nullable=True)
    claimed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)


class RecipeAllergenCheck(Base):
    """A coalescing, durable allergen-only refresh request for one recipe."""

    __tablename__ = "recipe_allergen_checks"
    __table_args__ = (Index("ix_recipe_allergen_checks_status", "status", "requested_at"),)

    recipe_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("recipes.id", ondelete="CASCADE"), primary_key=True
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    revision: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    requested_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    started_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    last_error: Mapped[str | None] = mapped_column(String(500), nullable=True)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))
    next_attempt_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class AllergenSubstituteCache(Base):
    __tablename__ = "allergen_substitute_cache"

    line_key: Mapped[str] = mapped_column(String(500), primary_key=True)
    avoid_key: Mapped[str] = mapped_column(String(300), primary_key=True)
    substitute: Mapped[str] = mapped_column(String, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)


class TranscriptCache(Base):
    __tablename__ = "transcript_cache"

    platform: Mapped[str] = mapped_column(String(20), primary_key=True)
    video_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    transcript: Mapped[str] = mapped_column(Text, nullable=False)
    language: Mapped[str | None] = mapped_column(String(32), nullable=True)
    source: Mapped[str] = mapped_column(String(30), nullable=False)
    model: Mapped[str | None] = mapped_column(String(60), nullable=True)
    audio_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


# ── Gemini extraction schema ──────────────────────────────────────────────────

class Ingredient(BaseModel):
    qty: str | None = None
    unit: UnitEnum | None = None
    name: str
    shopping_list_value: str | None = None
    shopping_list_category: ShoppingCategory | None = None
    allergens: list[str] | None = None
    substitute: str | None = None


class RecipeComponent(BaseModel):
    role: str = "main"
    name: str | None = None
    yield_note: str | None = None
    ingredients: list[Ingredient] = []
    steps: list[str] = []
    metric_ingredients: list[str] = []
    imperial_ingredients: list[str] = []
    metric_ingredient_conversions: list[dict[str, Any] | None] = []
    imperial_ingredient_conversions: list[dict[str, Any] | None] = []
    stated_equivalents: list[dict[str, Any] | None] = []
    original_ingredient_conversions: list[dict[str, Any] | None] = []
    metric_steps: list[str] = []
    imperial_steps: list[str] = []
    shopping_list_categories: list[ShoppingCategory] = []
    step_ingredient_line: list[int | None] = []
    step_ingredient_component: list[int | None] = []
    ingredient_links: list[str | None] = []
    ingredient_evidence: list[dict[str, Any]] = []
    step_evidence: list[dict[str, Any]] = []
    name_evidence: list[dict[str, Any]] = []


MIN_SERVINGS = 1


def clamp_servings(value: int | None) -> int | None:
    return None if value is None else max(MIN_SERVINGS, value)


class RecipeExtraction(BaseModel):
    title: str | None = None
    source_title: str | None = None
    servings: int | None = None
    total_time_minutes: int | None = None
    kcal_per_serving: int | None = None
    protein_per_serving: int | None = None
    fat_per_serving: int | None = None
    carbs_per_serving: int | None = None
    nutrition_provenance: dict[str, Any] = {}
    nutrition_status: str = "unknown"
    total_time_provenance: dict[str, Any] = {"status": "unknown"}
    allergen_status: str = "unknown"
    overview: str | None = None
    source_notes: str | None = None
    title_evidence: list[dict[str, Any]] = []
    taxonomy: RecipeTaxonomy = Field(default_factory=RecipeTaxonomy)
    components: list[RecipeComponent] = []

    _servings_floor = field_validator("servings")(clamp_servings)


class SourceIngredient(BaseModel):
    qty: str | None = None
    unit: UnitEnum | None = None
    name: str


class SourceComponent(BaseModel):
    role: str = "main"
    name: str | None = None
    yield_note: str | None = None
    ingredients: list[SourceIngredient] = []
    steps: list[str] = []


class RecipeSourceExtraction(BaseModel):
    title: str | None = None
    servings: int | None = None
    total_time_minutes: int | None = None
    kcal_per_serving: int | None = None
    protein_per_serving: int | None = None
    fat_per_serving: int | None = None
    carbs_per_serving: int | None = None
    composition_unknown: bool = False
    components: list[SourceComponent] = []

    _servings_floor = field_validator("servings")(clamp_servings)


class EnrichmentComponent(BaseModel):
    shopping_list_values: list[str] = []
    shopping_list_categories: list[str] = []


class RecipeEnrichment(BaseModel):
    total_time_minutes: int | None = None
    kcal_per_serving: int | None = None
    protein_per_serving: int | None = None
    fat_per_serving: int | None = None
    carbs_per_serving: int | None = None
    overview: str | None = None
    taxonomy: LLMTaxonomy = Field(default_factory=LLMTaxonomy)
    components: list[EnrichmentComponent] = []


# ── API request / response ────────────────────────────────────────────────────

class ImportRequest(BaseModel):
    url: HttpUrlStr


class ImportMetadata(BaseModel):
    creator_handle: str | None = None
    thumbnail_url: str | None = None
    source_url: str | None = None


class ImportStage(StrEnum):
    DESCRIPTION = "description"
    LINK = "link"
    TRANSCRIPT = "transcript"
    FAILED = "failed"


class ImportResult(BaseModel):
    stage: ImportStage
    recipe: RecipeExtraction | None = None
    metadata: ImportMetadata
    error: str | None = None
    outcome: str | None = None
    issue_codes: list[str] = []
    failure_reason: str | None = None
    failed_stage: str | None = None
    evidence: list[dict[str, Any]] = []
    trace: list[dict[str, Any]] = []
    source_capture: dict[str, Any] = {}


# ── Recipe save / list ────────────────────────────────────────────────────────

class SaveComponent(BaseModel):
    name: str = Field(max_length=MAX_TITLE_LENGTH)
    yield_note: str = Field(max_length=MAX_TITLE_LENGTH)
    ingredients: list[LineStr] = PerLine
    shopping_list_ingredients: list[LineStr] | None = Field(default=None, max_length=MAX_LINES_PER_COMPONENT)
    shopping_list_categories: list[ShoppingCategory] | None = Field(default=None, max_length=MAX_LINES_PER_COMPONENT)

    @model_validator(mode="after")
    def align_shopping_list_categories(self) -> "SaveComponent":
        if self.shopping_list_categories is None:
            self.shopping_list_categories = [ShoppingCategory.OTHER] * len(self.ingredients)
        elif len(self.shopping_list_categories) != len(self.ingredients):
            raise ValueError("shopping_list_categories must align with ingredients")

        return self
    steps: list[StepStr] = PerLine
    metric_ingredients: list[LineStr] | None = Field(default=None, max_length=MAX_LINES_PER_COMPONENT)
    imperial_ingredients: list[LineStr] | None = Field(default=None, max_length=MAX_LINES_PER_COMPONENT)
    metric_ingredient_conversions: list[dict[str, Any] | None] | None = Field(default=None, max_length=MAX_LINES_PER_COMPONENT)
    imperial_ingredient_conversions: list[dict[str, Any] | None] | None = Field(default=None, max_length=MAX_LINES_PER_COMPONENT)
    # Parallel to `ingredients`: the source's own metric amount per unit, or null. Missing from old clients.
    stated_equivalents: list[dict[str, Any] | None] | None = Field(default=None, max_length=MAX_LINES_PER_COMPONENT)
    # Server-owned: the "recipe" conversion of each line that has a stated equivalent, for original-unit readers.
    original_ingredient_conversions: list[dict[str, Any] | None] | None = Field(default=None, max_length=MAX_LINES_PER_COMPONENT)
    metric_steps: list[StepStr] | None = Field(default=None, max_length=MAX_LINES_PER_COMPONENT)
    imperial_steps: list[StepStr] | None = Field(default=None, max_length=MAX_LINES_PER_COMPONENT)
    ingredient_flags: list[AllergenFlag] | None = Field(default=None, max_length=MAX_LINES_PER_COMPONENT)
    step_ingredient_line: list[int | None] | None = Field(default=None, max_length=MAX_LINES_PER_COMPONENT)
    step_ingredient_component: list[int | None] | None = Field(default=None, max_length=MAX_LINES_PER_COMPONENT)
    ingredient_links: list[HttpUrlStr | None] = Field(default=[], max_length=MAX_LINES_PER_COMPONENT)
    linked_recipe_ids: list[Annotated[str, StringConstraints(max_length=64)] | None] = Field(default=[], max_length=MAX_LINES_PER_COMPONENT)
    ingredient_link_kinds: list[Annotated[str, StringConstraints(max_length=64)] | None] = Field(default=[], max_length=MAX_LINES_PER_COMPONENT)
    ingredient_evidence: Evidence = []
    step_evidence: Evidence = []
    name_evidence: Evidence = []

    @model_validator(mode="after")
    def clean_stated_equivalents(self) -> "SaveComponent":
        # Junk entries count as "none"; an array that does not align with the lines is treated as missing.
        if self.stated_equivalents is not None:
            cleaned = [valid_equivalent(value) for value in self.stated_equivalents]
            self.stated_equivalents = cleaned if len(cleaned) == len(self.ingredients) else None
        return self


class StatedEquivalent(BaseModel):
    """The metric amount a recipe's source gave for ONE `per_unit` of an ingredient."""

    per_unit: str
    amount: float
    unit: Literal["ml", "g"]


class RecipeSaveRequest(BaseModel):
    title: str = Field(max_length=MAX_TITLE_LENGTH)
    servings: int | None = None
    total_time_minutes: int | None = None
    kcal_per_serving: int | None = None
    protein_per_serving: int | None = None
    fat_per_serving: int | None = None
    carbs_per_serving: int | None = None
    thumbnail_url: str | None = Field(default=None, max_length=MAX_URL_LENGTH)
    creator_handle: str | None = Field(default=None, max_length=MAX_CREATOR_HANDLE_LENGTH)
    source_url: HttpUrlStr | None = None
    overview: str | None = Field(default=None, max_length=MAX_LONG_TEXT_LENGTH)
    notes: str | None = Field(default=None, max_length=MAX_LONG_TEXT_LENGTH)
    components: list[SaveComponent] = Field(max_length=MAX_COMPONENTS)
    taxonomy: RecipeTaxonomy | None = None
    expected_edit_version: int | None = None

    _servings_floor = field_validator("servings")(clamp_servings)


class RecipeOut(BaseModel):
    model_config = {"from_attributes": True}

    id: uuid.UUID
    title: str
    source_title: str | None = None
    servings: int | None
    total_time_minutes: int | None = None
    kcal_per_serving: int | None
    protein_per_serving: int | None = None
    fat_per_serving: int | None = None
    carbs_per_serving: int | None = None
    thumbnail_url: str | None
    creator_handle: str | None
    source_url: str | None
    notes: str | None = None
    source_notes: str | None = None
    issue_codes: list[str] = []
    nutrition_provenance: dict[str, Any] = {}
    nutrition_status: str = "unknown"
    total_time_provenance: dict[str, Any] = {"status": "unknown"}
    allergen_status: str = "unknown"
    edit_version: int = 1
    overview: str | None = None
    components: list[Any]
    created_at: datetime
    updated_at: datetime
    taxonomy: RecipeTaxonomy = Field(default_factory=RecipeTaxonomy)
    tags: list[Any] = []
    household_ids: list[uuid.UUID] = []
    author_id: uuid.UUID | None = None
    added_by: str | None = None
    is_favourite: bool = False

    _slim_components = field_validator("components")(slim_components)
    _slim_nutrition_provenance = field_validator("nutrition_provenance")(slim_nutrition_provenance)
    _slim_total_time_provenance = field_validator("total_time_provenance")(slim_total_time_provenance)

    @computed_field
    @property
    def title_evidence(self) -> list[dict[str, Any]]:
        return []


class PublicRecipeOut(BaseModel):
    title: str
    servings: int | None
    total_time_minutes: int | None = None
    total_time_provenance: dict[str, Any] = {"status": "unknown"}
    kcal_per_serving: int | None
    protein_per_serving: int | None = None
    fat_per_serving: int | None = None
    carbs_per_serving: int | None = None
    nutrition_provenance: dict[str, Any] = {}
    nutrition_status: str = "unknown"
    allergen_status: str = "unknown"
    overview: str | None = None
    thumbnail_url: str | None
    # Signed /api/proxy/image path for viewers without a session; None when the thumbnail needs no proxy.
    thumbnail_proxy_url: str | None = None
    source_url: str | None
    components: list[Any]
    taxonomy: RecipeTaxonomy = Field(default_factory=RecipeTaxonomy)

    _slim_components = field_validator("components")(slim_components)
    _slim_nutrition_provenance = field_validator("nutrition_provenance")(slim_nutrition_provenance)
    _slim_total_time_provenance = field_validator("total_time_provenance")(slim_total_time_provenance)


class PublicRecipeLibraryAddRequest(BaseModel):
    household_id: uuid.UUID


class RecipePublicShareOut(BaseModel):
    url: str
    expires_at: datetime


class RelatedRecipeRequest(BaseModel):
    recipe_ids: list[uuid.UUID] = Field(max_length=100)


class LinkedRecipeImportRequest(BaseModel):
    url: HttpUrlStr


class LinkedRecipeImportOut(BaseModel):
    recipe_id: uuid.UUID | None = None
    job_id: uuid.UUID | None = None


class RecipeDuplicateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=300)
    household_id: uuid.UUID | None = None


class RecipeHouseholdsRequest(BaseModel):
    household_ids: list[uuid.UUID] = Field(max_length=100)


MAX_BULK_RECIPE_IDS = 500


class RecipeHouseholdsAddRequest(BaseModel):
    recipe_ids: list[uuid.UUID] = Field(min_length=1, max_length=MAX_BULK_RECIPE_IDS)
    household_id: uuid.UUID


class RecipesDeleteRequest(BaseModel):
    recipe_ids: list[uuid.UUID] = Field(min_length=1, max_length=MAX_BULK_RECIPE_IDS)


class RecipeHouseholdsMoveRequest(BaseModel):
    recipe_ids: list[uuid.UUID] = Field(min_length=1, max_length=MAX_BULK_RECIPE_IDS)
    from_household_id: uuid.UUID
    to_household_id: uuid.UUID


# ── Meal Plan ─────────────────────────────────────────────────────────────────

class MealPlanEntry(Base):
    __tablename__ = "meal_plan_entries"
    __table_args__ = (Index("ix_meal_plan_household_date", "household_id", "date"),)

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    household_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("households.id", ondelete="CASCADE"), nullable=False
    )
    date: Mapped[DateType] = mapped_column(Date, nullable=False)
    recipe_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("recipes.id", ondelete="CASCADE"), nullable=True
    )
    text: Mapped[str | None] = mapped_column(String(200), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc), server_default=func.now()
    )
    shopped_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    recipe: Mapped[Recipe | None] = relationship("Recipe", lazy="selectin")


class MealPlanEntryOut(BaseModel):
    model_config = {"from_attributes": True}

    id: uuid.UUID
    date: DateType
    recipe: RecipeOut | None
    text: str | None
    shopped_at: datetime | None = None


class MealPlanShoppedRequest(BaseModel):
    shopped: bool


class MealPlanSetRequest(BaseModel):
    recipe_id: uuid.UUID | None = None
    text: str | None = Field(default=None, max_length=200)

    @model_validator(mode="after")
    def validate_entry(self) -> "MealPlanSetRequest":
        text = self.text.strip() if self.text else ""
        text = text or None
        if (self.recipe_id is None) == (text is None):
            raise ValueError("Provide exactly one of recipe_id or text")
        self.text = text
        return self


class MealPlanItemIn(BaseModel):
    recipe_id: uuid.UUID | None = None
    text: str | None = Field(default=None, max_length=200)

    @model_validator(mode="after")
    def validate_item(self) -> "MealPlanItemIn":
        text = self.text.strip() if self.text else ""
        text = text or None
        if (self.recipe_id is None) == (text is None):
            raise ValueError("Provide exactly one of recipe_id or text")
        self.text = text
        return self


class MealPlanAddRequest(BaseModel):
    items: list[MealPlanItemIn] = Field(min_length=1, max_length=20)


class MealPlanMoveRequest(BaseModel):
    to: str = Field(max_length=64)

    @model_validator(mode="after")
    def validate_to(self) -> "MealPlanMoveRequest":
        if not self.to.strip():
            raise ValueError("to must not be empty")
        return self


# ── User Preferences ──────────────────────────────────────────────────────────

class UserPreferences(Base):
    __tablename__ = "user_preferences"

    user_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    week_start_day: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    auto_substitute: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    personal_allergens: Mapped[list[str] | None] = mapped_column(JSONB, nullable=True)
    # NULL until the user (or the client seeding the browsing language) chooses one.
    language: Mapped[str | None] = mapped_column(String(10), nullable=True)
    unit_system: Mapped[str] = mapped_column(String(20), default="metric", nullable=False)
    recipe_serving_overrides: Mapped[dict[str, int]] = mapped_column(JSONB, default=dict, nullable=False)
    dish_type_tile_overrides: Mapped[dict[str, str]] = mapped_column(JSONB, default=dict, nullable=False)
    shopping_categories: Mapped[list[ShoppingCategory]] = mapped_column(
        JSONB, default=lambda: list(DEFAULT_SHOPPING_CATEGORIES), nullable=False
    )
    show_completed_shopping_items: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    analytics_consent: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    ai_consent: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    notify_household_activity: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true", nullable=False)


class UserPreferencesOut(BaseModel):
    model_config = {"from_attributes": True}

    week_start_day: int
    auto_substitute: bool = False
    personal_allergens: list[str] | None = None
    language: str | None = None
    unit_system: str = "metric"
    recipe_serving_overrides: dict[str, int] = Field(default_factory=dict)
    dish_type_tile_overrides: dict[str, str] = Field(default_factory=dict)
    shopping_categories: list[ShoppingCategory] = Field(
        default_factory=lambda: list(DEFAULT_SHOPPING_CATEGORIES)
    )
    show_completed_shopping_items: bool = False
    analytics_consent: bool | None = None
    ai_consent: bool | None = None
    notify_household_activity: bool = True
    checks_queued: int = 0


class UserPreferencesUpdate(BaseModel):
    week_start_day: int | None = None
    auto_substitute: bool | None = None
    personal_allergens: list[Annotated[str, StringConstraints(max_length=100)]] | None = Field(default=None, max_length=50)
    language: str | None = Field(default=None, max_length=10)
    unit_system: Literal["metric", "imperial", "original"] | None = None
    shopping_categories: list[ShoppingCategory] | None = Field(default=None, max_length=50)
    show_completed_shopping_items: bool | None = None
    analytics_consent: bool | None = None
    ai_consent: bool | None = None
    notify_household_activity: bool | None = None

    @field_validator("language")
    @classmethod
    def validate_language(cls, value: str | None) -> str | None:
        from api.services.extraction_v2.language import SUPPORTED_LANGUAGE_CODES

        if value is not None and value not in SUPPORTED_LANGUAGE_CODES:
            raise ValueError("Unsupported language")
        return value

    @model_validator(mode="after")
    def normalize_shopping_categories(self) -> "UserPreferencesUpdate":
        if self.shopping_categories is None:
            return self

        categories = list(dict.fromkeys(self.shopping_categories))
        if ShoppingCategory.OTHER not in categories:
            categories.append(ShoppingCategory.OTHER)

        self.shopping_categories = categories
        return self


class RecipeServingPreferenceUpdate(BaseModel):
    servings: int = Field(ge=1, le=99)


class DishTypeTileUpdate(BaseModel):
    recipe_id: str | None = Field(default=None, max_length=64)


# ── Shopping List ──────────────────────────────────────────────────────────────

class ShoppingListItem(Base):
    __tablename__ = "shopping_list_items"

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    household_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("households.id", ondelete="CASCADE"), nullable=False
    )
    text: Mapped[str] = mapped_column(String, nullable=False)
    completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    category: Mapped[ShoppingCategory] = mapped_column(
        String(32), nullable=False, default=ShoppingCategory.OTHER
    )
    restore_before_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class ShoppingListItemOut(BaseModel):
    model_config = {"from_attributes": True}

    id: uuid.UUID
    user_id: uuid.UUID
    household_id: uuid.UUID | None = None
    text: str
    completed: bool
    position: int
    category: ShoppingCategory
    restore_before_id: uuid.UUID | None = None
    created_at: datetime
    updated_at: datetime


class ShoppingListItemCreate(BaseModel):
    id: uuid.UUID
    text: str = Field(max_length=MAX_SHOPPING_ITEM_LENGTH)
    category: ShoppingCategory = ShoppingCategory.OTHER


class ShoppingListItemsCreate(BaseModel):
    items: list[ShoppingListItemCreate] = Field(max_length=MAX_SHOPPING_ITEMS_PER_REQUEST)

    @model_validator(mode="after")
    def item_ids_are_unique(self) -> ShoppingListItemsCreate:
        if len({item.id for item in self.items}) != len(self.items):
            raise ValueError("Shopping item IDs must be unique per request")
        return self


class ShoppingListItemUpdate(BaseModel):
    text: str | None = Field(default=None, max_length=MAX_SHOPPING_ITEM_LENGTH)
    completed: bool | None = None


class ShoppingListReorderRequest(BaseModel):
    category_orders: dict[ShoppingCategory, list[uuid.UUID]] = Field(max_length=len(ShoppingCategory))

    @field_validator("category_orders")
    @classmethod
    def cap_order_lengths(cls, value: dict[ShoppingCategory, list[uuid.UUID]]) -> dict[ShoppingCategory, list[uuid.UUID]]:
        if any(len(ids) > 5_000 for ids in value.values()):
            raise ValueError("Too many items in one category")
        return value


class ShoppingItemEvent(Base):
    """Append-only log of items added to / bought from the shopping list (powers "Buy again")."""

    __tablename__ = "shopping_item_events"
    __table_args__ = (
        UniqueConstraint("item_id", "kind", name="uq_shopping_item_events_item_kind"),
        Index("ix_shopping_item_events_household_created", "household_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    household_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("households.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    item_id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    name_key: Mapped[str] = mapped_column(String(200), nullable=False)
    display_name: Mapped[str] = mapped_column(String(200), nullable=False)
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class BuyAgainSuggestionOut(BaseModel):
    name: str
    category: ShoppingCategory
    count: int


# ── Background Import Jobs ─────────────────────────────────────────────────────

class ImportJobStatus(StrEnum):
    PENDING = "pending"
    RUNNING = "running"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    CANCELLED = "cancelled"
    AWAITING_CHILDREN = "awaiting_children"


class ImportFailureCode(StrEnum):
    EXTRACTION_FAILED = "extraction_failed"
    USER_ACTION_REQUIRED = "user_action_required"
    INVALID_INPUT = "invalid_input"
    HOUSEHOLD_ACCESS_CHANGED = "household_access_changed"
    RETRIES_EXHAUSTED = "retries_exhausted"
    UNEXPECTED = "unexpected"
    UNSUPPORTED_SOURCE = "unsupported_source"
    UNSUPPORTED_LANGUAGE = "unsupported_language"
    LANGUAGE_UNDETERMINED = "language_undetermined"
    NO_RECIPE_CONTENT = "no_recipe_content"
    AMBIGUOUS_RECIPE = "ambiguous_recipe"
    UNREADABLE_CONTENT = "unreadable_content"
    SOURCE_FETCH_FAILED = "source_fetch_failed"
    SOURCE_BLOCKED = "source_blocked"
    EGRESS_UNAVAILABLE = "egress_unavailable"
    TRANSCRIPTION_FAILED = "transcription_failed"
    MODEL_TIMEOUT = "model_timeout"
    MODEL_RATE_LIMITED = "model_rate_limited"
    INVALID_MODEL_RESPONSE = "invalid_model_response"
    UNKNOWN_ERROR = "unknown_error"
    DUPLICATE_RECIPE = "duplicate_recipe"
    AI_CONSENT_REQUIRED = "ai_consent_required"


class ImportJobKind(StrEnum):
    URL = "url"
    TEXT = "text"
    IMAGE = "image"


class ImportProgressStep(StrEnum):
    FETCHING = "fetching"
    READING = "reading"
    EXTRACTING = "extracting"
    ENRICHING = "enriching"
    SAVING = "saving"
    LINKING = "linking"


_IMPORT_STEPS_BY_KIND = {
    ImportJobKind.URL: (ImportProgressStep.FETCHING, ImportProgressStep.EXTRACTING, ImportProgressStep.ENRICHING, ImportProgressStep.SAVING),
    ImportJobKind.IMAGE: (ImportProgressStep.READING, ImportProgressStep.EXTRACTING, ImportProgressStep.ENRICHING, ImportProgressStep.SAVING),
    ImportJobKind.TEXT: (ImportProgressStep.EXTRACTING, ImportProgressStep.ENRICHING, ImportProgressStep.SAVING),
}


def import_progress_sequence(kind: str, status: str) -> tuple[ImportProgressStep, ...]:
    steps = _IMPORT_STEPS_BY_KIND.get(kind, ())
    if status == ImportJobStatus.AWAITING_CHILDREN:
        return (*steps, ImportProgressStep.LINKING)
    return steps


class ImportJob(Base):
    __tablename__ = "import_jobs"
    __table_args__ = (
        UniqueConstraint("user_id", "idempotency_key", name="uq_import_jobs_user_idempotency_key"),
        Index("ix_import_jobs_household_status", "household_id", "status"),
        Index("ix_import_jobs_user_status", "user_id", "status"),
        Index("ix_import_jobs_next_attempt_at", "next_attempt_at"),
        Index("ix_import_jobs_result_recipe_id", "result_recipe_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    household_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("households.id", ondelete="CASCADE"), nullable=True
    )
    idempotency_key: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False, default=uuid.uuid4)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default=ImportJobStatus.PENDING)
    kind: Mapped[str] = mapped_column(String(20), nullable=False)
    input: Mapped[dict] = mapped_column(JSON, nullable=False)
    model: Mapped[str | None] = mapped_column(String(100), nullable=True, default=None)
    result_recipe_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("recipes.id", ondelete="SET NULL"), nullable=True
    )
    parent_recipe_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("recipes.id", ondelete="SET NULL"), nullable=True
    )
    failure_code: Mapped[str | None] = mapped_column(String(64), nullable=True)
    duplicate_recipe_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("recipes.id", ondelete="SET NULL"), nullable=True
    )
    failure_stage: Mapped[str | None] = mapped_column(String(32), nullable=True)
    outcome: Mapped[str | None] = mapped_column(String(20), nullable=True)
    residential_step: Mapped[str | None] = mapped_column(String(16), nullable=True)  # render | raw
    progress_step: Mapped[str | None] = mapped_column(String(32), nullable=True)
    residential_outcome: Mapped[str | None] = mapped_column(String(32), nullable=True)
    diagnostic_error: Mapped[str | None] = mapped_column(String, nullable=True)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    retry_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    next_attempt_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    started_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    entry_point: Mapped[str | None] = mapped_column(String(20), nullable=True)
    dismissed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


# image_base64: the route enforces the exact image limit; the request body cap (12 MB) bounds it first.
_IMPORT_INPUT_MAX_CHARS = {"url": MAX_URL_LENGTH, "text": 200_000, "image_base64": 40_000_000, "mime_type": 100}


class CapturedHtmlSubmit(BaseModel):
    html: str = Field(max_length=12 * 1024 * 1024)  # the route enforces the 3 MB byte limit with a 413
    final_url: str = Field(max_length=MAX_URL_LENGTH)


class ImportJobCreate(BaseModel):
    kind: ImportJobKind
    input: dict  # {url} | {text} | {image_base64, mime_type}
    model: str | None = Field(default=None, max_length=100)
    idempotency_key: uuid.UUID
    entry_point: Literal["app", "share_extension", "web"] | None = None
    captured_page: CapturedHtmlSubmit | None = None  # the page the user shared, imported instead of fetching the URL

    @field_validator("input")
    @classmethod
    def cap_input(cls, value: dict) -> dict:
        if len(value) > 10:
            raise ValueError("Too many input fields")
        for key, item in value.items():
            if len(key) > 64:
                raise ValueError("Input field name too long")
            if isinstance(item, str):
                if len(item) > _IMPORT_INPUT_MAX_CHARS.get(key, MAX_URL_LENGTH):
                    raise ValueError(f"Input field '{key}' too long")
            elif item is not None and not isinstance(item, (bool, int, float)):
                raise ValueError(f"Input field '{key}' must be a string")
        return value


class ImportJobOut(BaseModel):
    id: uuid.UUID
    status: str
    kind: str
    source_url: str | None = None
    household_id: uuid.UUID | None
    created_by_user_id: uuid.UUID
    created_by_name: str | None = None
    result_recipe_id: uuid.UUID | None = None
    failure_code: str | None = None
    failure_stage: str | None = None
    duplicate_recipe_id: uuid.UUID | None = None
    outcome: str | None = None
    retry_count: int
    next_attempt_at: datetime | None = None
    device_capture_eligible: bool = False
    progress_step: str | None = None
    progress_step_index: int | None = None
    progress_step_count: int | None = None
    created_at: datetime
    updated_at: datetime


class ImportJobEvent(Base):
    __tablename__ = "import_job_events"
    __table_args__ = (Index("ix_import_job_events_scope_id", "household_id", "id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    job_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("import_jobs.id", ondelete="CASCADE"), nullable=False
    )
    household_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    user_id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    type: Mapped[str] = mapped_column(String(64), nullable=False)
    payload: Mapped[dict] = mapped_column(JSON, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    sse_dispatched_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    push_dispatched_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    push_attempt_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    next_push_attempt_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class DeviceSubscription(Base):
    __tablename__ = "device_subscriptions"
    __table_args__ = (UniqueConstraint("user_id", "installation_id", name="uq_device_subscriptions_user_installation"),)

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    installation_id: Mapped[str] = mapped_column(String(255), nullable=False)
    token: Mapped[str] = mapped_column(String, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class DeviceSubscriptionCreate(BaseModel):
    installation_id: str = Field(max_length=255)
    token: str = Field(max_length=4096)


class LiveActivityTimer(BaseModel):
    id: str = Field(max_length=255)
    recipeTitle: str = Field(max_length=300)
    stepLabel: str = Field(max_length=300)
    status: Literal["running", "paused"]
    remainingSeconds: int = Field(ge=0)
    endDate: float | None = None
    deepLink: str = Field(max_length=500)
    notificationId: str = Field(max_length=255)
    notificationTitle: str = Field(max_length=300)
    notificationBody: str = Field(max_length=500)
    notificationPayload: str = Field(max_length=1000)


class LiveActivityContentState(BaseModel):
    timers: list[LiveActivityTimer] = Field(max_length=6)
    moreFormat: str = Field(max_length=100)
    doneLabel: str = Field(max_length=100)


class LiveActivityScheduleUpsert(BaseModel):
    installation_id: str = Field(min_length=1, max_length=255)
    activity_token: str = Field(min_length=1, max_length=512)
    content_state: LiveActivityContentState


class LiveActivitySchedule(Base):
    __tablename__ = "live_activity_schedules"
    __table_args__ = (
        UniqueConstraint("user_id", "installation_id", "timer_id", name="uq_live_activity_schedules_timer"),
        Index("ix_live_activity_schedules_due", "end_at", postgresql_where=text("sent_at IS NULL")),
    )

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    installation_id: Mapped[str] = mapped_column(String(255), nullable=False)
    activity_token: Mapped[str] = mapped_column(String, nullable=False)
    timer_id: Mapped[str] = mapped_column(String(255), nullable=False)
    end_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    content_state: Mapped[dict] = mapped_column(JSON, nullable=False)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class FdcFood(Base):
    __tablename__ = "fdc_foods"

    fdc_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    food_category: Mapped[str | None] = mapped_column(Text, nullable=True)


class FdcPortion(Base):
    __tablename__ = "fdc_portions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False)
    fdc_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("fdc_foods.fdc_id", ondelete="CASCADE"), nullable=False, index=True
    )
    measure: Mapped[str] = mapped_column(Text, nullable=False)
    gram_weight: Mapped[float] = mapped_column(Float, nullable=False)
    amount: Mapped[float | None] = mapped_column(Float, nullable=True)


class IngredientConversion(Base):
    __tablename__ = "ingredient_conversions"
    __table_args__ = (
        CheckConstraint("unit IN ('ml', 'g')", name="ck_ingredient_conversions_unit"),
        CheckConstraint("source IN ('fdc', 'alias', 'llm_estimate', 'manual')", name="ck_ingredient_conversions_source"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    normalized_name: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    unit: Mapped[str] = mapped_column(String(2), nullable=False)
    grams_per_cup: Mapped[float | None] = mapped_column(Float, nullable=True)
    fdc_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("fdc_foods.fdc_id"), nullable=True)
    fdc_portion_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("fdc_portions.id"), nullable=True)
    source: Mapped[str] = mapped_column(String(16), nullable=False)
    verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)


class ConversionSeedState(Base):
    __tablename__ = "conversion_seed_state"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    value: Mapped[str] = mapped_column(Text, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)


class IngredientConversionFailure(Base):
    __tablename__ = "ingredient_conversion_failures"

    normalized_name: Mapped[str] = mapped_column(Text, primary_key=True)
    reason: Mapped[str] = mapped_column(String(64), nullable=False)
    retry_after: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
