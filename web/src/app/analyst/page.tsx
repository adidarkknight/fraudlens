"use client";

import React from "react";
import { useLang } from "@/components/providers";
import { PageHeader, PhaseBanner, SeverityBadge } from "@/components/ui";

export default function AnalystPage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
      <PageHeader
        eyebrow={hi ? "केवल एनालिस्ट / एडमिन भूमिका" : "Analyst & Admin Role Required"}
        title={hi ? "बैंक एनालिस्ट डैशबोर्ड" : "Bank Analyst Dashboard"}
        subtitle={
          hi
            ? "WebSocket के माध्यम से लाइव उच्च / मध्यम / कम अलर्ट, फ़िल्टर, स्थिति वर्कफ़्लो और ऑडिट लॉग। केवल मास्क किया हुआ सहमति-आधारित डेटा।"
            : "Live WebSocket feed of consented, masked High / Medium / Low alerts with filters, trends, assignment, status workflow, and audit logs."
        }
      />

      <PhaseBanner
        phase={hi ? "फ़ेज़ 5" : "Phase 5"}
        title={hi ? "लाइव WebSocket अलर्ट और ट्रेंड फ़ेज़ 5 में जुड़ेंगे" : "Live WebSocket alerts & workflow connect in Phase 5"}
        description={
          hi
            ? "इस फ़ेज़ 1 स्क्रीन पर कोई नकली आँकड़े या अलर्ट नहीं दिखाए गए हैं। फ़ेज़ 5 में सीड किए गए किसी भी नमूना अलर्ट पर स्पष्ट DEMO बैज होगा।"
            : "No fake alert counts or mock charts are rendered here. When Phase 5 adds seeded demo records for testing, every seeded alert will carry a visible DEMO badge."
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        {(["high", "medium", "low"] as const).map((lvl) => (
          <div key={lvl} className="fl-card space-y-3 p-6">
            <SeverityBadge level={lvl} />
            <p className="text-3xl font-bold text-fg">—</p>
            <p className="text-xs text-fg-muted">
              {hi ? "फ़ेज़ 5 में लाइव कनेक्ट होगा" : "Awaiting Phase 5 WebSocket stream"}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
