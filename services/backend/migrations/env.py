from alembic import context
from sqlalchemy import create_engine
from stock_platform.core.settings import settings
from stock_platform.persistence.database import Base
from stock_platform.persistence import models

config = context.config
url = (
    settings.direct_database_url.get_secret_value()
    or settings.database_url.get_secret_value()
)
url = url.replace("postgresql://", "postgresql+psycopg://", 1).replace(
    "postgres://", "postgresql+psycopg://", 1
)

if context.is_offline_mode():
    context.configure(url=url, target_metadata=Base.metadata, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()
else:
    from stock_platform.persistence.database import make_engine

    with make_engine(url).connect() as connection:
        context.configure(connection=connection, target_metadata=Base.metadata)
        with context.begin_transaction():
            context.run_migrations()
