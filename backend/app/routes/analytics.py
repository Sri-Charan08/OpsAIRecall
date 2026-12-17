"""Real-data Engineering Analytics API routes."""

from collections import Counter, defaultdict
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models.incident import ActivityLog, Analysis, Feedback, Incident, Resolution
from app.services.hindsight_service import hindsight_service

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])


@router.get("/overview")
def get_analytics_overview(db: Session = Depends(get_db)):
    """Compute real KPIs, trends, distributions, and resolution metrics from database records."""
    incidents = (
        db.query(Incident)
        .options(joinedload(Incident.analyses), joinedload(Incident.resolutions))
        .order_by(Incident.created_at.desc())
        .all()
    )

    total_incidents = len(incidents)
    synthetic_count = sum(1 for i in incidents if i.is_synthetic)
    real_count = total_incidents - synthetic_count
    resolved_statuses = {"Resolved", "Closed"}
    resolved_incidents = sum(1 for i in incidents if i.status in resolved_statuses)
    active_incidents = total_incidents - resolved_incidents
    critical_incidents = sum(1 for i in incidents if i.severity == "Critical")

    # Average resolution time in minutes from actual incident created_at -> verified resolution resolved_at
    resolution_durations_min = []
    for inc in incidents:
        verified_res = [r for r in inc.resolutions if r.verified]
        if verified_res:
            delta = (verified_res[0].resolved_at - inc.created_at).total_seconds() / 60.0
            if delta >= 0:
                resolution_durations_min.append(round(delta, 1))

    avg_resolution_minutes = (
        round(sum(resolution_durations_min) / len(resolution_durations_min), 1)
        if resolution_durations_min
        else 0.0
    )

    # Hindsight memory count (from live Hindsight bank if connected, else 0 + retained count)
    hindsight_list = hindsight_service.list_memories(limit=100)
    memory_records_count = (
        hindsight_list.get("total", len(hindsight_list.get("items", [])))
        if hindsight_list.get("success")
        else 0
    )
    retained_local_count = db.query(Resolution).filter(Resolution.retained_in_hindsight.is_(True)).count()

    # Distributions
    sev_counter = Counter(i.severity for i in incidents)
    severity_distribution = [
        {"name": sev, "value": sev_counter.get(sev, 0)}
        for sev in ["Critical", "High", "Medium", "Low"]
    ]

    service_counter = Counter(i.service for i in incidents)
    service_breakdown = [
        {"service": svc, "count": cnt}
        for svc, cnt in service_counter.most_common(10)
    ]

    sig_counter = Counter(i.error_signature for i in incidents if i.error_signature)
    recurring_errors = [
        {"signature": sig, "count": cnt}
        for sig, cnt in sig_counter.most_common(8)
    ]

    # Category distribution from analyses
    analyses = db.query(Analysis).order_by(Analysis.created_at.desc()).all()
    cat_counter = Counter(a.category for a in analyses if a.category)
    category_distribution = [
        {"category": cat, "count": cnt}
        for cat, cnt in cat_counter.most_common(8)
    ]

    # Daily trend grouped by created_at date
    trend_map = defaultdict(lambda: {"total": 0, "resolved": 0, "active": 0})
    for inc in incidents:
        day = inc.created_at.strftime("%Y-%m-%d")
        trend_map[day]["total"] += 1
        if inc.status in resolved_statuses:
            trend_map[day]["resolved"] += 1
        else:
            trend_map[day]["active"] += 1
    incident_trends = [
        {"date": day, **counts}
        for day, counts in sorted(trend_map.items())
    ]

    # Feedback & resolution success rate
    feedbacks = db.query(Feedback).all()
    worked_count = sum(1 for f in feedbacks if f.feedback_type in ("solution_worked", "corrected_solution"))
    failed_count = sum(1 for f in feedbacks if f.feedback_type == "solution_failed")
    total_fb = worked_count + failed_count
    resolution_success_rate = round((worked_count / total_fb) * 100, 1) if total_fb > 0 else 0.0

    # Memory-assisted vs baseline confidence comparison
    mem_confs = [a.confidence for a in analyses if a.used_memory]
    base_confs = [a.confidence for a in analyses if not a.used_memory]

    recent_incidents = [
        {
            "id": inc.id,
            "title": inc.title,
            "service": inc.service,
            "environment": inc.environment,
            "severity": inc.severity,
            "status": inc.status,
            "error_signature": inc.error_signature,
            "is_synthetic": inc.is_synthetic,
            "created_at": inc.created_at.isoformat(),
        }
        for inc in incidents[:6]
    ]

    latest_recommendations = []
    for a in analyses[:5]:
        latest_recommendations.append(
            {
                "incident_id": a.incident_id,
                "category": a.category,
                "confidence": a.confidence,
                "used_memory": a.used_memory,
                "recalled_count": len(a.recalled_memories or []),
                "top_recommendation": a.recommendations[0] if a.recommendations else "",
                "created_at": a.created_at.isoformat(),
            }
        )

    # Recently recalled memories across recent analyses
    recently_recalled = []
    for a in analyses:
        if a.recalled_memories:
            for m in a.recalled_memories[:2]:
                recently_recalled.append(
                    {
                        "for_incident_id": a.incident_id,
                        "memory_id": m.get("id", ""),
                        "document_id": m.get("document_id"),
                        "text": m.get("text", "")[:260],
                        "score": m.get("score"),
                        "timestamp": a.created_at.isoformat(),
                    }
                )
        if len(recently_recalled) >= 5:
            break

    learning_activity = [
        {
            "id": act.id,
            "incident_id": act.incident_id,
            "action": act.action,
            "details": act.details,
            "actor": act.actor,
            "timestamp": act.timestamp.isoformat(),
        }
        for act in db.query(ActivityLog).order_by(ActivityLog.timestamp.desc()).limit(10).all()
    ]

    return {
        "kpis": {
            "total_incidents": total_incidents,
            "active_incidents": active_incidents,
            "resolved_incidents": resolved_incidents,
            "critical_incidents": critical_incidents,
            "avg_resolution_minutes": avg_resolution_minutes,
            "memory_records": memory_records_count,
            "retained_resolutions": retained_local_count,
            "resolution_success_rate": resolution_success_rate,
            "synthetic_incidents": synthetic_count,
            "real_incidents": real_count,
        },
        "charts": {
            "incident_trends": incident_trends,
            "severity_distribution": severity_distribution,
            "service_breakdown": service_breakdown,
            "resolved_vs_unresolved": [
                {"name": "Resolved", "value": resolved_incidents},
                {"name": "Unresolved", "value": active_incidents},
            ],
            "recurring_errors": recurring_errors,
            "category_distribution": category_distribution,
            "memory_comparison": {
                "with_memory_avg_confidence": round(sum(mem_confs) / len(mem_confs), 2) if mem_confs else 0.0,
                "without_memory_avg_confidence": round(sum(base_confs) / len(base_confs), 2) if base_confs else 0.0,
                "with_memory_count": len(mem_confs),
                "without_memory_count": len(base_confs),
            },
        },
        "recent_incidents": recent_incidents,
        "latest_recommendations": latest_recommendations,
        "recently_recalled_memories": recently_recalled,
        "learning_activity": learning_activity,
        "hindsight_connected": hindsight_list.get("success", False),
    }
