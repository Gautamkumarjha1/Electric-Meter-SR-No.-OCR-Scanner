from datetime import datetime, timezone
from typing import Optional
import os
import re
from zoneinfo import ZoneInfo

from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import String, cast, func
from sqlalchemy.orm import Session

from database import Base, SessionLocal, engine, get_db
from database_model import (
    AdminUser,
    Complaint,
    MasterDataNawada,
    MeterInspection,
    MeterRecord,
    SecurityActivity,
)
from model import (
    AdminLoginRequest,
    AdminRegisterRequest,
    ChangePasswordRequest,
    ComplaintCreateResponse,
    ComplaintStatusUpdate,
    MeterVerifyResponse,
    ProfileUpdateRequest,
    TokenResponse,
)

UPLOAD_DIR = os.path.join(os.path.dirname(__file__), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)

IST = ZoneInfo("Asia/Kolkata")

app = FastAPI(title="SBPDCL Meter Management API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")


# ==================== HELPER FUNCTIONS ====================

def format_ist(dt: Optional[datetime], fmt: str = "%d/%m/%Y, %I:%M:%S %p") -> str:
    """Convert a UTC/naive DB timestamp to IST (Asia/Kolkata) for display."""
    if not dt:
        return ""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(IST).strftime(fmt)


def clean_meter_key(value: str) -> str:
    """Strip spaces, hyphens, and punctuation, and uppercase for safe matching."""
    return re.sub(r"[^A-Z0-9]", "", str(value or "").upper())


def get_meter_source_model(db: Session):
    """Use master_data_nawada when populated, otherwise fall back to meter_records."""
    nawada_count = db.query(func.count(MasterDataNawada.meter_no)).scalar() or 0
    if nawada_count > 0:
        return MasterDataNawada
    return MeterRecord


def serialize_meter_record(record) -> dict:
    """Convert a MeterSource ORM row into a dict before any commit/expiration."""
    return {
        "METER_NO": record.meter_no,
        "MERER_MAKE": record.meter_make,
        "METER_DIGIT": record.meter_digit,
        "CA_NUMBER": record.ca_number,
        "ACCOUNT_NO": record.account_no,
        "CONSUMER_NAME": record.consumer_name,
        "CONSUMER_STATUS": record.consumer_status,
        "MOBILE_NO": record.mobile_no,
        "CIRCLE": record.circle,
        "DIVISION": record.division,
        "SUB_DIVISION": record.sub_division,
        "SECTION": record.section,
        "ADDRESS_1": record.address_1,
        "ADDRESS_2": record.address_2,
        "ADDRESS_3": record.address_3,
        "CONNECTION_TYPE": record.connection_type,
        "CONSUMER_TYPE": record.consumer_type,
        "CONTRACTED_LOAD": record.contracted_load,
        "LOAD_UNIT": record.load_unit,
        "METERED_UNMETERED": record.metered_unmetered,
        "METER_CHANGE_DATE": record.meter_change_date,
    }


def log_security_activity(db: Session, user_id: str, activity: str, status: str = "Successful") -> None:
    """Insert an audit entry into the security_activities table."""
    db.add(SecurityActivity(user_id=user_id, activity=activity, status=status))
    db.commit()


def seed_default_admin(db: Session) -> None:
    """Create a default administrator account if it does not already exist."""
    admin_id = os.getenv("SBPDCL_ADMIN_ID", "ADMIN001")
    admin_pass = os.getenv("SBPDCL_ADMIN_PASSWORD", "Admin@123")
    if not db.query(AdminUser).filter(AdminUser.user_id == admin_id).first():
        db.add(
            AdminUser(
                user_id=admin_id,
                full_name="Administrator",
                email="admin@sbpdcl.local",
                mobile="9000000000",
                designation="System Administrator",
                password_hash=admin_pass,
                role="admin",
            )
        )
        db.commit()


# ==================== STARTUP & HEALTH ====================

@app.on_event("startup")
def on_startup() -> None:
    """Create database tables and seed the default admin on server startup."""
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_default_admin(db)
    finally:
        db.close()


@app.get("/health")
def health_check() -> dict:
    """Simple liveness endpoint to confirm the API is running."""
    return {"status": "ok", "service": "sbpdcl-backend"}


# ==================== AUTHENTICATION & USER PROFILE ====================

@app.post("/auth/register", response_model=TokenResponse)
def register_user(payload: AdminRegisterRequest, db: Session = Depends(get_db)):
    uid = payload.userid.strip()

    if db.query(AdminUser).filter(func.lower(AdminUser.user_id) == uid.lower()).first():
        raise HTTPException(status_code=400, detail="User ID already exists.")
    if db.query(AdminUser).filter(func.lower(AdminUser.email) == payload.email.lower()).first():
        raise HTTPException(status_code=400, detail="Email already exists.")

    user = AdminUser(
        user_id=uid,
        full_name=payload.fullname.strip(),
        email=payload.email.strip(),
        mobile=payload.mobile.strip(),
        designation="Lineman / Field Officer",
        password_hash=payload.password,
        role="lineman",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    log_security_activity(db, user.user_id, "Account created")

    return TokenResponse(
        user_id=user.user_id,
        name=user.full_name,
        email=user.email,
        mobile=user.mobile,
        designation=user.designation,
        role=user.role,
        photo=user.photo_url or "",
    )


@app.post("/auth/login", response_model=TokenResponse)
def login_user(payload: AdminLoginRequest, db: Session = Depends(get_db)):
    uid = payload.userid.strip()
    user = db.query(AdminUser).filter(func.lower(AdminUser.user_id) == uid.lower()).first()

    if not user or user.password_hash != payload.password:
        if user:
            log_security_activity(db, user.user_id, "Failed login attempt", status="Failed")
        raise HTTPException(status_code=401, detail="Invalid User ID or Password.")

    log_security_activity(db, user.user_id, "Login successful")
    return TokenResponse(
        user_id=user.user_id,
        name=user.full_name,
        email=user.email,
        mobile=user.mobile,
        designation=user.designation,
        role=user.role,
        photo=user.photo_url or "",
    )


@app.put("/users/{user_id}/profile", response_model=TokenResponse)
def update_profile(user_id: str, payload: ProfileUpdateRequest, db: Session = Depends(get_db)):
    user = db.query(AdminUser).filter(AdminUser.user_id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    user.full_name = payload.name.strip()
    user.email = payload.email.strip()
    user.mobile = payload.mobile.strip()
    user.designation = payload.designation.strip()
    if payload.photo is not None:
        user.photo_url = payload.photo

    db.commit()
    db.refresh(user)
    log_security_activity(db, user.user_id, "Profile updated")

    return TokenResponse(
        user_id=user.user_id,
        name=user.full_name,
        email=user.email,
        mobile=user.mobile,
        designation=user.designation,
        role=user.role,
        photo=user.photo_url or "",
    )


@app.post("/users/{user_id}/change-password")
def change_password(user_id: str, payload: ChangePasswordRequest, db: Session = Depends(get_db)):
    user = db.query(AdminUser).filter(AdminUser.user_id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    if user.password_hash != payload.current_password:
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    if payload.new_password == payload.current_password:
        raise HTTPException(status_code=400, detail="New password must be different.")

    user.password_hash = payload.new_password
    db.commit()
    log_security_activity(db, user.user_id, "Password changed")
    return {"message": "Password updated successfully."}


@app.get("/users/{user_id}/security-activity")
def get_security_activity(user_id: str, db: Session = Depends(get_db)):
    rows = (
        db.query(SecurityActivity)
        .filter(SecurityActivity.user_id == user_id)
        .order_by(SecurityActivity.id.desc())
        .limit(50)
        .all()
    )
    return [
        {
            "id": r.id,
            "activity": r.activity,
            "date": format_ist(r.created_at),
            "status": r.status,
        }
        for r in rows
    ]


# ==================== DASHBOARD SUMMARY ====================

@app.get("/dashboard/summary")
def get_dashboard_summary(db: Session = Depends(get_db)):
    """Aggregate meter counts, inspection counts, and the 10 latest inspections."""
    MeterSource = get_meter_source_model(db)

    meter_count_col = (
        MeterSource.meter_no if MeterSource is MasterDataNawada else MeterSource.id
    )
    total_meters = db.query(func.count(meter_count_col)).scalar() or 0
    total_consumers = (
        db.query(func.count(func.distinct(MeterSource.ca_number)))
        .filter(
            MeterSource.ca_number.isnot(None),
            cast(MeterSource.ca_number, String) != "",
        )
        .scalar()
        or 0
    )
    total_inspections = db.query(func.count(MeterInspection.id)).scalar() or 0
    pending_inspections = (
        db.query(func.count(MeterInspection.id))
        .filter(MeterInspection.outcome != "Verified")
        .scalar()
        or 0
    )

    recent_inspections = (
        db.query(MeterInspection)
        .order_by(MeterInspection.id.desc())
        .limit(10)
        .all()
    )

    recent = []
    for insp in recent_inspections:
        key = clean_meter_key(insp.meter_no)
        rec = (
            db.query(MeterSource)
            .filter(func.upper(func.trim(cast(MeterSource.meter_no, String))) == key)
            .first()
            if key
            else None
        )
        recent.append(
            {
                "consumer_name": rec.consumer_name if rec and rec.consumer_name else "—",
                "meter_no": insp.meter_no,
                "section": rec.section if rec and rec.section else "—",
                "date": format_ist(insp.created_at),
                "status": insp.outcome,
                "method": insp.method,
            }
        )

    return {
        "total_meters": total_meters,
        "total_consumers": total_consumers,
        "total_inspections": total_inspections,
        "pending_inspections": pending_inspections,
        "recent_inspections": recent,
    }


# ==================== METER VERIFICATION & PHOTO UPLOAD ====================

@app.get("/meters/verify", response_model=MeterVerifyResponse)
def verify_meter(
    meter_no: str,
    method: str = "Manual",
    user_id: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """Look up a meter serial number in the master database and record the inspection."""
    key = clean_meter_key(meter_no)
    if not key:
        raise HTTPException(status_code=400, detail="Meter serial number is required.")

    MeterSource = get_meter_source_model(db)
    matches = (
        db.query(MeterSource)
        .filter(
            MeterSource.meter_no.isnot(None),
            func.upper(func.trim(cast(MeterSource.meter_no, String))) == key,
        )
        .all()
    )

    if not matches:
        outcome, record_dict = "Not found", None
    elif len(matches) > 1:
        outcome, record_dict = "Ambiguous", None
    else:
        outcome, record_dict = "Verified", serialize_meter_record(matches[0])

    db.add(
        MeterInspection(
            meter_no=meter_no.strip(),
            method=method,
            outcome=outcome,
            scanned_by=user_id,
        )
    )
    db.commit()

    return MeterVerifyResponse(outcome=outcome, match_count=len(matches), record=record_dict)


@app.post("/meters/upload-photo")
async def upload_meter_photo(
    file: UploadFile = File(...),
    meter_no: Optional[str] = Form(default=None),
    user_id: Optional[str] = Form(default=None),
    db: Session = Depends(get_db),
):
    """Save an uploaded meter photo and optionally verify & log a meter number."""
    ext = os.path.splitext(file.filename or "meter.jpg")[1].lower() or ".jpg"
    safe_name = f"meter_{datetime.utcnow().strftime('%Y%m%d%H%M%S%f')}{ext}"
    save_path = os.path.join(UPLOAD_DIR, safe_name)

    with open(save_path, "wb") as f:
        f.write(await file.read())

    photo_url = f"/uploads/{safe_name}"
    matched_record = None
    outcome = "Photo Uploaded"

    if meter_no and clean_meter_key(meter_no):
        key = clean_meter_key(meter_no)
        MeterSource = get_meter_source_model(db)
        matches = (
            db.query(MeterSource)
            .filter(
                MeterSource.meter_no.isnot(None),
                func.upper(func.trim(cast(MeterSource.meter_no, String))) == key,
            )
            .all()
        )
        outcome = "Verified" if len(matches) == 1 else ("Ambiguous" if len(matches) > 1 else "Not found")
        if len(matches) == 1:
            rec = matches[0]
            matched_record = {
                "METER_NO": rec.meter_no,
                "MERER_MAKE": rec.meter_make,
                "CONSUMER_NAME": rec.consumer_name,
                "CA_NUMBER": rec.ca_number,
                "SECTION": rec.section,
            }

        db.add(
            MeterInspection(
                meter_no=meter_no.strip(),
                method="OCR Photo",
                outcome=outcome,
                photo_url=photo_url,
                scanned_by=user_id,
            )
        )
        db.commit()

    return {"photo_url": photo_url, "outcome": outcome, "record": matched_record}


# ==================== COMPLAINTS ====================

@app.post("/complaints", response_model=ComplaintCreateResponse)
async def create_complaint(
    user_id: str = Form(...),
    name: str = Form(...),
    email: str = Form(default=""),
    mobile: str = Form(default=""),
    subject: str = Form(...),
    department: str = Form(...),
    priority: str = Form(default="Medium"),
    message: str = Form(...),
    attachment: Optional[UploadFile] = File(default=None),
    db: Session = Depends(get_db),
):
    attachment_name, attachment_url = "", ""

    if attachment and attachment.filename:
        content = await attachment.read()
        if len(content) > 1024 * 1024:
            raise HTTPException(status_code=400, detail="Attachment must be 1 MB or smaller.")
        ext = os.path.splitext(attachment.filename)[1].lower()
        stored = f"cmp_{datetime.utcnow().strftime('%Y%m%d%H%M%S%f')}{ext}"
        with open(os.path.join(UPLOAD_DIR, stored), "wb") as f:
            f.write(content)
        attachment_name = attachment.filename
        attachment_url = f"/uploads/{stored}"

    ref_id = "CMP-" + str(int(datetime.utcnow().timestamp() * 1000))[-8:]
    complaint = Complaint(
        reference_id=ref_id,
        user_id=user_id.strip(),
        full_name=name.strip(),
        email=email.strip(),
        mobile=mobile.strip(),
        subject=subject.strip(),
        department=department.strip(),
        priority=priority.strip(),
        message=message.strip(),
        attachment_name=attachment_name,
        attachment_url=attachment_url,
        status="Submitted",
    )
    db.add(complaint)
    db.commit()
    db.refresh(complaint)

    return ComplaintCreateResponse(
        id=complaint.id,
        reference_id=complaint.reference_id,
        user_id=complaint.user_id,
        name=complaint.full_name,
        subject=complaint.subject,
        department=complaint.department,
        priority=complaint.priority,
        message=complaint.message,
        attachment_name=complaint.attachment_name,
        attachment_url=complaint.attachment_url,
        status=complaint.status,
        admin_remark=complaint.admin_remark or "",
        date=format_ist(complaint.created_at, "%d/%m/%Y"),
    )


@app.get("/complaints")
def list_complaints(user_id: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(Complaint)
    if user_id:
        user = db.query(AdminUser).filter(AdminUser.user_id == user_id).first()
        if not user or user.role != "admin":
            q = q.filter(Complaint.user_id == user_id)

    rows = q.order_by(Complaint.id.desc()).all()
    return [
        {
            "id": r.id,
            "reference_id": r.reference_id,
            "user_id": r.user_id,
            "name": r.full_name,
            "subject": r.subject,
            "department": r.department,
            "priority": r.priority,
            "message": r.message,
            "attachment_name": r.attachment_name,
            "attachment_url": r.attachment_url,
            "status": r.status,
            "admin_remark": r.admin_remark or "",
            "date": format_ist(r.created_at, "%d/%m/%Y"),
        }
        for r in rows
    ]


@app.patch("/complaints/{reference_id}/status")
def update_complaint_status(
    reference_id: str,
    payload: ComplaintStatusUpdate,
    db: Session = Depends(get_db),
):
    complaint = db.query(Complaint).filter(Complaint.reference_id == reference_id).first()
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found.")

    complaint.status = payload.status.strip()
    complaint.admin_remark = (payload.admin_remark or "").strip()
    db.commit()
    return {
        "reference_id": complaint.reference_id,
        "status": complaint.status,
        "admin_remark": complaint.admin_remark,
    }