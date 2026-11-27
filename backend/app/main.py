from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .config import settings
from .api.routes import router
from . import models
from .db import Base,engine
app=FastAPI(title=settings.app_name,version='0.1.0',description='Ubuntu Aid API. Payment and identity-provider integrations are disabled until configured and reviewed.')
app.add_middleware(CORSMiddleware,allow_origins=[x.strip() for x in settings.cors_origins.split(',') if x.strip()],allow_credentials=True,allow_methods=['GET','POST','PUT','PATCH','DELETE'],allow_headers=['Authorization','Content-Type'])
@app.middleware('http')
async def security_headers(request,call_next):
    response=await call_next(request); response.headers['X-Content-Type-Options']='nosniff'; response.headers['X-Frame-Options']='DENY'; response.headers['Referrer-Policy']='no-referrer'; response.headers['Cache-Control']='no-store'; return response
@app.get('/health')
def health(): return {'status':'ok'}
app.include_router(router,prefix='/api/v1')
