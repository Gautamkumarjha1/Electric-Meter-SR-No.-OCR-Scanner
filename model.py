from typing import Any, Dict, Optional
from pydantic import BaseModel, Field


class AdminLoginRequest(BaseModel):
    userid: str
    password: str


class AdminRegisterRequest(BaseModel):
    fullname: str
    userid: str
    email: str
    mobile: str
    password: str


class ProfileUpdateRequest(BaseModel):
    name: str
    email: str
    mobile: str
    designation: str = "Administrator"
    photo: Optional[str] = None


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


class TokenResponse(BaseModel):
    user_id: str
    name: str
    email: str
    mobile: str
    designation: str
    role: str
    photo: str = ""


class MeterVerifyResponse(BaseModel):
    outcome: str
    match_count: int
    record: Optional[Dict[str, Any]] = None


class ComplaintCreateResponse(BaseModel):
    id: int
    reference_id: str
    user_id: str
    name: str
    subject: str
    department: str
    priority: str
    message: str
    attachment_name: str = ""
    attachment_url: str = ""
    status: str
    admin_remark: str = ""
    date: str


class ComplaintStatusUpdate(BaseModel):
    status: str = Field(..., min_length=1, max_length=32)
    admin_remark: Optional[str] = ""