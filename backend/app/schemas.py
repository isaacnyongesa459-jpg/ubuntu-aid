from pydantic import BaseModel, EmailStr, Field, ConfigDict
from typing import Literal
class RegisterIn(BaseModel):
    email:EmailStr
    password:str=Field(min_length=12,max_length=128)
    role:Literal["applicant","helper"]="applicant"
class LoginIn(BaseModel): email:EmailStr; password:str
class RefreshIn(BaseModel): refresh_token:str
class CategoryIn(BaseModel): name:str=Field(min_length=2,max_length=80)
class RequestIn(BaseModel): category_id:str; title:str=Field(min_length=5,max_length=160); description:str=Field(min_length=20,max_length=10000); amount_kes:int=Field(ge=0,le=100000000); broad_region:str|None=Field(default=None,max_length=100)
class ConsentIn(BaseModel): approved:bool; channel:Literal["email","whatsapp"]|None=None
class ContactIn(BaseModel): request_id:str
class MessageIn(BaseModel): body:str=Field(min_length=1,max_length=4000)
class ComplaintIn(BaseModel): request_id:str|None=None; body:str=Field(min_length=10,max_length=5000)
class DonationIn(BaseModel): request_id:str; amount_kes:int=Field(ge=10,le=1000000); phone:str=Field(pattern=r"^\+?254[0-9]{9}$")
class PublicRequest(BaseModel):
    model_config=ConfigDict(from_attributes=True)
    id:str; category_id:str; title:str; description:str; amount_kes:int; broad_region:str|None; status:str
