import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import text

from app.database import engine
from app.security import decode_token

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


def get_conn():
    """One DB connection per request. Routes call conn.commit() explicitly;
    if an exception happens first, closing the connection rolls everything back."""
    conn = engine.connect()
    try:
        yield conn
    finally:
        conn.close()


def get_current_user(token: str = Depends(oauth2_scheme), conn=Depends(get_conn)) -> dict:
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired token",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = decode_token(token)
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise unauthorized

    row = conn.execute(
        text(
            """SELECT u.user_id, u.email, u.is_active, r.name AS role
               FROM users u JOIN roles r ON r.role_id = u.role_id
               WHERE u.user_id = :id"""
        ),
        {"id": user_id},
    ).mappings().first()
    if row is None or not row["is_active"]:
        raise unauthorized
    return dict(row)


def require_roles(*allowed: str):
    """Role-based access control. Usage: Depends(require_roles('Admin', 'Doctor'))"""

    def checker(user: dict = Depends(get_current_user)) -> dict:
        if user["role"] not in allowed:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "You do not have permission for this action")
        return user

    return checker


def get_profile_id(conn, role: str, user_id: int):
    """Maps a login (users row) to its patient_id / doctor_id."""
    if role == "Patient":
        sql = "SELECT patient_id FROM patients WHERE user_id = :u"
    elif role == "Doctor":
        sql = "SELECT doctor_id FROM doctors WHERE user_id = :u"
    else:
        return None
    return conn.execute(text(sql), {"u": user_id}).scalar()
