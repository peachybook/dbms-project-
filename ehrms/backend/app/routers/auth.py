from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import text

from app.deps import get_conn, get_current_user
from app.security import create_access_token, verify_password

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.post("/login")
def login(form: OAuth2PasswordRequestForm = Depends(), conn=Depends(get_conn)):
    # OAuth2PasswordRequestForm uses the field name "username"; we treat it as the email.
    row = conn.execute(
        text(
            """SELECT u.user_id, u.email, u.password_hash, u.is_active, r.name AS role
               FROM users u JOIN roles r ON r.role_id = u.role_id
               WHERE lower(u.email) = lower(:email)"""
        ),
        {"email": form.username},
    ).mappings().first()

    # Same message for "no such user" and "wrong password" (prevents user enumeration)
    if row is None or not row["is_active"] or not verify_password(form.password, row["password_hash"]):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid email or password")

    return {
        "access_token": create_access_token(row["user_id"], row["role"]),
        "token_type": "bearer",
        "role": row["role"],
        "email": row["email"],
    }


@router.get("/me")
def me(user: dict = Depends(get_current_user), conn=Depends(get_conn)):
    name = conn.execute(
        text(
            """SELECT full_name FROM doctors  WHERE user_id = :u
               UNION ALL
               SELECT full_name FROM patients WHERE user_id = :u"""
        ),
        {"u": user["user_id"]},
    ).scalar()
    return {**user, "full_name": name or user["email"]}
