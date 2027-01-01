"""Idempotent demo seed data for Spend It Right SQLite database."""

from datetime import date, datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.models.domain import AIInsight, Campaign, Influencer, PerformanceTrendPoint


_DEMO_CAMPAIGN_ENRICHMENT = {
    "Aura Wireless Launch": {
        "brand_name": "Aura Electronics",
        "product_service": "Aura Pro Wireless Earbuds",
        "description": "Creator-led product launch highlighting active noise cancellation and 36-hour battery life.",
        "objective": "Product Launch",
        "target_location": "Mumbai, Bengaluru, Delhi NCR",
        "preferred_platform": "YouTube",
        "start_date": date(2026, 12, 1),
        "end_date": date(2027, 1, 31),
    },
    "Glow Ritual Holiday Drop": {
        "brand_name": "Glow Ritual",
        "product_service": "Vitamin C Holiday Skincare Kit",
        "description": "Festive skincare routines and GRWM reels featuring dermatologist-approved formulations.",
        "objective": "Engagement",
        "target_location": "Pan-India (Tier 1 & 2)",
        "preferred_platform": "Instagram",
        "start_date": date(2026, 12, 5),
        "end_date": date(2027, 1, 15),
    },
    "Pulse Fit New Year": {
        "brand_name": "Pulse Fit",
        "product_service": "Smart Fitness Tracker & App",
        "description": "New Year transformation challenge driving app sign-ups and trial conversions.",
        "objective": "Conversions",
        "target_location": "Bengaluru, Pune, Hyderabad",
        "preferred_platform": "Instagram",
        "start_date": date(2026, 12, 20),
        "end_date": date(2027, 2, 20),
    },
    "Nova Cloud Creator Series": {
        "brand_name": "Nova Cloud",
        "product_service": "Serverless Developer Platform",
        "description": "Deep-dive architecture walkthroughs and tutorials driving developer docs traffic.",
        "objective": "Website Traffic",
        "target_location": "Bengaluru, Chennai, Hyderabad",
        "preferred_platform": "YouTube",
        "start_date": date(2026, 11, 25),
        "end_date": date(2027, 1, 25),
    },
    "Veloce Streetwear Capsule": {
        "brand_name": "Veloce",
        "product_service": "Limited Edition Streetwear Drop",
        "description": "High-impact lookbook and drop countdown focused on urban Gen Z awareness.",
        "objective": "Brand Awareness",
        "target_location": "Mumbai, Delhi, Kolkata",
        "preferred_platform": "Instagram",
        "start_date": date(2027, 1, 10),
        "end_date": date(2027, 2, 28),
    },
    "Kinetix Energy Shorts": {
        "brand_name": "Kinetix",
        "product_service": "Zero-Sugar Gaming Energy Drink",
        "description": "Short-form esports highlights and creator challenges for sustained engagement.",
        "objective": "Engagement",
        "target_location": "Pan-India",
        "preferred_platform": "YouTube",
        "start_date": date(2026, 11, 1),
        "end_date": date(2026, 12, 20),
    },
}


def seed_demo_data(db: Session) -> None:
    """Populate tables with realistic, clearly marked demo records if empty."""
    now = datetime.now(timezone.utc)

    if db.query(Campaign).count() == 0:
        campaigns = [
            Campaign(
                name="Aura Wireless Launch",
                category="Tech & AI",
                status="Active",
                budget=48000,
                spent=31200,
                target_audience="Tech enthusiasts, 22-36",
                predicted_reach=1850000,
                predicted_views=620000,
                actual_views=668400,
                roi_estimate=3.4,
                risk_level="Low",
                workspace="Apex Studio · Q4",
                is_demo=True,
                created_at=now - timedelta(days=18),
                updated_at=now - timedelta(days=18),
                **_DEMO_CAMPAIGN_ENRICHMENT["Aura Wireless Launch"],
            ),
            Campaign(
                name="Glow Ritual Holiday Drop",
                category="Beauty & Skincare",
                status="Active",
                budget=36000,
                spent=22800,
                target_audience="Gen Z skincare, 18-28",
                predicted_reach=1420000,
                predicted_views=490000,
                actual_views=462000,
                roi_estimate=2.9,
                risk_level="Medium",
                workspace="Apex Studio · Q4",
                is_demo=True,
                created_at=now - timedelta(days=14),
                updated_at=now - timedelta(days=14),
                **_DEMO_CAMPAIGN_ENRICHMENT["Glow Ritual Holiday Drop"],
            ),
            Campaign(
                name="Pulse Fit New Year",
                category="Fitness & Wellness",
                status="Optimizing",
                budget=29500,
                spent=14100,
                target_audience="Runners & home fitness, 24-40",
                predicted_reach=1120000,
                predicted_views=385000,
                actual_views=401200,
                roi_estimate=3.1,
                risk_level="Low",
                workspace="Apex Studio · Q4",
                is_demo=True,
                created_at=now - timedelta(days=10),
                updated_at=now - timedelta(days=10),
                **_DEMO_CAMPAIGN_ENRICHMENT["Pulse Fit New Year"],
            ),
            Campaign(
                name="Nova Cloud Creator Series",
                category="Tech & AI",
                status="Active",
                budget=42000,
                spent=19500,
                target_audience="Developers & startup teams, 23-42",
                predicted_reach=1340000,
                predicted_views=440000,
                actual_views=478500,
                roi_estimate=3.8,
                risk_level="Low",
                workspace="Apex Studio · Q4",
                is_demo=True,
                created_at=now - timedelta(days=7),
                updated_at=now - timedelta(days=7),
                **_DEMO_CAMPAIGN_ENRICHMENT["Nova Cloud Creator Series"],
            ),
            Campaign(
                name="Veloce Streetwear Capsule",
                category="Fashion",
                status="Planning",
                budget=24500,
                spent=0,
                target_audience="Urban fashion buyers, 19-30",
                predicted_reach=890000,
                predicted_views=310000,
                actual_views=0,
                roi_estimate=2.5,
                risk_level="High",
                workspace="Apex Studio · Q4",
                is_demo=True,
                created_at=now - timedelta(days=3),
                updated_at=now - timedelta(days=3),
                **_DEMO_CAMPAIGN_ENRICHMENT["Veloce Streetwear Capsule"],
            ),
            Campaign(
                name="Kinetix Energy Shorts",
                category="Gaming",
                status="Completed",
                budget=19000,
                spent=18600,
                target_audience="FPS & esports viewers, 16-27",
                predicted_reach=980000,
                predicted_views=340000,
                actual_views=358900,
                roi_estimate=3.2,
                risk_level="Low",
                workspace="Apex Studio · Q4",
                is_demo=True,
                created_at=now - timedelta(days=25),
                updated_at=now - timedelta(days=25),
                **_DEMO_CAMPAIGN_ENRICHMENT["Kinetix Energy Shorts"],
            ),
        ]
        db.add_all(campaigns)
    else:
        # Idempotently backfill new Phase 3 columns on existing demo rows only (never user rows)
        demo_campaigns = db.query(Campaign).filter(Campaign.is_demo.is_(True)).all()
        for camp in demo_campaigns:
            meta = _DEMO_CAMPAIGN_ENRICHMENT.get(camp.name)
            if meta and not camp.brand_name:
                for key, val in meta.items():
                    setattr(camp, key, val)
                if camp.updated_at is None:
                    camp.updated_at = camp.created_at

    if db.query(Influencer).count() == 0:
        influencers = [
            Influencer(
                name="Maya Lin",
                handle="@mayalintech",
                platform="YouTube",
                category="Tech & AI",
                followers=420000,
                engagement_rate=6.4,
                avg_views=148000,
                estimated_cost=9500,
                audience_fit_score=94.0,
                risk_score=14.0,
                predicted_roi=3.9,
                analysed=True,
                is_demo=True,
                last_analysed_at=now - timedelta(days=1),
            ),
            Influencer(
                name="Devon Brooks",
                handle="@devonbuilds",
                platform="TikTok",
                category="Tech & AI",
                followers=610000,
                engagement_rate=7.8,
                avg_views=215000,
                estimated_cost=11200,
                audience_fit_score=91.5,
                risk_score=18.0,
                predicted_roi=3.6,
                analysed=True,
                is_demo=True,
                last_analysed_at=now - timedelta(days=2),
            ),
            Influencer(
                name="Elena Rossi",
                handle="@elenaglows",
                platform="Instagram",
                category="Beauty & Skincare",
                followers=310000,
                engagement_rate=5.9,
                avg_views=96000,
                estimated_cost=7200,
                audience_fit_score=89.0,
                risk_score=22.0,
                predicted_roi=3.1,
                analysed=True,
                is_demo=True,
                last_analysed_at=now - timedelta(days=2),
            ),
            Influencer(
                name="Marcus Reid",
                handle="@marcusmoves",
                platform="YouTube",
                category="Fitness & Wellness",
                followers=285000,
                engagement_rate=6.1,
                avg_views=104000,
                estimated_cost=6800,
                audience_fit_score=88.0,
                risk_score=16.0,
                predicted_roi=3.3,
                analysed=True,
                is_demo=True,
                last_analysed_at=now - timedelta(days=3),
            ),
            Influencer(
                name="Sora Takahashi",
                handle="@sorastyle",
                platform="Instagram",
                category="Fashion",
                followers=540000,
                engagement_rate=3.7,
                avg_views=122000,
                estimated_cost=12800,
                audience_fit_score=76.0,
                risk_score=44.0,
                predicted_roi=2.2,
                analysed=True,
                is_demo=True,
                last_analysed_at=now - timedelta(days=4),
            ),
            Influencer(
                name="Liam Patel",
                handle="@liamplays",
                platform="TikTok",
                category="Gaming",
                followers=790000,
                engagement_rate=8.2,
                avg_views=264000,
                estimated_cost=13500,
                audience_fit_score=86.5,
                risk_score=27.0,
                predicted_roi=3.4,
                analysed=True,
                is_demo=True,
                last_analysed_at=now - timedelta(days=2),
            ),
            Influencer(
                name="Chloe Mercer",
                handle="@chloetests",
                platform="YouTube",
                category="Beauty & Skincare",
                followers=195000,
                engagement_rate=6.8,
                avg_views=74000,
                estimated_cost=4900,
                audience_fit_score=90.0,
                risk_score=15.0,
                predicted_roi=3.5,
                analysed=True,
                is_demo=True,
                last_analysed_at=now - timedelta(days=1),
            ),
            Influencer(
                name="Noah Kim",
                handle="@noahkfit",
                platform="TikTok",
                category="Fitness & Wellness",
                followers=360000,
                engagement_rate=7.1,
                avg_views=139000,
                estimated_cost=7600,
                audience_fit_score=87.0,
                risk_score=19.0,
                predicted_roi=3.2,
                analysed=False,
                is_demo=True,
                last_analysed_at=None,
            ),
        ]
        db.add_all(influencers)
        db.flush()

    # Idempotently populate demo avg_likes / avg_comments on demo influencer rows only
    demo_influencers = db.query(Influencer).filter(Influencer.is_demo.is_(True)).all()
    for inf in demo_influencers:
        if inf.avg_likes is None or inf.avg_comments is None:
            total_interactions = max(60, int(round(inf.avg_views * (inf.engagement_rate / 100.0))))
            inf.avg_likes = int(round(total_interactions * 0.94))
            inf.avg_comments = max(5, total_interactions - inf.avg_likes)

    if db.query(PerformanceTrendPoint).count() == 0:
        trends = [
            PerformanceTrendPoint(period="Jul", sort_order=1, predicted_views=310000, actual_views=298000, spend=21500, conversions=1420, engagement_rate=4.8),
            PerformanceTrendPoint(period="Aug", sort_order=2, predicted_views=380000, actual_views=394000, spend=26000, conversions=1890, engagement_rate=5.3),
            PerformanceTrendPoint(period="Sep", sort_order=3, predicted_views=420000, actual_views=438000, spend=29800, conversions=2180, engagement_rate=5.7),
            PerformanceTrendPoint(period="Oct", sort_order=4, predicted_views=510000, actual_views=542000, spend=35400, conversions=2740, engagement_rate=6.1),
            PerformanceTrendPoint(period="Nov", sort_order=5, predicted_views=595000, actual_views=618000, spend=41200, conversions=3190, engagement_rate=6.5),
            PerformanceTrendPoint(period="Dec", sort_order=6, predicted_views=680000, actual_views=714000, spend=46800, conversions=3820, engagement_rate=6.9),
        ]
        db.add_all(trends)

    if db.query(AIInsight).count() == 0:
        insights = [
            AIInsight(
                kind="trend",
                title="Short-form AI & Tech tutorials up 34%",
                description="TikTok and YouTube Shorts walkthroughs are outperforming static product posts by 1.8x completion rate this quarter.",
                impact="High",
                metric_label="+34% velocity",
                action_route="/influencers",
            ),
            AIInsight(
                kind="creator",
                title="Maya Lin & Chloe Mercer lead ROI efficiency",
                description="Both mid-tier creators combine sub-16 risk scores with 6.4%–6.8% engagement, delivering 3.5x–3.9x projected return.",
                impact="High",
                metric_label="3.9x ROI",
                action_route="/influencers",
            ),
            AIInsight(
                kind="risk",
                title="Veloce Streetwear faces audience saturation risk",
                description="Overlap analysis flags elevated risk (44/100) on high-cost fashion placements with declining organic reach velocity.",
                impact="Warning",
                metric_label="44 risk score",
                action_route="/campaigns",
            ),
            AIInsight(
                kind="optimization",
                title="Shift 18% from Fashion to Tech & Skincare mid-tier",
                description="Reallocating $14,000 from low-fit placements toward verified micro/mid-tier creators projects +220K incremental views.",
                impact="High",
                metric_label="+220K views",
                action_route="/budget-optimizer",
            ),
        ]
        db.add_all(insights)

    db.commit()
