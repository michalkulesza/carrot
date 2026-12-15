"""Run-once markers for data migrations that run in the background after startup."""

from sqlalchemy import text

from api.database import async_session_maker


async def is_done(name: str) -> bool:
    async with async_session_maker() as session:
        result = await session.execute(text("SELECT 1 FROM data_migrations WHERE name = :name"), {"name": name})
        return result.first() is not None


async def mark_done(name: str) -> None:
    async with async_session_maker() as session:
        await session.execute(
            text("INSERT INTO data_migrations (name, completed_at) VALUES (:name, NOW()) ON CONFLICT (name) DO NOTHING"),
            {"name": name},
        )
        await session.commit()
