import hashlib,re
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session
from ..db import get_db
from ..models.entities import *
from ..schemas import *
from ..security import *

router=APIRouter()
_PUBLIC_PRIVATE_PATTERNS=(
    re.compile(r'(?<![\w.+-])[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}(?![\w.-])'),
    re.compile(r'(?<!\w)(?:\+?254[ -]?(?:7|1)\d(?:[ -]?\d){7}|0(?:7|1)\d(?:[ -]?\d){7})(?!\w)'),
    re.compile(r'\b(?:house|plot|apartment|apt|flat|unit|room|block)\s*(?:no\.?\s*)?\d+[A-Za-z]?\b',re.I),
    re.compile(r'\b\d+\s+[^,\n.]{1,60}\b(?:street|road|avenue|lane|drive|estate|close|court|terrace)\b',re.I),
    re.compile(r'\b(?:national\s+id|id\s*(?:no(?:\.?|number)?|number)|passport\s*(?:no(?:\.?|number)?|number))\s*[:#-]?\s*[A-Z0-9-]{6,}\b',re.I),
)
def contains_private_story_data(*parts:str|None)->bool:
    text=' '.join(part for part in parts if part)
    return any(pattern.search(text) for pattern in _PUBLIC_PRIVATE_PATTERNS)

@router.post('/auth/register',status_code=201)
def register(data:RegisterIn,request:Request,db:Session=Depends(get_db)):
    # Rate limiting is not implemented; do not expose this pre-production service for real accounts.
    if db.scalar(select(User).where(User.email==data.email.lower())): raise HTTPException(409,'Account already exists')
    u=User(email=data.email.lower(),password_hash=hash_password(data.password),role=Role(data.role)); db.add(u); db.flush()
    db.add(ApplicantProfile(user_id=u.id) if u.role==Role.applicant else HelperProfile(user_id=u.id)); db.add(AuditLog(actor_id=u.id,action='register',resource_type='user',resource_id=u.id)); db.commit()
    return {"id":u.id,"email":u.email,"role":u.role.value}
@router.post('/auth/login')
def login(data:LoginIn,db:Session=Depends(get_db)):
    u=db.scalar(select(User).where(User.email==data.email.lower()))
    if not u or not u.is_active or not verify_password(data.password,u.password_hash): raise HTTPException(401,'Invalid email or password')
    return issue_tokens(u,db)
@router.post('/auth/refresh')
def refresh(data:RefreshIn,db:Session=Depends(get_db)):
    digest=hashlib.sha256(data.refresh_token.encode()).hexdigest(); token=db.scalar(select(RefreshToken).where(RefreshToken.token_hash==digest))
    if not token or token.revoked or token.expires_at.replace(tzinfo=timezone.utc)<=datetime.now(timezone.utc): raise HTTPException(401,'Invalid refresh token')
    user=db.get(User,token.user_id)
    if not user or not user.is_active:
        token.revoked=True; db.commit(); raise HTTPException(401,'Invalid refresh token')
    token.revoked=True; db.commit(); return issue_tokens(user,db)
@router.post('/auth/logout',status_code=204)
def logout(data:RefreshIn,user:User=Depends(current_user),db:Session=Depends(get_db)):
    token=db.scalar(select(RefreshToken).where(RefreshToken.token_hash==hashlib.sha256(data.refresh_token.encode()).hexdigest(),RefreshToken.user_id==user.id))
    if token: token.revoked=True; db.commit()
@router.get('/auth/me')
def me(user:User=Depends(current_user)): return {"id":user.id,"email":user.email,"role":user.role.value}
@router.get('/categories')
def categories(db:Session=Depends(get_db)): return [{"id":c.id,"name":c.name} for c in db.scalars(select(Category).where(Category.is_active==True)).all()]
@router.post('/admin/categories',status_code=201)
def add_category(data:CategoryIn,user:User=Depends(require_roles(Role.admin)),db:Session=Depends(get_db)):
    c=Category(name=data.name.strip()); db.add(c); db.commit(); db.refresh(c); return {"id":c.id,"name":c.name}
@router.get('/requests')
def list_requests(category_id:str|None=None,limit:int=20,offset:int=0,db:Session=Depends(get_db)):
    stmt=select(AssistanceRequest).where(AssistanceRequest.status==RequestStatus.approved)
    if category_id: stmt=stmt.where(AssistanceRequest.category_id==category_id)
    rows=db.scalars(stmt.order_by(AssistanceRequest.created_at.desc()).offset(max(0,offset)).limit(min(max(1,limit),100))).all()
    return [{"id":r.id,"category_id":r.category_id,"title":r.title,"description":r.description,"amount_kes":r.amount_kes,"broad_region":r.broad_region,"status":r.status.value} for r in rows]
@router.post('/requests',status_code=201)
def create_request(data:RequestIn,user:User=Depends(require_roles(Role.applicant)),db:Session=Depends(get_db)):
    if contains_private_story_data(data.title,data.description,data.broad_region): raise HTTPException(422,'Remove personal email, phone, exact address, or identity number from the public story')
    category=db.get(Category,data.category_id)
    if not category or not category.is_active: raise HTTPException(400,'Unknown or inactive category')
    row=AssistanceRequest(applicant_id=user.id,**data.model_dump()); db.add(row); db.flush(); db.add(AuditLog(actor_id=user.id,action='create',resource_type='assistance_request',resource_id=row.id)); db.commit(); db.refresh(row)
    return {"id":row.id,"status":row.status.value}
@router.get('/requests/mine')
def mine(user:User=Depends(require_roles(Role.applicant)),db:Session=Depends(get_db)):
    return [{"id":r.id,"title":r.title,"status":r.status.value,"amount_kes":r.amount_kes} for r in db.scalars(select(AssistanceRequest).where(AssistanceRequest.applicant_id==user.id)).all()]
@router.get('/admin/requests')
def admin_requests(user:User=Depends(require_roles(Role.admin)),db:Session=Depends(get_db)):
    rows=db.scalars(select(AssistanceRequest).where(AssistanceRequest.status==RequestStatus.pending).order_by(AssistanceRequest.created_at)).all()
    return [{"id":r.id,"title":r.title,"status":r.status.value,"amount_kes":r.amount_kes} for r in rows]
@router.post('/requests/{request_id}/moderate')
def moderate(request_id:str,decision:Literal['approved','rejected'],user:User=Depends(require_roles(Role.admin)),db:Session=Depends(get_db)):
    row=db.get(AssistanceRequest,request_id)
    if not row: raise HTTPException(404,'Not found')
    if row.status!=RequestStatus.pending: raise HTTPException(409,'Only pending requests can be moderated')
    if decision=='approved':
        profile=db.get(ApplicantProfile,row.applicant_id)
        if not profile or profile.verification_status!='verified': raise HTTPException(409,'Applicant verification is required before publication')
        if contains_private_story_data(row.title,row.description,row.broad_region): raise HTTPException(409,'Remove private contact, address, or identity details before publication')
    row.status=RequestStatus(decision); db.add(AuditLog(actor_id=user.id,action=decision,resource_type='assistance_request',resource_id=row.id)); db.commit(); return {"id":row.id,"status":row.status.value}
@router.post('/contact-requests',status_code=201)
def request_contact(data:ContactIn,user:User=Depends(require_roles(Role.helper)),db:Session=Depends(get_db)):
    target=db.get(AssistanceRequest,data.request_id)
    if not target or target.status!=RequestStatus.approved: raise HTTPException(404,'Request not found')
    cr=ContactRequest(request_id=target.id,helper_id=user.id); db.add(cr); db.commit(); db.refresh(cr); return {"id":cr.id,"status":"pending","consent":False}
@router.post('/contact-requests/{contact_id}/consent')
def consent(contact_id:str,data:ConsentIn,user:User=Depends(require_roles(Role.applicant)),db:Session=Depends(get_db)):
    cr=db.get(ContactRequest,contact_id); req=db.get(AssistanceRequest,cr.request_id) if cr else None
    if not cr or not req or req.applicant_id!=user.id: raise HTTPException(404,'Contact request not found')
    if data.approved and not data.channel: raise HTTPException(422,'Choose a contact channel when approving')
    cr.consent=data.approved; cr.channel=data.channel if data.approved else None; cr.status='approved' if data.approved else 'declined'; db.add(AuditLog(actor_id=user.id,action='contact_consent_'+cr.status,resource_type='contact_request',resource_id=cr.id)); db.commit(); return {"id":cr.id,"status":cr.status,"channel":cr.channel}
@router.get('/contact-requests/mine')
def my_contact_requests(user:User=Depends(require_roles(Role.applicant)),db:Session=Depends(get_db)):
    rows=db.execute(select(ContactRequest,AssistanceRequest).join(AssistanceRequest,ContactRequest.request_id==AssistanceRequest.id).where(AssistanceRequest.applicant_id==user.id).order_by(ContactRequest.created_at.desc())).all()
    return [{"id":contact.id,"request_id":request.id,"title":request.title,"status":contact.status,"consent":contact.consent,"channel":contact.channel,"created_at":contact.created_at} for contact,request in rows]
@router.post('/contact-requests/{contact_id}/messages',status_code=201)
def send_message(contact_id:str,data:MessageIn,user:User=Depends(current_user),db:Session=Depends(get_db)):
    cr=db.get(ContactRequest,contact_id); req=db.get(AssistanceRequest,cr.request_id) if cr else None
    if not cr or not req or not cr.consent or cr.status!='approved' or user.id not in (cr.helper_id,req.applicant_id): raise HTTPException(403,'Messaging requires approved applicant consent')
    m=PrivateMessage(contact_request_id=cr.id,sender_id=user.id,body=data.body); db.add(m); db.commit(); db.refresh(m); return {"id":m.id,"created_at":m.created_at}
@router.get('/contact-requests/{contact_id}/messages')
def get_messages(contact_id:str,user:User=Depends(current_user),db:Session=Depends(get_db)):
    cr=db.get(ContactRequest,contact_id); req=db.get(AssistanceRequest,cr.request_id) if cr else None
    if not cr or not req or not cr.consent or user.id not in (cr.helper_id,req.applicant_id): raise HTTPException(403,'Messaging requires approved applicant consent')
    return [{"id":m.id,"sender_id":m.sender_id,"body":m.body,"created_at":m.created_at} for m in db.scalars(select(PrivateMessage).where(PrivateMessage.contact_request_id==cr.id).order_by(PrivateMessage.created_at)).all()]
@router.post('/saved-requests/{request_id}',status_code=201)
def save_request(request_id:str,user:User=Depends(require_roles(Role.helper)),db:Session=Depends(get_db)):
    row=db.get(AssistanceRequest,request_id)
    if not row or row.status!=RequestStatus.approved: raise HTTPException(404,'Request not found')
    if not db.scalar(select(SavedRequest).where(SavedRequest.user_id==user.id,SavedRequest.request_id==request_id)): db.add(SavedRequest(user_id=user.id,request_id=request_id)); db.commit()
    return {"saved":True}
@router.get('/saved-requests')
def my_saved_requests(user:User=Depends(require_roles(Role.helper)),db:Session=Depends(get_db)):
    rows=db.scalars(select(AssistanceRequest).join(SavedRequest,SavedRequest.request_id==AssistanceRequest.id).where(SavedRequest.user_id==user.id,AssistanceRequest.status==RequestStatus.approved).order_by(AssistanceRequest.created_at.desc())).all()
    return [{"id":r.id,"category_id":r.category_id,"title":r.title,"description":r.description,"amount_kes":r.amount_kes,"broad_region":r.broad_region,"status":r.status.value} for r in rows]
@router.delete('/saved-requests/{request_id}',status_code=204)
def unsave_request(request_id:str,user:User=Depends(require_roles(Role.helper)),db:Session=Depends(get_db)):
    row=db.scalar(select(SavedRequest).where(SavedRequest.user_id==user.id,SavedRequest.request_id==request_id))
    if row: db.delete(row); db.commit()
@router.post('/complaints',status_code=201)
def complaint(data:ComplaintIn,user:User=Depends(current_user),db:Session=Depends(get_db)):
    row=Complaint(reporter_id=user.id,**data.model_dump()); db.add(row); db.commit(); db.refresh(row); return {"id":row.id,"status":row.status}
@router.get('/notifications')
def notifications(user:User=Depends(current_user),db:Session=Depends(get_db)):
    return [{"id":n.id,"body":n.body,"read":n.read,"created_at":n.created_at} for n in db.scalars(select(Notification).where(Notification.user_id==user.id).order_by(Notification.created_at.desc()).limit(100)).all()]
@router.post('/donations',status_code=202)
def donate(data:DonationIn,db:Session=Depends(get_db)):
    # Payment provider integration is intentionally fail-closed; initiation is not settlement.
    from ..config import settings
    if not all((settings.daraja_base_url,settings.daraja_consumer_key,settings.daraja_consumer_secret,settings.daraja_shortcode,settings.daraja_passkey,settings.daraja_callback_url)):
        raise HTTPException(503,'Daraja is not configured; no payment was initiated')
    raise HTTPException(503,'Daraja adapter is not enabled until provider credentials and callback verification are independently reviewed')
@router.get('/donations/mine')
def my_donations(user:User=Depends(require_roles(Role.helper)),db:Session=Depends(get_db)):
    rows=db.scalars(select(Donation).where(Donation.donor_id==user.id).order_by(Donation.id.desc())).all()
    return [{"id":d.id,"request_id":d.request_id,"amount_kes":d.amount_kes,"status":d.status} for d in rows]
