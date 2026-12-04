from api.models import UserPreferences


def _new_preferences(user_id: object) -> UserPreferences:
    return UserPreferences(user_id=user_id)
