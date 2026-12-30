from __future__ import annotations

from datetime import datetime, timezone
from io import BytesIO
from typing import Optional

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def _safe(val: Optional[str]) -> str:
    if not val:
        return "—"
    return (
        str(val)
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )


def _draw_footer(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(colors.HexColor("#7A6880"))
    canvas.drawString(
        18 * mm,
        10 * mm,
        "FraudLens Evidence Dossier  •  Not submitted to any government portal  •  Helpline: 1930  •  cybercrime.gov.in",
    )
    canvas.drawRightString(A4[0] - 18 * mm, 10 * mm, f"Page {doc.page}")
    canvas.restoreState()


def build_incident_pdf(
    report_id: str,
    incident_time: datetime,
    amount_inr: Optional[float],
    txn_id: Optional[str],
    suspect_numbers: list[str],
    suspect_links: list[str],
    notes_masked: Optional[str],
    evidence_refs: list[str],
) -> bytes:
    """Generate a polished, formal cyber-fraud evidence dossier PDF (NOT submitted to government)."""
    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=16 * mm,
        bottomMargin=18 * mm,
        title=f"FraudLens Evidence Dossier {report_id[:8]}",
    )

    styles = getSampleStyleSheet()
    banner_title = ParagraphStyle(
        "BannerTitle",
        parent=styles["Heading1"],
        fontSize=19,
        leading=23,
        textColor=colors.white,
        spaceAfter=2,
    )
    banner_sub = ParagraphStyle(
        "BannerSub",
        parent=styles["Normal"],
        fontSize=9,
        leading=12,
        textColor=colors.HexColor("#F6DDF1"),
    )
    section_style = ParagraphStyle(
        "FLSection",
        parent=styles["Heading2"],
        fontSize=11.5,
        textColor=colors.HexColor("#1C1020"),
        spaceBefore=12,
        spaceAfter=5,
    )
    body_style = ParagraphStyle(
        "FLBody",
        parent=styles["Normal"],
        fontSize=9.5,
        leading=14,
        textColor=colors.HexColor("#2D1E32"),
    )
    label_style = ParagraphStyle(
        "FLLabel",
        parent=styles["Normal"],
        fontSize=9,
        leading=12,
        fontName="Helvetica-Bold",
        textColor=colors.HexColor("#4A3650"),
    )
    disclaimer_style = ParagraphStyle(
        "FLDisclaimer",
        parent=styles["Normal"],
        fontSize=8.8,
        leading=13,
        textColor=colors.HexColor("#7F1D1D"),
    )

    prepared_str = datetime.now(timezone.utc).strftime("%d %b %Y, %H:%M UTC")
    amt_text = f"INR {amount_inr:,.2f}" if amount_inr is not None else "Not specified"
    inc_str = (
        incident_time.strftime("%d %b %Y, %H:%M %Z")
        if incident_time.tzinfo
        else str(incident_time)
    )

    # 1. Brand Header Banner
    banner = Table(
        [
            [
                Paragraph("FraudLens", banner_title),
                Paragraph(f"REF: {_safe(report_id)}<br/>{prepared_str}", ParagraphStyle("BannerMeta", parent=banner_sub, alignment=2)),
            ],
            [
                Paragraph("Cyber Fraud Evidence Dossier  •  Personal Record", banner_sub),
                Paragraph("National Cybercrime Helpline: <b>1930</b>", ParagraphStyle("BannerHelp", parent=banner_sub, alignment=2)),
            ],
        ],
        colWidths=[106 * mm, 68 * mm],
    )
    banner.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#180C17")),
                ("LINEBELOW", (0, -1), (-1, -1), 3, colors.HexColor("#B0259A")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 12),
                ("RIGHTPADDING", (0, 0), (-1, -1), 12),
                ("TOPPADDING", (0, 0), (-1, 0), 12),
                ("BOTTOMPADDING", (0, 0), (-1, 0), 2),
                ("TOPPADDING", (0, 1), (-1, 1), 0),
                ("BOTTOMPADDING", (0, 1), (-1, 1), 12),
            ]
        )
    )

    # 2. Notice Callout Box
    notice = Table(
        [
            [
                Paragraph(
                    "<b>Important Notice:</b> This document is prepared by FraudLens strictly for your personal records. "
                    "It has <b>NOT</b> been submitted to the Government of India or police authorities. "
                    "Please file your formal complaint at <b>https://cybercrime.gov.in</b> or call <b>1930</b>.",
                    disclaimer_style,
                )
            ]
        ],
        colWidths=[174 * mm],
    )
    notice.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#FEF2F2")),
                ("LINEBEFORE", (0, 0), (0, -1), 3.5, colors.HexColor("#DC2626")),
                ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#FECACA")),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )

    # 3. Quick KPI Summary Strip
    kpi = Table(
        [
            [
                Paragraph("AMOUNT REPORTED", ParagraphStyle("KL", fontSize=7.2, textColor=colors.HexColor("#6D5573"), fontName="Helvetica-Bold")),
                Paragraph("INCIDENT DATE / TIME", ParagraphStyle("KL2", fontSize=7.2, textColor=colors.HexColor("#6D5573"), fontName="Helvetica-Bold")),
                Paragraph("SUSPECT ITEMS", ParagraphStyle("KL3", fontSize=7.2, textColor=colors.HexColor("#6D5573"), fontName="Helvetica-Bold")),
            ],
            [
                Paragraph(f"<b>{_safe(amt_text)}</b>", ParagraphStyle("KV", fontSize=12, textColor=colors.HexColor("#9C1F89"))),
                Paragraph(f"<b>{_safe(inc_str)}</b>", ParagraphStyle("KV2", fontSize=10.5, textColor=colors.HexColor("#1C1020"))),
                Paragraph(
                    f"<b>{len(suspect_numbers)} number(s)  •  {len(suspect_links)} link(s)</b>",
                    ParagraphStyle("KV3", fontSize=10.5, textColor=colors.HexColor("#1C1020")),
                ),
            ],
        ],
        colWidths=[58 * mm, 62 * mm, 54 * mm],
    )
    kpi.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#FAF5F9")),
                ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor("#E5D2E3")),
                ("LINEBEFORE", (1, 0), (1, -1), 0.6, colors.HexColor("#E5D2E3")),
                ("LINEBEFORE", (2, 0), (2, -1), 0.6, colors.HexColor("#E5D2E3")),
                ("LEFTPADDING", (0, 0), (-1, -1), 9),
                ("RIGHTPADDING", (0, 0), (-1, -1), 9),
                ("TOPPADDING", (0, 0), (-1, 0), 7),
                ("BOTTOMPADDING", (0, 0), (-1, 0), 2),
                ("TOPPADDING", (0, 1), (-1, 1), 0),
                ("BOTTOMPADDING", (0, 1), (-1, 1), 8),
            ]
        )
    )

    # 4. Structured Details Table
    details_table = Table(
        [
            [Paragraph("Transaction / UTR ID", label_style), Paragraph(_safe(txn_id), body_style)],
            [
                Paragraph("Suspect Phone Numbers", label_style),
                Paragraph(_safe(", ".join(suspect_numbers) if suspect_numbers else "None listed"), body_style),
            ],
            [
                Paragraph("Suspect Links<br/><font size='7' color='#991B1B'>(Do not open)</font>", label_style),
                Paragraph(_safe(", ".join(suspect_links) if suspect_links else "None listed"), body_style),
            ],
            [
                Paragraph("Evidence / Screenshots Kept", label_style),
                Paragraph(_safe(", ".join(evidence_refs) if evidence_refs else "Screenshots / call logs kept on device"), body_style),
            ],
        ],
        colWidths=[56 * mm, 118 * mm],
    )
    details_table.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#E5D2E3")),
                ("ROWBACKGROUNDS", (0, 0), (-1, -1), [colors.white, colors.HexColor("#FCF9FC")]),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )

    # 5. Notes Box
    notes_box = Table(
        [[Paragraph(_safe(notes_masked or "No additional incident notes provided."), body_style)]],
        colWidths=[174 * mm],
    )
    notes_box.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#FFFFFF")),
                ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor("#E5D2E3")),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (-1, -1), 9),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 9),
            ]
        )
    )

    story = [
        banner,
        Spacer(1, 5 * mm),
        notice,
        Spacer(1, 5 * mm),
        kpi,
        Paragraph("1. Case & Evidence Details", section_style),
        HRFlowable(width="100%", thickness=0.6, color=colors.HexColor("#E5D2E3"), spaceAfter=6),
        details_table,
        Paragraph("2. Incident Description (sensitive OTP / card / Aadhaar / PAN masked)", section_style),
        HRFlowable(width="100%", thickness=0.6, color=colors.HexColor("#E5D2E3"), spaceAfter=6),
        notes_box,
        Paragraph("3. Immediate Official Recovery Checklist", section_style),
        HRFlowable(width="100%", thickness=0.6, color=colors.HexColor("#E5D2E3"), spaceAfter=6),
    ]

    checklist_items = [
        "<b>Freeze accounts immediately:</b> Call your bank or UPI app helpline to block compromised cards, accounts, or UPI handles.",
        "<b>Call 1930:</b> Reach India’s National Cybercrime Helpline as quickly as possible — acting in the first hour helps banks hold funds.",
        "<b>File officially:</b> Submit a formal complaint at <b>https://cybercrime.gov.in</b> attaching this dossier and original screenshots.",
        "<b>Preserve unaltered evidence:</b> Keep SMS messages, call logs, URLs, bank statements, and UTR receipts safe.",
    ]
    for idx, item in enumerate(checklist_items, start=1):
        story.append(Paragraph(f"<b>{idx}.</b> {item}", body_style))
        story.append(Spacer(1, 2.5 * mm))

    doc.build(story, onFirstPage=_draw_footer, onLaterPages=_draw_footer)
    return buf.getvalue()
