from typing import List, Optional

from pydantic import BaseModel, Field, field_validator


class SettingsSchema(BaseModel):
    simulationMode: bool = True
    ollamaUrl: str = "http://localhost:11434"
    ollamaModel: str = "llama3"
    useHuggingFace: bool = False
    hfToken: str = ""
    hfModel: str = "meta-llama/Meta-Llama-3-8B-Instruct"


class CompareRequest(BaseModel):
    file_a: str
    file_b: str
    settings: Optional[SettingsSchema] = None


class MatrixRequest(BaseModel):
    file_edital: str
    file_proposta: str
    settings: Optional[SettingsSchema] = None


class AnalysisRequest(BaseModel):
    filename: str
    settings: Optional[SettingsSchema] = None


class WritingRequest(BaseModel):
    text: str
    prompt: str
    tone: str
    settings: Optional[SettingsSchema] = None


class UpdateDocumentRequest(BaseModel):
    text: str


class ChatRequest(BaseModel):
    prompt: str = Field(..., min_length=1, max_length=8000)
    settings: Optional[SettingsSchema] = None


class ResearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=2000)
    settings: Optional[SettingsSchema] = None


class MatrixItemSchema(BaseModel):
    exigencia: str
    local: str
    atendido: str
    evidencia: str
    risco: str
    sugestao: str


class ExportMatrixRequest(BaseModel):
    filename: str
    items: List[MatrixItemSchema]


class EditalComplianceExportItem(BaseModel):
    filename: str
    profile_label: str = ""
    linked_exigencia: Optional[str] = None
    score: Optional[int] = None
    non_compliant_count: int = 0
    partial_count: int = 0
    ok_count: int = 0
    message: str = ""
    annotations: List[dict] = []


class ExportEditalComplianceRequest(BaseModel):
    project_name: str = "Projeto"
    items: List[EditalComplianceExportItem]


class UserRegister(BaseModel):
    username: str = Field(..., min_length=3, max_length=64, pattern=r"^[\w.\-]+$")
    password: str = Field(..., min_length=8, max_length=128)

    @field_validator("username")
    @classmethod
    def normalize_username(cls, v: str) -> str:
        return v.strip().lower()


class UserLogin(BaseModel):
    username: str = Field(..., min_length=1, max_length=64)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("username")
    @classmethod
    def normalize_username(cls, v: str) -> str:
        return v.strip().lower()


class ProjectCreate(BaseModel):
    name: str
    description: Optional[str] = ""


class FsImportRequest(BaseModel):
    paths: List[str]
    recursive: bool = False


class FsPathRequest(BaseModel):
    path: str


class ReferenceStandardRequest(BaseModel):
    is_reference: bool = True
    reference_note: Optional[str] = Field(default=None, max_length=500)


class TextStandardRequest(BaseModel):
    text_standard: str = Field(default="auto", max_length=64)


class ApplyTextStandardsRequest(BaseModel):
    mode: str = Field(default="suggested", pattern="^(suggested|all_auto|by_type)$")


class LinkedExigenciaRequest(BaseModel):
    exigencia_filename: Optional[str] = Field(default=None, max_length=512)


class DefaultExigenciaRequest(BaseModel):
    exigencia_filename: Optional[str] = Field(default=None, max_length=512)
