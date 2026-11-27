import enum, uuid
from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from ..db import Base

def uid(): return str(uuid.uuid4())
def now(): return datetime.now(timezone.utc)
class Role(str, enum.Enum): applicant="applicant"; helper="helper"; admin="admin"
class RequestStatus(str, enum.Enum): draft="draft"; pending="pending"; approved="approved"; rejected="rejected"; fulfilled="fulfilled"; closed="closed"
class User(Base):
    __tablename__="users"
    id: Mapped[str]=mapped_column(String(36), primary_key=True, default=uid)
    email: Mapped[str]=mapped_column(String(320), unique=True, index=True)
    password_hash: Mapped[str]=mapped_column(String(255))
    role: Mapped[Role]=mapped_column(Enum(Role), default=Role.applicant)
    is_active: Mapped[bool]=mapped_column(Boolean, default=True)
    created_at: Mapped[datetime]=mapped_column(DateTime(timezone=True), default=now)
class RefreshToken(Base):
    __tablename__="refresh_tokens"
    id: Mapped[str]=mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str]=mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str]=mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime]=mapped_column(DateTime(timezone=True))
    revoked: Mapped[bool]=mapped_column(Boolean, default=False)
class ApplicantProfile(Base):
    __tablename__="applicant_profiles"
    user_id: Mapped[str]=mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    display_name: Mapped[str|None]=mapped_column(String(100), nullable=True)
    verification_status: Mapped[str]=mapped_column(String(20), default="unverified")
class HelperProfile(Base):
    __tablename__="helper_profiles"
    user_id: Mapped[str]=mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    bio: Mapped[str|None]=mapped_column(Text, nullable=True)
class IdentityVerification(Base):
    __tablename__="identity_verifications"
    id: Mapped[str]=mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str]=mapped_column(ForeignKey("users.id"), index=True)
    status: Mapped[str]=mapped_column(String(20), default="pending")
    private_document_key: Mapped[str|None]=mapped_column(String(512), nullable=True)
    submitted_at: Mapped[datetime]=mapped_column(DateTime(timezone=True), default=now)
class Category(Base):
    __tablename__="categories"
    id: Mapped[str]=mapped_column(String(36), primary_key=True, default=uid)
    name: Mapped[str]=mapped_column(String(80), unique=True)
    is_active: Mapped[bool]=mapped_column(Boolean, default=True)
class AssistanceRequest(Base):
    __tablename__="assistance_requests"
    id: Mapped[str]=mapped_column(String(36), primary_key=True, default=uid)
    applicant_id: Mapped[str]=mapped_column(ForeignKey("users.id"), index=True)
    category_id: Mapped[str]=mapped_column(ForeignKey("categories.id"), index=True)
    title: Mapped[str]=mapped_column(String(160))
    description: Mapped[str]=mapped_column(Text)
    amount_kes: Mapped[int]=mapped_column(Integer, default=0)
    broad_region: Mapped[str|None]=mapped_column(String(100), nullable=True)
    status: Mapped[RequestStatus]=mapped_column(Enum(RequestStatus), default=RequestStatus.pending)
    created_at: Mapped[datetime]=mapped_column(DateTime(timezone=True), default=now)
class PublicationConsent(Base):
    __tablename__="publication_consents"
    id: Mapped[str]=mapped_column(String(36), primary_key=True, default=uid)
    request_id: Mapped[str]=mapped_column(ForeignKey("assistance_requests.id", ondelete="CASCADE"), index=True)
    applicant_id: Mapped[str]=mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    approved: Mapped[bool]=mapped_column(Boolean)
    policy_version: Mapped[str]=mapped_column(String(40))
    recorded_at: Mapped[datetime]=mapped_column(DateTime(timezone=True), default=now)
class SupportingDocument(Base):
    __tablename__="supporting_documents"
    id: Mapped[str]=mapped_column(String(36), primary_key=True, default=uid)
    request_id: Mapped[str]=mapped_column(ForeignKey("assistance_requests.id"), index=True)
    private_key: Mapped[str]=mapped_column(String(512))
class ContactRequest(Base):
    __tablename__="contact_requests"
    id: Mapped[str]=mapped_column(String(36), primary_key=True, default=uid)
    request_id: Mapped[str]=mapped_column(ForeignKey("assistance_requests.id"), index=True)
    helper_id: Mapped[str]=mapped_column(ForeignKey("users.id"))
    consent: Mapped[bool]=mapped_column(Boolean, default=False)
    channel: Mapped[str|None]=mapped_column(String(20), nullable=True)
    status: Mapped[str]=mapped_column(String(20), default="pending")
    created_at: Mapped[datetime]=mapped_column(DateTime(timezone=True), default=now)
class PrivateMessage(Base):
    __tablename__="private_messages"
    id: Mapped[str]=mapped_column(String(36), primary_key=True, default=uid)
    contact_request_id: Mapped[str]=mapped_column(ForeignKey("contact_requests.id"), index=True)
    sender_id: Mapped[str]=mapped_column(ForeignKey("users.id"))
    body: Mapped[str]=mapped_column(Text)
    created_at: Mapped[datetime]=mapped_column(DateTime(timezone=True), default=now)
class SavedRequest(Base):
    __tablename__="saved_requests"
    id: Mapped[str]=mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str]=mapped_column(ForeignKey("users.id"), index=True)
    request_id: Mapped[str]=mapped_column(ForeignKey("assistance_requests.id"), index=True)
    __table_args__=(UniqueConstraint("user_id","request_id"),)
class Donation(Base):
    __tablename__="donations"
    id: Mapped[str]=mapped_column(String(36), primary_key=True, default=uid)
    donor_id: Mapped[str|None]=mapped_column(ForeignKey("users.id"), nullable=True)
    request_id: Mapped[str]=mapped_column(ForeignKey("assistance_requests.id"), index=True)
    amount_kes: Mapped[int]=mapped_column(Integer)
    status: Mapped[str]=mapped_column(String(20), default="initiated")
class PaymentTransaction(Base):
    __tablename__="payment_transactions"
    id: Mapped[str]=mapped_column(String(36), primary_key=True, default=uid)
    donation_id: Mapped[str]=mapped_column(ForeignKey("donations.id"), index=True)
    provider: Mapped[str]=mapped_column(String(40), default="daraja")
    provider_reference: Mapped[str|None]=mapped_column(String(120), nullable=True)
    status: Mapped[str]=mapped_column(String(20), default="initiated")
class Refund(Base):
    __tablename__="refunds"
    id: Mapped[str]=mapped_column(String(36), primary_key=True, default=uid)
    payment_transaction_id: Mapped[str]=mapped_column(ForeignKey("payment_transactions.id"))
    amount_kes: Mapped[int]=mapped_column(Integer)
    status: Mapped[str]=mapped_column(String(20), default="pending")
class Disbursement(Base):
    __tablename__="disbursements"
    id: Mapped[str]=mapped_column(String(36), primary_key=True, default=uid)
    request_id: Mapped[str]=mapped_column(ForeignKey("assistance_requests.id"))
    amount_kes: Mapped[int]=mapped_column(Integer)
    status: Mapped[str]=mapped_column(String(20), default="pending")
class DirectAssistance(Base):
    __tablename__="direct_assistance"
    id: Mapped[str]=mapped_column(String(36), primary_key=True, default=uid)
    request_id: Mapped[str]=mapped_column(ForeignKey("assistance_requests.id"))
    contact_request_id: Mapped[str]=mapped_column(ForeignKey("contact_requests.id"))
    applicant_confirmed: Mapped[bool]=mapped_column(Boolean, default=False)
    amount_kes: Mapped[int|None]=mapped_column(Integer, nullable=True)
class Notification(Base):
    __tablename__="notifications"
    id: Mapped[str]=mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str]=mapped_column(ForeignKey("users.id"), index=True)
    body: Mapped[str]=mapped_column(String(500))
    read: Mapped[bool]=mapped_column(Boolean, default=False)
    created_at: Mapped[datetime]=mapped_column(DateTime(timezone=True), default=now)
class Complaint(Base):
    __tablename__="complaints"
    id: Mapped[str]=mapped_column(String(36), primary_key=True, default=uid)
    reporter_id: Mapped[str]=mapped_column(ForeignKey("users.id"))
    request_id: Mapped[str|None]=mapped_column(ForeignKey("assistance_requests.id"), nullable=True)
    body: Mapped[str]=mapped_column(Text)
    status: Mapped[str]=mapped_column(String(20), default="open")
class PromotionCampaign(Base):
    __tablename__="promotion_campaigns"
    id: Mapped[str]=mapped_column(String(36), primary_key=True, default=uid)
    name: Mapped[str]=mapped_column(String(100))
    amount_kes: Mapped[int]=mapped_column(Integer)
    budget_cap_kes: Mapped[int]=mapped_column(Integer)
    eligible_role: Mapped[str]=mapped_column(String(20), default="applicant")
    active: Mapped[bool]=mapped_column(Boolean, default=False)
class PromotionCredit(Base):
    __tablename__="promotion_credits"
    id: Mapped[str]=mapped_column(String(36), primary_key=True, default=uid)
    campaign_id: Mapped[str]=mapped_column(ForeignKey("promotion_campaigns.id"))
    user_id: Mapped[str]=mapped_column(ForeignKey("users.id"))
    amount_kes: Mapped[int]=mapped_column(Integer)
    status: Mapped[str]=mapped_column(String(20), default="eligible")
class AuditLog(Base):
    __tablename__="audit_logs"
    id: Mapped[str]=mapped_column(String(36), primary_key=True, default=uid)
    actor_id: Mapped[str|None]=mapped_column(ForeignKey("users.id"), nullable=True)
    action: Mapped[str]=mapped_column(String(100))
    resource_type: Mapped[str]=mapped_column(String(80))
    resource_id: Mapped[str|None]=mapped_column(String(36), nullable=True)
    created_at: Mapped[datetime]=mapped_column(DateTime(timezone=True), default=now)
