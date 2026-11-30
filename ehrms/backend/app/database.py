from sqlalchemy import create_engine

from app.config import settings

# One engine (connection pool) for the whole app.
engine = create_engine(settings.database_url, pool_pre_ping=True)
