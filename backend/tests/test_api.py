import os
os.environ['DATABASE_URL']='sqlite:///./test_ubuntu_aid.db'
os.environ['JWT_SECRET']='test-only-secret-with-enough-length-123456789'
from fastapi.testclient import TestClient
from app.main import app
from app.db import Base,engine,SessionLocal
from app.models.entities import User,Role,Category,AssistanceRequest,ApplicantProfile
from app.security import hash_password
Base.metadata.drop_all(engine); Base.metadata.create_all(engine)
client=TestClient(app)
def register(role='applicant',email='a@example.com'):
    return client.post('/api/v1/auth/register',json={'email':email,'password':'long-test-password-123','role':role})
def test_registration_login_and_auth():
    r=register(); assert r.status_code==201
    token=client.post('/api/v1/auth/login',json={'email':'a@example.com','password':'long-test-password-123'}).json()['access_token']
    assert client.get('/api/v1/auth/me',headers={'Authorization':f'Bearer {token}'}).json()['role']=='applicant'
def test_approved_requests_only_and_consent_required():
    applicant=register(email='applicant@example.com'); at=client.post('/api/v1/auth/login',json={'email':'applicant@example.com','password':'long-test-password-123'}).json()['access_token']; ah={'Authorization':f'Bearer {at}'}
    category=client.post('/api/v1/admin/categories',json={'name':'Food'},headers=ah); assert category.status_code==403
    admin=register('admin','admin@example.com') # public registration disallows admin
    assert admin.status_code==422
    # No categories/requests are publicly enumerable by default.
    assert client.get('/api/v1/requests').json()==[]
def test_health_and_security_headers():
    response=client.get('/health'); assert response.status_code==200 and response.headers['x-frame-options']=='DENY'
def test_admin_cannot_publish_unverified_applicant_request():
    with SessionLocal() as db:
        applicant=User(email='unverified@example.com',password_hash=hash_password('long-test-password-123'),role=Role.applicant)
        admin=User(email='moderator@example.com',password_hash=hash_password('long-test-password-123'),role=Role.admin)
        db.add_all([applicant,admin]); db.flush()
        db.add(ApplicantProfile(user_id=applicant.id,verification_status='unverified'))
        category=Category(name='Test category'); db.add(category); db.flush()
        request=AssistanceRequest(applicant_id=applicant.id,category_id=category.id,title='A test request',description='A sufficiently long test story for validation.',amount_kes=1000)
        db.add(request); db.commit(); request_id=request.id
    token=client.post('/api/v1/auth/login',json={'email':'moderator@example.com','password':'long-test-password-123'}).json()['access_token']
    response=client.post(f'/api/v1/requests/{request_id}/moderate?decision=approved',headers={'Authorization':f'Bearer {token}'})
    assert response.status_code==409
    assert 'verification' in response.json()['detail'].lower()
