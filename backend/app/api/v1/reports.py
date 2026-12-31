from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.core.crypto import decrypt_field, encrypt_field, mask_phone
from app.core.database import get_db
from app.core.security import enforce_rate_limit, get_current_user
from app.models.entities import AuditLog, IncidentReport, TrustedContact, User
from app.schemas.phase5 import (
    IncidentReportIn,
    IncidentReportOut,
    IncidentReportStatusIn,
    SosAlertIn,
    SosAlertOut,
    TrustedContactIn,
    TrustedContactOut,
)
from app.services.masking import mask_sensitive_data
from app.services.pdf_builder import build_incident_pdf

router = APIRouter(tags=["Reporting, PDF & SOS"], dependencies=[Depends(enforce_rate_limit)])


@router.get("/trusted-contacts", response_model=list[TrustedContactOut], summary="List saved trusted contacts for SOS alerts")
def list_trusted_contacts(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> list[TrustedContactOut]:
    rows = db.query(TrustedContact).filter(TrustedContact.user_id == current_user.id).all()
    return [
        TrustedContactOut(
            id=r.id,
            name=r.name,
            phone_masked=r.phone_masked,
            channel=r.channel,
            created_at=r.created_at,
        )
        for r in rows
    ]


@router.post("/trusted-contacts", response_model=TrustedContactOut, status_code=status.HTTP_201_CREATED, summary="Add a trusted contact (phone encrypted at rest)")
def add_trusted_contact(
    payload: TrustedContactIn,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> TrustedContactOut:
    count = db.query(TrustedContact).filter(TrustedContact.user_id == current_user.id).count()
    if count >= 5:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Maximum 5 trusted contacts allowed.")
    rec = TrustedContact(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        name=payload.name.strip(),
        phone_masked=mask_phone(payload.phone) or "****",
        phone_encrypted=encrypt_field(payload.phone.strip()) or "",
        channel=payload.channel,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return TrustedContactOut(
        id=rec.id,
        name=rec.name,
        phone_masked=rec.phone_masked,
        channel=rec.channel,
        created_at=rec.created_at,
    )


@router.delete("/trusted-contacts/{contact_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete a trusted contact")
def delete_trusted_contact(
    contact_id: str,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    row = (
        db.query(TrustedContact)
        .filter(TrustedContact.id == contact_id, TrustedContact.user_id == current_user.id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contact not found.")
    db.delete(row)
    db.commit()


@router.post("/sos/alert", response_model=SosAlertOut, summary="Record an SOS alert for trusted contacts (1930 dialer opens client-side)")
def trigger_sos_alert(
    payload: SosAlertIn,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> SosAlertOut:
    contacts = db.query(TrustedContact).filter(TrustedContact.user_id == current_user.id).all()
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            actor_id=current_user.id,
            actor_role=current_user.role.value,
            action="sos.triggered",
            target_type="sos_alert",
            target_id=current_user.id,
            details={
                "contacts_count": len(contacts),
                "location_included": bool(payload.include_location and payload.latitude is not None),
            },
        )
    )
    db.commit()
    # Honest status: backend does not have an SMS/WhatsApp gateway configured.
    return SosAlertOut(
        recorded=True,
        helpline="1930",
        contacts_notified_count=len(contacts),
        delivery_status="gateway_not_configured_audit_logged",
        location_included=bool(payload.include_location and payload.latitude is not None),
        message=(
            "SOS event logged. Automated SMS/WhatsApp dispatch requires an external SMS gateway "
            "(or Android native SMS intent). Call 1930 immediately via the dialer."
        ),
    )


@router.post("/reports/incident/preview-pdf", summary="Generate and download an evidence PDF immediately without saving on server")
def preview_incident_pdf(payload: IncidentReportIn) -> Response:
    report_id = f"PREVIEW-{str(uuid.uuid4())[:8].upper()}"
    notes_masked = mask_sensitive_data(payload.notes).masked_text if payload.notes else None
    pdf_bytes = build_incident_pdf(
        report_id=report_id,
        incident_time=payload.incident_time,
        amount_inr=payload.amount_inr,
        txn_id=payload.txn_id,
        suspect_numbers=payload.suspect_numbers,
        suspect_links=payload.suspect_links,
        notes_masked=notes_masked,
        evidence_refs=payload.evidence_refs,
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="FraudLens_Evidence_{report_id}.pdf"'},
    )


@router.post("/reports/incident", response_model=IncidentReportOut, status_code=status.HTTP_201_CREATED, summary="Save an incident report (transaction ID encrypted at rest)")
def create_incident_report(
    payload: IncidentReportIn,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> IncidentReportOut:
    notes_masked = mask_sensitive_data(payload.notes).masked_text if payload.notes else None
    rec = IncidentReport(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        incident_time=payload.incident_time,
        amount_inr=payload.amount_inr,
        txn_id_encrypted=encrypt_field(payload.txn_id) if payload.txn_id else None,
        suspect_numbers=payload.suspect_numbers,
        suspect_links=payload.suspect_links,
        notes_masked=notes_masked,
        evidence_refs=payload.evidence_refs,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return IncidentReportOut(
        id=rec.id,
        incident_time=rec.incident_time,
        amount_inr=float(rec.amount_inr) if rec.amount_inr is not None else None,
        suspect_numbers=list(rec.suspect_numbers or []),
        suspect_links=list(rec.suspect_links or []),
        evidence_refs=list(rec.evidence_refs or []),
        status=rec.status or "draft",
        ack_number=rec.ack_number,
        pdf_url=f"/api/v1/reports/incident/{rec.id}/pdf",
        created_at=rec.created_at,
    )


@router.get("/reports/incident", response_model=list[IncidentReportOut], summary="List saved incident reports for tracking")
def list_incident_reports(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> list[IncidentReportOut]:
    rows = (
        db.query(IncidentReport)
        .filter(IncidentReport.user_id == current_user.id)
        .order_by(IncidentReport.created_at.desc())
        .limit(30)
        .all()
    )
    return [
        IncidentReportOut(
            id=rec.id,
            incident_time=rec.incident_time,
            amount_inr=float(rec.amount_inr) if rec.amount_inr is not None else None,
            suspect_numbers=list(rec.suspect_numbers or []),
            suspect_links=list(rec.suspect_links or []),
            evidence_refs=list(rec.evidence_refs or []),
            status=rec.status or "draft",
            ack_number=rec.ack_number,
            pdf_url=f"/api/v1/reports/incident/{rec.id}/pdf",
            created_at=rec.created_at,
        )
        for rec in rows
    ]


@router.patch("/reports/incident/{report_id}/status", response_model=IncidentReportOut, summary="Update personal tracking status & official portal acknowledgement number")
def update_incident_status(
    report_id: str,
    payload: IncidentReportStatusIn,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> IncidentReportOut:
    rec = (
        db.query(IncidentReport)
        .filter(IncidentReport.id == report_id, IncidentReport.user_id == current_user.id)
        .first()
    )
    if not rec:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident report not found.")
    rec.status = payload.status
    if payload.ack_number is not None:
        rec.ack_number = payload.ack_number.strip() or None
    db.commit()
    db.refresh(rec)
    return IncidentReportOut(
        id=rec.id,
        incident_time=rec.incident_time,
        amount_inr=float(rec.amount_inr) if rec.amount_inr is not None else None,
        suspect_numbers=list(rec.suspect_numbers or []),
        suspect_links=list(rec.suspect_links or []),
        evidence_refs=list(rec.evidence_refs or []),
        status=rec.status,
        ack_number=rec.ack_number,
        pdf_url=f"/api/v1/reports/incident/{rec.id}/pdf",
        created_at=rec.created_at,
    )


@router.get("/reports/incident/{report_id}/pdf", summary="Download PDF for a saved incident report")
def download_incident_pdf(
    report_id: str,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    rec = (
        db.query(IncidentReport)
        .filter(IncidentReport.id == report_id, IncidentReport.user_id == current_user.id)
        .first()
    )
    if not rec:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident report not found.")
    txn_plain = decrypt_field(rec.txn_id_encrypted) if rec.txn_id_encrypted else None
    pdf_bytes = build_incident_pdf(
        report_id=rec.id,
        incident_time=rec.incident_time,
        amount_inr=float(rec.amount_inr) if rec.amount_inr is not None else None,
        txn_id=txn_plain,
        suspect_numbers=list(rec.suspect_numbers or []),
        suspect_links=list(rec.suspect_links or []),
        notes_masked=rec.notes_masked,
        evidence_refs=list(rec.evidence_refs or []),
    )
    rec.pdf_generated_at = datetime.now(timezone.utc)
    db.commit()
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="FraudLens_Evidence_{rec.id[:8]}.pdf"'},
    )
