from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import Optional
from dotenv import load_dotenv
import os

load_dotenv()

MONGODB_FALLBACK = os.getenv("MONGO_URI")

class Settings(BaseSettings):
    # MongoDB
    mongodb_url: str = os.getenv("MONGODB_URL", MONGODB_FALLBACK or "")
    database_name: str = os.getenv("DATABASE_NAME", "constitution_db")
    mongodb_db: str = os.getenv("MONGODB_DB", "game_of_law")

    # These match the exact names in your .env file
    mongo_uri: Optional[str] = None
    groq_api_key: Optional[str] = None

    # Auth
    ai_api_key: Optional[str] = os.getenv("AI_API_KEY")
    jwt_secret: str = os.getenv("JWT_SECRET", "Evangelineketu123")
    access_token_expire_minutes: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60"))
    jwt_algorithm: str = "HS256"

    model_config = SettingsConfigDict(
        env_file=".env",
        case_sensitive=False,
        extra="ignore",   # silently ignore any other .env keys not listed here
    )

settings = Settings()