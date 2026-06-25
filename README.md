# DocNexo

Plataforma de inteligência documental para relatórios técnicos, propostas de licitação e conformidade regulatória.

## Funcionalidades

- Gerenciamento de documentos (PDF, DOCX, XLSX, CSV, TXT)
- Chat RAG com citações de evidências
- Comparação de versões, matriz de conformidade, detector de lacunas
- Modo auditor, análise preditiva e pesquisa de normas
- Histórico de versões de documentos com restauração
- **Explorador de pastas** — navegar discos/pastas do computador e importar arquivos
- Autenticação JWT e projetos multi-tenant

## Requisitos

- Python 3.11+
- Node.js 18+
- (Opcional) Ollama para IA local

## Início rápido

### Backend

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate        # Windows
pip install -r requirements.txt
python main.py
```

API disponível em `http://localhost:8000` — documentação em `/docs`.

### Frontend

```bash
cd frontend
npm install --legacy-peer-deps
cp .env.example .env.local    # opcional
npm run dev
```

Interface em `http://localhost:5173`.

### Docker Compose

```bash
docker compose up --build
```

## Variáveis de ambiente

### Backend (`backend/.env`)

| Variável | Padrão | Descrição |
|----------|--------|-----------|
| `DOCNEXO_SECRET_KEY` | (dev key) | Chave para assinar tokens JWT |
| `DOCNEXO_JWT_EXPIRE_HOURS` | `72` | Expiração do token |
| `DOCNEXO_CORS_ORIGINS` | `http://localhost:5173` | Origens permitidas (vírgula) |
| `DOCNEXO_DEV_OFFLINE_LOGIN` | `false` | Permite login admin/admin em dev |
| `DOCNEXO_FS_ROOTS` | (automático) | Pastas permitidas para explorar, separadas por `;` |
| `DOCNEXO_FS_MAX_MB` | `50` | Tamanho máximo por arquivo importado |
| `DOCNEXO_FS_EXTENSIONS` | `pdf,docx,...` | Extensões permitidas na importação |

### Frontend (`frontend/.env.local`)

| Variável | Padrão | Descrição |
|----------|--------|-----------|
| `VITE_API_URL` | `/api` | URL base da API (proxy Vite em dev) |

## Testes

```bash
cd backend
python -m pytest tests/ -v
```

## Estrutura

```
DocNexo/
├── backend/
│   ├── routers/       # Endpoints REST modularizados
│   ├── services/      # RAG, simulação, pesquisa
│   ├── utils/           # Parser, analyzer, AI client
│   └── tests/
└── frontend/
    └── src/
        ├── components/
        └── utils/api.js
```
