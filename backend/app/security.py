import hashlib, secrets
from datetime import datetime, timedelta, timezone
import jwt
from pwdlib import PasswordHash
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session
from .config import settings
from .db import get_db
from .models.entities import User, RefreshToken, Role

password_hash=PasswordHash.recommended()
bearer=HTTPBearer(auto_error=False)
def hash_password(password:str)->str: return password_hash.hash(password)
def verify_password(password:str, encoded:str)->bool:
    try: return password_hash.verify(password, encoded)
    except Exception: return False
def issue_tokens(user:User, db:Session):
    if not settings.jwt_secret or len(settings.jwt_secret)<32: raise HTTPException(503,"Authentication is not configured: set a random JWT_SECRET of at least 32 characters")
    now=datetime.now(timezone.utc); access=jwt.encode({"sub":user.id,"role":user.role.value,"type":"access","exp":now+timedelta(minutes=settings.jwt_access_minutes)},settings.jwt_secret,algorithm="HS256")
    raw=secrets.token_urlsafe(48); token=RefreshToken(user_id=user.id,token_hash=hashlib.sha256(raw.encode()).hexdigest(),expires_at=now+timedelta(days=settings.jwt_refresh_days)); db.add(token); db.commit()
    return {"access_token":access,"refresh_token":raw,"token_type":"bearer","expires_in":settings.jwt_access_minutes*60}
def current_user(creds:HTTPAuthorizationCredentials|None=Depends(bearer),db:Session=Depends(get_db))->User:
    if not creds: raise HTTPException(401,"Authentication required")
    if not settings.jwt_secret: raise HTTPException(503,"Authentication is not configured")
    try:
        claims=jwt.decode(creds.credentials,settings.jwt_secret,algorithms=["HS256"])
        if claims.get("type")!="access": raise ValueError()
        user=db.get(User,claims.get("sub"))
    except Exception: user=None
    if not user or not user.is_active: raise HTTPException(401,"Invalid or expired credentials")
    return user
def require_roles(*roles:Role):
    def check(user:User=Depends(current_user)):
        if user.role not in roles: raise HTTPException(403,"Insufficient permissions")
        return user
    return check
