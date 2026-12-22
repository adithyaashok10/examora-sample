from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from datetime import timedelta

from typing import Optional
from backend.app.database.session import get_db
from backend.app.models.models import User, UserRole, AccessibilityProfile, AccessibilityCategory
from backend.app.schemas.schemas import UserCreate, UserLogin, UserResponse, Token
from backend.app.security.password import get_password_hash, verify_password
from backend.app.security.jwt import create_access_token
from backend.app.security.deps import get_current_user, get_current_user_optional, log_audit_action

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register_user(user_in: UserCreate, db: Session = Depends(get_db)):
    # Restrict admin assignment through public registration
    if user_in.role == UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot self-assign Administrator privileges through registration."
        )

    # Validate role
    if user_in.role not in [UserRole.STUDENT, UserRole.FACULTY]:
        user_in.role = UserRole.STUDENT

    existing_user = db.query(User).filter(User.email == user_in.email).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address already exists."
        )

    cleaned_courses = []
    if user_in.role == UserRole.STUDENT and user_in.enrolled_courses:
        seen_c = set()
        for c in user_in.enrolled_courses:
            cs = (c or "").strip()
            if cs and cs.lower() not in seen_c:
                seen_c.add(cs.lower())
                cleaned_courses.append(cs)

    new_user = User(
        email=user_in.email,
        full_name=user_in.full_name,
        hashed_password=get_password_hash(user_in.password),
        role=user_in.role,
        is_active=True,
        enrolled_courses=cleaned_courses,
        academic_year=(user_in.academic_year or "").strip() or None if user_in.role == UserRole.STUDENT else None,
        semester=(user_in.semester or "").strip() or None if user_in.role == UserRole.STUDENT else None,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    # If student, create default accessibility profile
    if new_user.role == UserRole.STUDENT:
        profile = AccessibilityProfile(
            user_id=new_user.id,
            category=AccessibilityCategory.NONE
        )
        db.add(profile)
        db.commit()

    log_audit_action(db, new_user.id, "REGISTER", "user", str(new_user.id), {"email": new_user.email})
    return new_user


@router.post("/login", response_model=Token)
def login_user(user_credentials: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == user_credentials.email).first()
    if not user or not verify_password(user_credentials.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Inactive account.")

    access_token = create_access_token(
        data={"sub": str(user.id), "email": user.email, "role": user.role}
    )

    log_audit_action(db, user.id, "LOGIN", "auth", str(user.id))
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "role": user.role,
        "user_id": user.id,
        "full_name": user.full_name
    }


@router.post("/logout")
def logout_user(
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db)
):
    if current_user:
        log_audit_action(db, current_user.id, "LOGOUT", "auth", str(current_user.id))
    return {"message": "Successfully logged out."}


@router.get("/me", response_model=UserResponse)
def get_current_user_profile(current_user: User = Depends(get_current_user)):
    return current_user
