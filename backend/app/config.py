from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    app_name: str = "Ubuntu Aid API"
    environment: str = "development"
    database_url: str = "sqlite:///./ubuntu_aid.db"
    jwt_secret: str = ""
    jwt_access_minutes: int = 15
    jwt_refresh_days: int = 14
    cors_origins: str = "http://localhost:5173"
    upload_dir: str = "./private_uploads"
    max_upload_bytes: int = 10 * 1024 * 1024
    daraja_base_url: str = ""
    daraja_consumer_key: str = ""
    daraja_consumer_secret: str = ""
    daraja_shortcode: str = ""
    daraja_passkey: str = ""
    daraja_callback_url: str = ""
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", case_sensitive=False)

settings = Settings()
