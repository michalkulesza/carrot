import copy
import uuid

from api.models import Recipe


def build_recipe_copy(source: Recipe, author_id: uuid.UUID, title: str) -> Recipe:
    duplicate = Recipe(
        author_id=author_id,
        title=title,
        source_title=source.source_title,
        servings=source.servings,
        total_time_minutes=source.total_time_minutes,
        kcal_per_serving=source.kcal_per_serving,
        protein_per_serving=source.protein_per_serving,
        fat_per_serving=source.fat_per_serving,
        carbs_per_serving=source.carbs_per_serving,
        creator_handle=source.creator_handle,
        source_url=source.source_url,
        components=copy.deepcopy(source.components),
        issue_codes=list(source.issue_codes or []),
        nutrition_provenance=copy.deepcopy(source.nutrition_provenance),
        nutrition_status=source.nutrition_status,
        total_time_provenance=copy.deepcopy(source.total_time_provenance),
        allergen_status=source.allergen_status,
        allergens_complete=source.allergens_complete,
        overview=source.overview,
        notes=source.notes,
        source_notes=source.source_notes,
        taxonomy_version=source.taxonomy_version,
        taxonomy_user_edited=source.taxonomy_user_edited,
    )
    duplicate.set_taxonomy(source.taxonomy)
    return duplicate
