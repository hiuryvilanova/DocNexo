import io
from datetime import datetime

from docx import Document
from docx.shared import Inches, Pt, RGBColor
from fastapi import APIRouter, Header, HTTPException
from fastapi.responses import StreamingResponse
from typing import Optional

from dependencies import get_active_project
from schemas import ExportMatrixRequest, ExportEditalComplianceRequest

router = APIRouter(prefix="/api", tags=["export"])


@router.post("/export/matrix")
def export_matrix(
    req: ExportMatrixRequest,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    get_active_project(authorization, x_project_id)
    doc = Document()
    section = doc.sections[0]
    section.top_margin = Inches(1)
    section.bottom_margin = Inches(1)
    section.left_margin = Inches(1)
    section.right_margin = Inches(1)

    title = doc.add_paragraph()
    title_run = title.add_run("DocNexo | Relatório de Auditoria e Matriz de Conformidade")
    title_run.bold = True
    title_run.font.size = Pt(16)
    title_run.font.name = "Arial"
    title_run.font.color.rgb = RGBColor(19, 25, 38)

    meta = doc.add_paragraph()
    meta_run = meta.add_run(
        f"Documento analisado: {req.filename}\n"
        f"Data do Relatório: {datetime.now().strftime('%d de %B de %Y')}\n"
    )
    meta_run.font.size = Pt(10)
    meta_run.font.italic = True

    table = doc.add_table(rows=1, cols=6)
    table.style = "Light Shading Accent 1"
    hdr_cells = table.rows[0].cells
    for i, label in enumerate(
        ["Exigência", "Localização", "Status", "Evidência de Atendimento", "Risco", "Ajuste / Sugestão"]
    ):
        hdr_cells[i].text = label
        for p in hdr_cells[i].paragraphs:
            for r in p.runs:
                r.bold = True
                r.font.size = Pt(10)

    for item in req.items:
        row_cells = table.add_row().cells
        for i, val in enumerate(
            [item.exigencia, item.local, item.atendido, item.evidencia, item.risco, item.sugestao]
        ):
            row_cells[i].text = val
            for p in row_cells[i].paragraphs:
                for r in p.runs:
                    r.font.size = Pt(9)

    file_stream = io.BytesIO()
    doc.save(file_stream)
    file_stream.seek(0)
    headers = {
        "Content-Disposition": f'attachment; filename="Matriz_Conformidade_{req.filename.split(".")[0]}.docx"'
    }
    return StreamingResponse(
        file_stream,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers=headers,
    )


@router.post("/export/edital-compliance")
def export_edital_compliance(
    req: ExportEditalComplianceRequest,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    get_active_project(authorization, x_project_id)
    doc = Document()
    section = doc.sections[0]
    section.top_margin = Inches(1)
    section.bottom_margin = Inches(1)
    section.left_margin = Inches(1)
    section.right_margin = Inches(1)

    title = doc.add_paragraph()
    title_run = title.add_run("DocNexo | Relatório de Conformidade com Edital / TR")
    title_run.bold = True
    title_run.font.size = Pt(16)
    title_run.font.name = "Arial"
    title_run.font.color.rgb = RGBColor(19, 25, 38)

    meta = doc.add_paragraph()
    meta_run = meta.add_run(
        f"Projeto: {req.project_name}\n"
        f"Data do Relatório: {datetime.now().strftime('%d de %B de %Y')}\n"
        f"Documentos analisados: {len(req.items)}\n"
    )
    meta_run.font.size = Pt(10)
    meta_run.font.italic = True

    summary_table = doc.add_table(rows=1, cols=6)
    summary_table.style = "Light Shading Accent 1"
    hdr = summary_table.rows[0].cells
    for i, label in enumerate(
        ["Documento", "Edital / TR", "Conformidade %", "Não atendidas", "Parciais", "Situação"]
    ):
        hdr[i].text = label
        for p in hdr[i].paragraphs:
            for r in p.runs:
                r.bold = True
                r.font.size = Pt(10)

    for item in req.items:
        row = summary_table.add_row().cells
        score = f"{item.score}%" if item.score is not None else "—"
        situacao = item.message or "—"
        for i, val in enumerate(
            [
                item.filename,
                item.linked_exigencia or "—",
                score,
                str(item.non_compliant_count),
                str(item.partial_count),
                situacao[:200],
            ]
        ):
            row[i].text = val
            for p in row[i].paragraphs:
                for r in p.runs:
                    r.font.size = Pt(9)

    for item in req.items:
        issues = [a for a in (item.annotations or []) if a.get("type") != "ok"]
        if not issues:
            continue
        doc.add_page_break()
        h = doc.add_paragraph()
        h_run = h.add_run(f"Detalhes — {item.filename}")
        h_run.bold = True
        h_run.font.size = Pt(12)

        detail_table = doc.add_table(rows=1, cols=4)
        detail_table.style = "Light List Accent 1"
        d_hdr = detail_table.rows[0].cells
        for i, label in enumerate(["Exigência", "Status", "Localização", "Observação"]):
            d_hdr[i].text = label
            for p in d_hdr[i].paragraphs:
                for r in p.runs:
                    r.bold = True
                    r.font.size = Pt(9)

        for ann in issues:
            status = ann.get("status") or ann.get("type") or "—"
            nota = ann.get("nota") or ann.get("sugestao") or ann.get("evidencia") or ""
            d_row = detail_table.add_row().cells
            for i, val in enumerate(
                [ann.get("exigencia") or "—", status, ann.get("local") or "—", nota[:500]]
            ):
                d_row[i].text = val
                for p in d_row[i].paragraphs:
                    for r in p.runs:
                        r.font.size = Pt(9)

    file_stream = io.BytesIO()
    doc.save(file_stream)
    file_stream.seek(0)
    safe_name = "".join(c if c.isalnum() or c in "._-" else "_" for c in req.project_name)[:40]
    headers = {
        "Content-Disposition": f'attachment; filename="Conformidade_Edital_{safe_name}.docx"'
    }
    return StreamingResponse(
        file_stream,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers=headers,
    )
