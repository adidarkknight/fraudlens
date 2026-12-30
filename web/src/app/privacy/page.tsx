"use client";

import React from "react";
import { useLang } from "@/components/providers";
import { PageHeader } from "@/components/ui";

export default function PrivacyPage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
      <PageHeader
        eyebrow={hi ? "DPDP अधिनियम 2023 और नियम (2025)" : "DPDP Act 2023 & Rules (Nov 2025)"}
        title={hi ? "गोपनीयता नीति और डेटा सूचना" : "Privacy Notice & Data Handling"}
        subtitle={
          hi
            ? "यह ड्राफ़्ट सूचना भारत के डिजिटल व्यक्तिगत डेटा संरक्षण अधिनियम 2023 के सिद्धांतों के अनुरूप सरल भाषा में लिखी गई है।"
            : "A standalone, plain-language privacy notice drafted with India’s Digital Personal Data Protection Act, 2023 and Rules in mind."
        }
      />

      <div className="fl-card space-y-6 p-6 text-sm leading-relaxed text-fg-muted">
        <section className="space-y-2">
          <h2 className="text-base font-semibold text-fg">
            {hi ? "1. हम क्या एकत्र करते हैं (और क्या नहीं)" : "1. What we collect (and what we never collect)"}
          </h2>
          <p>
            {hi
              ? "हम केवल वही डेटा प्रोसेस करते हैं जिसकी आप स्पष्ट अनुमति देते हैं: मैनुअल रूप से पेस्ट किए गए संदेश/लिंक, अनजान नंबरों के SMS (केवल सहमति के बाद), चयनित रीड-ओनली Gmail मेटाडेटा/सारांश, और आपकी प्राथमिकताएँ। हम सेव कॉन्टैक्ट्स के SMS, कॉल ऑडियो, पूरे ईमेल बॉडी या लाइव कॉलर लोकेशन कभी एकत्र नहीं करते।"
              : "We process only what you explicitly consent to: manually pasted text/links, Android SMS from unsaved numbers (after your consent), selected read-only Gmail security checks, and account preferences. We never upload SMS from saved contacts, never record call audio, never store full email bodies, and never claim live caller location."}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-fg">
            {hi ? "2. मास्किंग और सुरक्षा" : "2. Masking & security controls"}
          </h2>
          <p>
            {hi
              ? "किसी भी AI मॉडल या एनालिस्ट डैशबोर्ड पर भेजने से पहले OTP, कार्ड नंबर, बैंक खाता नंबर, आधार और PAN नंबर मास्क कर दिए जाते हैं। OAuth टोकन, विश्वसनीय कॉन्टैक्ट नंबर और ट्रांज़ैक्शन ID एन्क्रिप्टेड रूप में संग्रहित किए जाते हैं।"
              : "OTPs, card numbers, bank account numbers, Aadhaar, and PAN are masked before any AI call or analyst display. Sensitive fields (Gmail OAuth tokens, trusted contact numbers, transaction IDs) are encrypted at rest."}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-fg">
            {hi ? "3. सहमति वापस लेना और डेटा मिटाना" : "3. Consent withdrawal & erasure"}
          </h2>
          <p>
            {hi
              ? "आप सेटिंग्स पेज से कभी भी किसी भी सहमति को वापस ले सकते हैं, Gmail को डिस्कनेक्ट कर सकते हैं (टोकन निरस्त करके), या अपना पूरा डेटा मिटाने का अनुरोध कर सकते हैं।"
              : "You may withdraw any consent, disconnect Gmail (revoking the OAuth token), or erase all stored personal data at any time from Settings. Data is also scheduled for automatic deletion after the configured retention period (default: 90 days)."}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-fg">
            {hi ? "4. महत्वपूर्ण अस्वीकरण" : "4. Important disclaimer"}
          </h2>
          <p>
            {hi
              ? "FraudLens कभी यह दावा नहीं करता कि कोई संदेश या लिंक “100% सुरक्षित” है, और यह सीधे सरकार को शिकायत सबमिट नहीं करता। यह प्रारंभिक कानूनी ड्राफ़्ट है — सार्वजनिक लॉन्च से पहले कानूनी समीक्षा आवश्यक होगी।"
              : "FraudLens never guarantees a message or link is “100% safe”, and does not file complaints directly with cybercrime.gov.in. This notice is a working product draft and should receive formal legal review before public launch."}
          </p>
        </section>
      </div>
    </div>
  );
}
