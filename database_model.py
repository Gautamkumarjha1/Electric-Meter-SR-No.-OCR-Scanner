from datetime import datetime
from sqlalchemy import BigInteger, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from database import Base


class AdminUser(Base):
    __tablename__ = "admin_users"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(String(64), unique=True, nullable=False, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(150), unique=True, nullable=False, index=True)
    mobile = Column(String(20), nullable=False)
    designation = Column(String(120), default="Administrator")
    password_hash = Column(String(255), nullable=False)
    role = Column(String(32), default="lineman")
    photo_url = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    complaints = relationship("Complaint", back_populates="user")
    activities = relationship("SecurityActivity", back_populates="user")


class MeterRecord(Base):
    __tablename__ = "meter_records"

    id = Column(Integer, primary_key=True, index=True)
    meter_no = Column(String(100), nullable=False, index=True)
    meter_make = Column(String(100), default="")
    meter_digit = Column(String(32), default="")
    ca_number = Column(String(100), default="", index=True)
    account_no = Column(String(100), default="")
    consumer_name = Column(String(180), default="")
    consumer_status = Column(String(64), default="")
    mobile_no = Column(String(32), default="")
    circle = Column(String(120), default="")
    division = Column(String(120), default="")
    sub_division = Column(String(120), default="")
    section = Column(String(120), default="")
    address_1 = Column(Text, default="")
    address_2 = Column(Text, default="")
    address_3 = Column(Text, default="")
    connection_type = Column(String(100), default="")
    consumer_type = Column(String(100), default="")
    contracted_load = Column(String(64), default="")
    load_unit = Column(String(32), default="")
    metered_unmetered = Column(String(64), default="")
    meter_change_date = Column(String(64), default="")


class MasterDataNawada(Base):
    __tablename__ = "master_data_nawada"

    meter_no = Column("METER_NO", String(100), primary_key=True, nullable=False, index=True)
    meter_make = Column("MERER_MAKE", String(100), nullable=True)
    meter_digit = Column("METER_DIGIT", String(100), nullable=True)
    ca_number = Column("CA_NUMBER", BigInteger, primary_key=True, nullable=False, index=True)
    account_no = Column("ACCOUNT_NO", String(100), nullable=True)
    consumer_name = Column("CONSUMER_NAME", String(180), nullable=True)
    consumer_status = Column("CONSUMER_STATUS", String(64), nullable=True)
    mobile_no = Column("MOBILE_NO", String(32), nullable=True)
    circle = Column("CIRCLE", String(120), nullable=True)
    division = Column("DIVISION", String(120), nullable=True)
    sub_division = Column("SUB_DIVISION", String(120), nullable=True)
    section = Column("SECTION", String(120), nullable=True)
    address_1 = Column("ADDRESS_1", Text, nullable=True)
    address_2 = Column("ADDRESS_2", Text, nullable=True)
    address_3 = Column("ADDRESS_3", Text, nullable=True)
    connection_type = Column("CONNECTION_TYPE", String(100), nullable=True)
    consumer_type = Column("CONSUMER_TYPE", String(100), nullable=True)
    contracted_load = Column("CONTRACTED_LOAD", String(64), nullable=True)
    load_unit = Column("LOAD_UNIT", String(32), nullable=True)
    metered_unmetered = Column("METERED_UNMETERED", String(64), nullable=True)
    meter_change_date = Column("METER_CHANGE_DATE", String(64), nullable=True)


class MeterInspection(Base):
    __tablename__ = "meter_inspections"

    id = Column(Integer, primary_key=True, index=True)
    meter_no = Column(String(100), nullable=False, index=True)
    method = Column(String(64), default="Manual")
    outcome = Column(String(64), default="Pending")
    photo_url = Column(Text, default="")
    scanned_by = Column(String(64), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Complaint(Base):
    __tablename__ = "complaints"

    id = Column(Integer, primary_key=True, index=True)
    reference_id = Column(String(32), unique=True, nullable=False, index=True)
    user_id = Column(String(64), ForeignKey("admin_users.user_id"), nullable=False, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(150), default="")
    mobile = Column(String(20), default="")
    subject = Column(String(150), nullable=False)
    department = Column(String(100), nullable=False)
    priority = Column(String(32), default="Medium")
    message = Column(Text, nullable=False)
    attachment_name = Column(String(255), default="")
    attachment_url = Column(Text, default="")
    status = Column(String(32), default="Submitted")
    admin_remark = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    user = relationship("AdminUser", back_populates="complaints")


class SecurityActivity(Base):
    __tablename__ = "security_activities"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(String(64), ForeignKey("admin_users.user_id"), nullable=False, index=True)
    activity = Column(String(180), nullable=False)
    status = Column(String(64), default="Successful")
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    user = relationship("AdminUser", back_populates="activities")