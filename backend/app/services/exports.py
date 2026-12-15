from __future__ import annotations

import csv
import io
from html import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.schemas.models import AnalysisResult, Finding


def export_csv(result: AnalysisResult) -> bytes:
    output = io.StringIO(newline="")
    writer = csv.writer(output)
    writer.writerow(
        [
            "finding_id",
            "category",
            "priority",
            "confidence_score",
            "proposition_match",
            "incompatibility_strength",
            "temporal_alignment",
            "evidence_specificity",
            "transcript_a_label",
            "transcript_a_quote",
            "transcript_a_line",
            "transcript_b_label",
            "transcript_b_quote",
            "transcript_b_line",
            "explanation",
            "review_status",
            "reviewer_note",
        ]
    )
    for finding in result.findings:
        writer.writerow(
            [
                _spreadsheet_safe(finding.finding_id),
                finding.category.value,
                finding.priority.value,
                finding.confidence.score,
                finding.confidence.components.proposition_match,
                finding.confidence.components.incompatibility_strength,
                finding.confidence.components.temporal_alignment,
                finding.confidence.components.evidence_specificity,
                _spreadsheet_safe(finding.quote_a.transcript_label),
                _spreadsheet_safe(finding.quote_a.exact_quote),
                finding.quote_a.start_line,
                _spreadsheet_safe(finding.quote_b.transcript_label),
                _spreadsheet_safe(finding.quote_b.exact_quote),
                finding.quote_b.start_line,
                _spreadsheet_safe(finding.explanation),
                finding.review_status.value,
                _spreadsheet_safe(finding.reviewer_note),
            ]
        )
    return output.getvalue().encode("utf-8-sig")


def export_pdf(result: AnalysisResult) -> bytes:
    output = io.BytesIO()
    styles = getSampleStyleSheet()
    _register_unicode_font()
    body = ParagraphStyle(
        "VerityBody",
        parent=styles["BodyText"],
        fontName="Verity",
        fontSize=9,
        leading=13,
        spaceAfter=6,
        alignment=TA_LEFT,
    )
    title = ParagraphStyle(
        "VerityTitle",
        parent=styles["Title"],
        fontName="Verity-Bold",
        fontSize=18,
        leading=22,
        textColor=colors.HexColor("#172640"),
        alignment=TA_LEFT,
    )
    heading = ParagraphStyle(
        "VerityHeading",
        parent=styles["Heading2"],
        fontName="Verity-Bold",
        fontSize=12,
        leading=16,
        textColor=colors.HexColor("#243752"),
        spaceBefore=9,
        spaceAfter=5,
    )
    story: list = [
        Paragraph("VERITY — Deposition Intelligence &amp; Contradiction Review", title),
        Spacer(1, 0.12 * inch),
        Paragraph(
            f"<b>Witness:</b> {_paragraph(result.witness_name)}<br/>"
            f"<b>Transcript A:</b> {_paragraph(result.transcript_a_label)}<br/>"
            f"<b>Transcript B:</b> {_paragraph(result.transcript_b_label)}<br/>"
            f"<b>Analysis date:</b> {result.created_at.isoformat()}",
            body,
        ),
        Paragraph(
            f"<b>Direct:</b> {result.counts.direct} &nbsp; "
            f"<b>Inferential:</b> {result.counts.inferential} &nbsp; "
            f"<b>Filtered non-contradictions:</b> "
            f"{result.counts.filtered_non_contradictions}",
            body,
        ),
        Spacer(1, 0.12 * inch),
    ]
    for finding in result.findings:
        story.extend(_finding_story(finding, heading, body))
    story.extend(
        [
            Spacer(1, 0.12 * inch),
            Paragraph("<b>Important limitation</b>", heading),
            Paragraph(_paragraph(result.legal_use_disclaimer), body),
        ]
    )
    document = SimpleDocTemplate(
        output,
        pagesize=letter,
        rightMargin=0.65 * inch,
        leftMargin=0.65 * inch,
        topMargin=0.65 * inch,
        bottomMargin=0.65 * inch,
        title="Verity deposition review",
        author="Verity",
    )
    document.build(story)
    return output.getvalue()


def _finding_story(finding: Finding, heading: ParagraphStyle, body: ParagraphStyle) -> list:
    confidence = finding.confidence
    parts = [
        Paragraph(
            f"{_paragraph(finding.category.value.title())} finding — "
            f"{_paragraph(finding.priority.value.title())} review priority",
            heading,
        ),
        Paragraph(
            f"<b>ID:</b> {_paragraph(finding.finding_id)} &nbsp; "
            f"<b>Confidence review-priority score:</b> {confidence.score}/100 &nbsp; "
            f"<b>Reviewer status:</b> {_paragraph(finding.review_status.value)}",
            body,
        ),
        Paragraph(f"<b>Summary:</b> {_paragraph(finding.summary)}", body),
        Paragraph(f"<b>Transcript A ({_paragraph(finding.quote_a.transcript_label)}, "
                  f"line {finding.quote_a.start_line}):</b> "
                  f"“{_paragraph(finding.quote_a.exact_quote)}”", body),
        Paragraph(f"<b>Transcript B ({_paragraph(finding.quote_b.transcript_label)}, "
                  f"line {finding.quote_b.start_line}):</b> "
                  f"“{_paragraph(finding.quote_b.exact_quote)}”", body),
        Paragraph(f"<b>Explanation:</b> {_paragraph(finding.explanation)}", body),
        Paragraph(
            f"<b>Scoring:</b> proposition {confidence.components.proposition_match:.2f}; "
            f"incompatibility {confidence.components.incompatibility_strength:.2f}; "
            f"temporal alignment {confidence.components.temporal_alignment:.2f}; "
            f"evidence specificity {confidence.components.evidence_specificity:.2f}. "
            f"{_paragraph(confidence.formula)}",
            body,
        ),
        Paragraph(f"<b>Rationale:</b> {_paragraph(finding.classification_rationale)}", body),
        Paragraph(f"<b>Reviewer notes:</b> {_paragraph(finding.reviewer_note or 'None')}", body),
    ]
    return parts


def _register_unicode_font() -> None:
    if "Verity" in pdfmetrics.getRegisteredFontNames():
        return
    from reportlab import rl_config

    fonts_path = f"{rl_config.__file__.rsplit('/', 1)[0]}/fonts"
    pdfmetrics.registerFont(TTFont("Verity", f"{fonts_path}/Vera.ttf"))
    pdfmetrics.registerFont(TTFont("Verity-Bold", f"{fonts_path}/VeraBd.ttf"))


def _paragraph(value: str) -> str:
    return escape(value).replace("\n", "<br/>")


def _spreadsheet_safe(value: str) -> str:
    if value.lstrip().startswith(("=", "+", "-", "@")):
        return f"'{value}"
    return value
